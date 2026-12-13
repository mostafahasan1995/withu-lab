"use server";

import { defaultLocale, isLocale, type Locale } from "@withu/i18n";
import { redirect } from "next/navigation";
import { failureOf, send, settingsClient, type Failure } from "@/lib/settings/backend";
import { decisionBody, isUuid, propertiesHref } from "./units";

export type DecisionState = { error?: Failure; message?: string; seq?: number };

const localeOf = (value: FormDataEntryValue | null): Locale =>
  isLocale(value) ? value : defaultLocale;
const textOf = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

/**
 * "قبول" / "رفض" of the unit dialog: `PUT admin/unit/acceptUnit/:id`. Fields: id, decision
 * (accepted | refused), reason (refusal note to the owner, optional); hidden: locale, page.
 * After the decision the list comes back without the unit, with a notice.
 */
export async function decideUnitAction(
  prev: DecisionState,
  form: FormData,
): Promise<DecisionState> {
  const locale = localeOf(form.get("locale"));
  const seq = (prev.seq ?? 0) + 1;
  const id = textOf(form, "id");
  const decision = textOf(form, "decision");
  if (!isUuid(id)) return { error: "not_found", seq };
  if (decision !== "accepted" && decision !== "refused") return { error: "backend", seq };
  const client = await settingsClient(locale);
  if (!client) return { error: "session", seq };
  const sent = await send(
    client,
    "PUT",
    `/api/v1/admin/unit/acceptUnit/${id}`,
    decisionBody(decision, textOf(form, "reason")),
  );
  if (!sent.ok) return { ...failureOf(sent), seq };
  const page = Number.parseInt(textOf(form, "page"), 10);
  redirect(
    `/${locale}${propertiesHref({ page: Number.isFinite(page) ? page : 1, notice: decision })}`,
  );
}
