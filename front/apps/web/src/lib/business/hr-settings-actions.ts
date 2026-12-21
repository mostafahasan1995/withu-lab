"use server";

import { defaultLocale, isLocale, type Locale } from "@withu/i18n";
import { businessClient } from "./data";
import { hrRoutes } from "./routes";
import {
  FILES_PER_SAVE,
  fileProblem,
  hrSettingsBody,
  parseRules,
  ruleErrors,
  type HrSettingsNotice,
} from "./hr-settings";
import { HR_SETTINGS, removeHrFile, sendHrFiles } from "./hr-settings-data";
import { isRow, str } from "./map";
import { sendData } from "./properties-data";
import { isUuid } from "./query";

/**
 * "حفظ" of the HR settings page: the removed files are deleted, the new ones uploaded
 * (POST settings/files), then the rules saved (POST settings). Form fields: `locale`, `rules`
 * (JSON of both lists), `removed` (file ids, comma separated) and `files` (the new files).
 */

const localeOf = (value: FormDataEntryValue | null): Locale =>
  isLocale(value) ? value : defaultLocale;

export type SaveHrSettingsResult =
  | { ok: true; href: string }
  | {
      ok: false;
      error: "invalid" | "backend" | "files" | "unavailable" | "session";
      message?: string;
    };

export async function saveHrSettingsAction(form: FormData): Promise<SaveHrSettingsResult> {
  const locale = localeOf(form.get("locale"));
  const rules = parseRules(String(form.get("rules") ?? ""));
  if (!rules || Object.keys(ruleErrors(rules)).length > 0) return { ok: false, error: "invalid" };
  const removed = String(form.get("removed") ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
  const files = form.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
  if (
    !removed.every(isUuid) ||
    files.length > FILES_PER_SAVE ||
    files.some((f) => fileProblem(f) !== null)
  ) {
    return { ok: false, error: "invalid" };
  }

  const client = await businessClient(locale);
  if (!client) return { ok: false, error: "session" };

  const saved = await sendData(client, "POST", HR_SETTINGS, hrSettingsBody(rules));
  if (!saved.ok) {
    if (saved.status === 401 || saved.status === 403) return { ok: false, error: "session" };
    const message = isRow(saved.body) ? str(saved.body.message) : null;
    return saved.status === 400 || saved.status === 422
      ? { ok: false, error: "backend", ...(message ? { message } : {}) }
      : { ok: false, error: "unavailable" };
  }

  let filesOk = true;
  for (const id of removed) {
    if (!(await removeHrFile(client, id))) filesOk = false;
  }
  if (files.length) {
    const body = new FormData();
    for (const file of files) body.append("files", file, file.name);
    const sent = await sendHrFiles(client, body);
    if (!sent.ok) filesOk = false;
  }
  const notice: HrSettingsNotice = filesOk ? "saved" : "files_failed";
  return { ok: true, href: `${hrRoutes.settings}?notice=${notice}` };
}
