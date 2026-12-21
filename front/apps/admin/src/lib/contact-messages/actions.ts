"use server";

import { defaultLocale, isLocale } from "@withu/i18n";
import { redirect } from "next/navigation";
import { failureOf, remove, settingsClient, type Failure } from "@/lib/settings/backend";
import { MESSAGES_API } from "./data";
import { filtersOfHref, isUuid, messagesHref, safeBack } from "./messages";

export type DeleteState = { error?: Failure | "invalid"; message?: string; seq?: number };

/**
 * "تأكيد" of the delete question. Hidden: locale, id, back (the list with its filters). The list
 * comes back with a notice; a message another admin already deleted counts as deleted.
 */
export async function deleteMessageAction(prev: DeleteState, form: FormData): Promise<DeleteState> {
  const rawLocale = form.get("locale");
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const seq = (prev.seq ?? 0) + 1;
  const id = form.get("id");
  if (!isUuid(id)) return { error: "not_found", seq };
  const client = await settingsClient(locale);
  if (!client) return { error: "session", seq };
  const sent = await remove(client, `${MESSAGES_API}/${id}`);
  if (!sent.ok && sent.status !== 404) return { ...failureOf(sent), seq };
  const back = filtersOfHref(safeBack(form.get("back")));
  redirect(`/${locale}${messagesHref(back, { notice: "deleted" })}`);
}
