import { mediaSrc } from "@/lib/media";
import { isRow, str } from "./map";
import type { SearchParams } from "./query";

/**
 * HR settings of the owner ("الإعدادات", design hr-settings). Real backend data
 * (withunew-back `business/humanResourcesSection`, scoped to the signed-in owner):
 * - GET    settings              the latest settings: `data` (rules), and the settings `files`
 * - POST   settings              `{ data: [{ type: extra|delay, from_minute, to_minute,
 *                                 salary_percentage }] }`; each save adds a row, payroll reads the
 *                                 latest (the HR manager and signature of the last row are kept)
 * - POST   settings/files        multipart `files` (images or PDF, 5 MB each, 10 per call)
 * - DELETE settings/files/:id
 * "ساعات الإضافة" are the `extra` rules, "ساعات التأخير" the `delay` rules: from / to a number
 * of minutes, a percent of the salary.
 */

export type RuleKind = "extra" | "delay";
export const RULE_KINDS: readonly RuleKind[] = ["extra", "delay"];

/** One range as typed (texts, so a half-typed number stays as it is). */
export type RuleDraft = { key: string; from: string; to: string; percent: string };

export type HrFile = {
  id: string;
  name: string;
  /** Same-origin URL of an image file (`/media/...`), or null (PDF). */
  src: string | null;
  isImage: boolean;
  size: number;
};

export type HrSettings = {
  rules: Record<RuleKind, RuleDraft[]>;
  files: HrFile[];
};

export type HrSettingsResult = ({ state: "ok" } & HrSettings) | { state: "error" };

export const HR_SETTINGS_NOTICES = ["saved", "save_failed", "files_failed"] as const;
export type HrSettingsNotice = (typeof HR_SETTINGS_NOTICES)[number];

const first = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value) ?? "";

export const parseHrSettingsNotice = (params: SearchParams): HrSettingsNotice | null => {
  const value = first(params.notice);
  return (HR_SETTINGS_NOTICES as readonly string[]).includes(value)
    ? (value as HrSettingsNotice)
    : null;
};

/** Files one save may add (the backend takes 10 per call) and their size. */
export const FILES_PER_SAVE = 10;
export const FILE_MAX_BYTES = 5 * 1024 * 1024;
export const FILE_TYPES = ["image/jpeg", "image/png", "image/gif", "image/webp", "application/pdf"];
export const FILE_ACCEPT = ".jpg,.jpeg,.png,.gif,.webp,.pdf";

const numberText = (v: unknown) =>
  typeof v === "number" && Number.isFinite(v) ? String(v) : typeof v === "string" ? v.trim() : "";

/** `GET settings` -> the rules of each kind and the files. */
export function hrSettingsOf(body: unknown): HrSettings | null {
  if (!isRow(body)) return null;
  const rules: Record<RuleKind, RuleDraft[]> = { extra: [], delay: [] };
  const list = Array.isArray(body.data) ? body.data : [];
  list.forEach((raw, index) => {
    if (!isRow(raw) || (raw.type !== "extra" && raw.type !== "delay")) return;
    rules[raw.type].push({
      key: `saved-${index}`,
      from: numberText(raw.from_minute),
      to: numberText(raw.to_minute),
      percent: numberText(raw.salary_percentage),
    });
  });
  const files = (Array.isArray(body.files) ? body.files : [])
    .map((raw): HrFile | null => {
      if (!isRow(raw)) return null;
      const id = str(raw.id);
      if (!id) return null;
      const type = str(raw.mime_type) ?? "";
      const isImage = type.startsWith("image/");
      return {
        id,
        name: str(raw.name) ?? id,
        src: isImage ? mediaSrc(raw.path) : null,
        isImage,
        size: typeof raw.size === "number" ? raw.size : 0,
      };
    })
    .filter((f): f is HrFile => f !== null);
  return { rules, files };
}

export type RuleField = "from" | "to" | "percent";
export type RuleError = "required" | "integer" | "number" | "after_from" | "max_percent";
/** Errors by `<kind>.<index>.<field>`. */
export type RuleErrors = Record<string, RuleError>;

const INTEGER = /^\d+$/;
const NUMBER = /^\d+(\.\d{1,2})?$/;

/**
 * The backend's rules of a range (`PayRuleDto`): whole minutes >= 0, "to" after "from", a
 * percent of 0-100; every field is required.
 */
export function ruleErrors(rules: Record<RuleKind, RuleDraft[]>): RuleErrors {
  const errors: RuleErrors = {};
  for (const kind of RULE_KINDS) {
    rules[kind].forEach((rule, i) => {
      const at = (field: RuleField) => `${kind}.${i}.${field}`;
      const from = rule.from.trim();
      const to = rule.to.trim();
      const percent = rule.percent.trim();
      if (!from) errors[at("from")] = "required";
      else if (!INTEGER.test(from)) errors[at("from")] = "integer";
      if (!to) errors[at("to")] = "required";
      else if (!INTEGER.test(to)) errors[at("to")] = "integer";
      else if (INTEGER.test(from) && Number(to) <= Number(from)) errors[at("to")] = "after_from";
      if (!percent) errors[at("percent")] = "required";
      else if (!NUMBER.test(percent)) errors[at("percent")] = "number";
      else if (Number(percent) > 100) errors[at("percent")] = "max_percent";
    });
  }
  return errors;
}

/** The JSON body of `POST settings` (extra rules first, then delay rules, in the page's order). */
export function hrSettingsBody(rules: Record<RuleKind, RuleDraft[]>) {
  return {
    data: RULE_KINDS.flatMap((type) =>
      rules[type].map((rule) => ({
        type,
        from_minute: Number(rule.from.trim()),
        to_minute: Number(rule.to.trim()),
        salary_percentage: Number(rule.percent.trim()),
      })),
    ),
  };
}

/** Parses the rules the page posts (JSON); null when they are not rules. */
export function parseRules(json: string): Record<RuleKind, RuleDraft[]> | null {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return null;
  }
  if (!isRow(raw)) return null;
  const out: Record<RuleKind, RuleDraft[]> = { extra: [], delay: [] };
  for (const kind of RULE_KINDS) {
    const list = Array.isArray(raw[kind]) ? (raw[kind] as unknown[]) : [];
    out[kind] = list.slice(0, 100).flatMap((r, i) =>
      isRow(r)
        ? [
            {
              key: String(i),
              from: numberText(r.from).slice(0, 12),
              to: numberText(r.to).slice(0, 12),
              percent: numberText(r.percent).slice(0, 12),
            },
          ]
        : [],
    );
  }
  return out;
}

/** Why a picked file cannot be added, or null. */
export function fileProblem(file: {
  type: string;
  size: number;
}): "file_type" | "file_size" | null {
  if (!FILE_TYPES.includes(file.type)) return "file_type";
  if (file.size > FILE_MAX_BYTES) return "file_size";
  return null;
}
