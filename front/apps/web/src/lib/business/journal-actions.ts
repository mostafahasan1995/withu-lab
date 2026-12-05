"use server";

import { defaultLocale, isLocale, type Locale } from "@withu/i18n";
import { redirect } from "next/navigation";
import { businessClient, type Client } from "./data";
import { ecHref, ecPaths, filtersOfEcHref, noEcFilters, type EcNotice } from "./entries-custody";
import {
  getAccountOptions,
  getCostCenterOptions,
  removeJournalEntry,
} from "./entries-custody-data";
import {
  checkJournal,
  chosenFile,
  journalFieldOf,
  journalValuesOf,
  sentLineIndexes,
  type JournalFieldError,
  type JournalFormState,
} from "./journal-form";
import type { Sent } from "./properties-data";
import { backendFailure } from "./properties-form";
import { isUuid } from "./query";

/**
 * Server actions of the manual journal entries pages (they work without JavaScript). The
 * backend only touches the owner's own entries, accounts and cost centers (400 / 404 otherwise):
 * - add:    POST ERP/Accounting/COA/journals (multipart, ./journal-form.ts builds the body)
 * - delete: DELETE ERP/Accounting/COA/manual-journals/:id (the entry is archived)
 * After a write the list comes back (with the same search, columns and page for a delete) and
 * a notice.
 */

/** A file upload takes longer than a JSON write. */
const UPLOAD_TIMEOUT_MS = 30_000;

const localeOf = (value: FormDataEntryValue | null): Locale =>
  isLocale(value) ? value : defaultLocale;

const next = (prev: JournalFormState) => (prev.seq ?? 0) + 1;

/** POST the multipart body; the envelope's `data`, or the status and error body (0: no answer). */
async function sendJournal(client: Client, body: FormData): Promise<Sent> {
  try {
    // Swagger types this body as the DTO class; it is sent as multipart/form-data.
    const { data, error, response } = await client.POST(
      ecPaths.journals as "/api/v1/business/property/add",
      { body: body as never, signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS) },
    );
    const ok: unknown = data;
    if (response.ok) return { ok: true, data: ok };
    return { ok: false, status: response.status, body: error };
  } catch {
    return { ok: false, status: 0, body: null };
  }
}

/** The add entry form. Hidden field: `locale`. */
export async function saveJournalAction(
  prev: JournalFormState,
  form: FormData,
): Promise<JournalFormState> {
  const locale = localeOf(form.get("locale"));
  const values = journalValuesOf(form);
  const client = await businessClient(locale);
  if (!client) return { error: "session", values, seq: next(prev) };
  const [accounts, centers] = await Promise.all([
    getAccountOptions(locale),
    getCostCenterOptions(locale),
  ]);
  if (!accounts) return { error: "unavailable", values, seq: next(prev) };
  const checked = checkJournal(values, chosenFile(form), {
    // Only sub-accounts take lines (the backend refuses an account with sub-accounts).
    accounts: new Set(accounts.filter((account) => account.leaf).map((account) => account.id)),
    costCenters: new Set(centers.map((center) => center.id)),
  });
  if (!checked.ok) {
    return { error: "invalid", fieldErrors: checked.fieldErrors, values, seq: next(prev) };
  }

  const sent = await sendJournal(client, checked.body);
  if (!sent.ok) {
    const failure = backendFailure(sent.status, sent.body, {});
    // Backend field errors (`lines.0.debit`) -> the form's fields.
    const fieldErrors: Record<string, JournalFieldError> = {};
    const errors =
      typeof sent.body === "object" && sent.body !== null && "errors" in sent.body
        ? (sent.body as { errors: unknown }).errors
        : null;
    const rest: string[] = [];
    if (!errors && failure.message) rest.push(failure.message);
    if (errors && typeof errors === "object") {
      const sentIndexes = sentLineIndexes(values);
      for (const [key, value] of Object.entries(errors)) {
        const textOf = Array.isArray(value) ? value[0] : value;
        if (typeof textOf !== "string" || !textOf.trim()) continue;
        const field = journalFieldOf(key, sentIndexes);
        if (field && !fieldErrors[field]) fieldErrors[field] = { text: textOf };
        else rest.push(textOf);
      }
    }
    return {
      error: failure.error,
      ...(rest.length ? { message: rest.join(" ") } : {}),
      fieldErrors,
      values,
      seq: next(prev),
    };
  }
  redirect(`/${locale}${ecHref("journalEntries", noEcFilters, { notice: "created" })}`);
}

/** The delete dialog's confirm button: `id` is the entry, `back` the list href. */
export async function deleteJournalAction(form: FormData): Promise<void> {
  const locale = localeOf(form.get("locale"));
  const filters = filtersOfEcHref("journalEntries", form.get("back"));
  const back = (notice: EcNotice): never =>
    redirect(`/${locale}${ecHref("journalEntries", filters, { notice })}`);
  const id = form.get("id");
  const client = await businessClient(locale);
  if (!client || typeof id !== "string" || !isUuid(id)) back("delete_failed");
  const result = await removeJournalEntry(client as Client, id as string);
  back(result.ok ? "deleted" : "delete_failed");
}
