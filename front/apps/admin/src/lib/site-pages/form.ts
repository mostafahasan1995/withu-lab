import {
  HERO_FIELDS,
  INFO_FIELDS,
  type FieldError,
  type ItemField,
  type ItemValues,
  type PageField,
  type PageValues,
  type SiteItem,
  type SitePage,
  type SitePageKey,
} from "./types";

/**
 * Pure helpers of the site pages editor (shared by the browser and the server actions): the
 * backend row <-> form values, the same checks as the backend DTOs (src/cms/site-pages), the
 * item search and the reorder moves.
 */

/** Backend limits (site-page.dto.ts). */
export const LIMITS = {
  heroTitle: 255,
  heroDescription: 1000,
  heroBadge: 255,
  email: 255,
  workingHours: 255,
  title: 255,
  description: 5000,
} as const;

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Clause ids are UUIDs; anything else is never sent to the backend. */
export const isUuid = (value: string) => UUID.test(value);
const PHONE_TEXT = /^\+?[0-9][0-9\s()-]{3,28}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Row = Record<string, unknown>;
const isRow = (v: unknown): v is Row => typeof v === "object" && v !== null && !Array.isArray(v);
const text = (v: unknown) => (typeof v === "string" ? v : "");

/** The page from the backend `data` (`null` when it is not a page row). */
export function pageFromApi(data: unknown, key: SitePageKey): SitePage | null {
  if (!isRow(data) || data.key !== key) return null;
  const items: SiteItem[] = (Array.isArray(data.items) ? data.items : [])
    .filter(isRow)
    .filter((row) => typeof row.id === "string")
    .map((row) => ({
      id: String(row.id),
      title: text(row.title),
      description: text(row.description),
      position: typeof row.position === "number" ? row.position : 0,
    }))
    .sort((a, b) => a.position - b.position);
  return {
    key,
    heroTitle: text(data.hero_title),
    heroDescription: text(data.hero_description),
    heroBadge: text(data.hero_badge),
    colorFrom: text(data.hero_color_from),
    colorTo: text(data.hero_color_to),
    email: text(data.email),
    phone: text(data.phone),
    workingHours: text(data.working_hours),
    items,
  };
}

/** The form fields a page shows: the hero everywhere, the contact details on the contact page. */
export function pageFields(key: SitePageKey): PageField[] {
  const hero: PageField[] = [...HERO_FIELDS, "colorFrom", "colorTo"];
  return key === "contact" ? [...hero, ...INFO_FIELDS] : hero;
}

export function valuesOf(page: SitePage): PageValues {
  const { heroTitle, heroDescription, heroBadge, colorFrom, colorTo, email, phone, workingHours } =
    page;
  return { heroTitle, heroDescription, heroBadge, colorFrom, colorTo, email, phone, workingHours };
}

/** True when a shown field differs from the saved value (spaces at the ends do not count). */
export function isDirty(saved: PageValues, current: PageValues, key: SitePageKey): boolean {
  return pageFields(key).some((field) => saved[field].trim() !== current[field].trim());
}

const tooLong = (value: string, max: number): FieldError | null =>
  value.length > max ? { key: "tooLong", max } : null;

/** The backend's checks, so most mistakes show next to the field before a round trip. */
export function checkPage(
  values: PageValues,
  key: SitePageKey,
):
  | { ok: true; body: Record<string, string | null> }
  | { ok: false; fieldErrors: Partial<Record<PageField, FieldError>> } {
  const v = Object.fromEntries(
    Object.entries(values).map(([field, value]) => [field, value.trim()]),
  ) as PageValues;
  const errors: Partial<Record<PageField, FieldError>> = {};
  for (const field of HERO_FIELDS) {
    const error = tooLong(v[field], LIMITS[field]);
    if (error) errors[field] = error;
  }
  if (!HEX_COLOR.test(v.colorFrom)) errors.colorFrom = { key: "color" };
  if (!HEX_COLOR.test(v.colorTo)) errors.colorTo = { key: "color" };
  if (key === "contact") {
    if (v.email && !EMAIL.test(v.email)) errors.email = { key: "email" };
    else if (v.email) {
      const error = tooLong(v.email, LIMITS.email);
      if (error) errors.email = error;
    }
    if (v.phone && !PHONE_TEXT.test(v.phone)) errors.phone = { key: "phone" };
    const hours = tooLong(v.workingHours, LIMITS.workingHours);
    if (hours) errors.workingHours = hours;
  }
  if (Object.keys(errors).length > 0) return { ok: false, fieldErrors: errors };
  const body: Record<string, string | null> = {
    hero_title: v.heroTitle || null,
    hero_description: v.heroDescription || null,
    hero_badge: v.heroBadge || null,
    hero_color_from: v.colorFrom.toUpperCase(),
    hero_color_to: v.colorTo.toUpperCase(),
  };
  if (key === "contact") {
    body.email = v.email || null;
    body.phone = v.phone || null;
    body.working_hours = v.workingHours || null;
  }
  return { ok: true, body };
}

export function checkItem(
  values: ItemValues,
):
  | { ok: true; body: { title: string; description: string | null } }
  | { ok: false; fieldErrors: Partial<Record<ItemField, FieldError>> } {
  const title = values.title.trim();
  const description = values.description.trim();
  const errors: Partial<Record<ItemField, FieldError>> = {};
  if (!title) errors.title = { key: "required" };
  else {
    const error = tooLong(title, LIMITS.title);
    if (error) errors.title = error;
  }
  const long = tooLong(description, LIMITS.description);
  if (long) errors.description = long;
  if (Object.keys(errors).length > 0) return { ok: false, fieldErrors: errors };
  return { ok: true, body: { title, description: description || null } };
}

/** Backend body field -> form field, to show a backend 400 next to its input. */
export const BACKEND_FIELDS: Record<string, string> = {
  hero_title: "heroTitle",
  hero_description: "heroDescription",
  hero_badge: "heroBadge",
  hero_color_from: "colorFrom",
  hero_color_to: "colorTo",
  email: "email",
  phone: "phone",
  working_hours: "workingHours",
  title: "title",
  description: "description",
};

/** Lower case, no Arabic diacritics or tatweel, one kind of alef / yeh / teh marbuta. */
export function normalizeSearch(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[ً-ْٰـ]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/\s+/g, " ");
}

/** "البحث باسم البند": the title contains the query. */
export function matchesItem(item: SiteItem, query: string): boolean {
  const q = normalizeSearch(query);
  return q === "" || normalizeSearch(item.title).includes(q);
}

/** "01", "02", ... "10" (the design's two-digit badge). */
export const itemNumber = (index: number) => String(index + 1).padStart(2, "0");

/** The list with `fromId` moved to the place of `toId` (drag and drop). */
export function moveTo<T extends { id: string }>(
  list: readonly T[],
  fromId: string,
  toId: string,
): T[] {
  const from = list.findIndex((item) => item.id === fromId);
  const to = list.findIndex((item) => item.id === toId);
  if (from < 0 || to < 0 || from === to) return [...list];
  const next = [...list];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved as T);
  return next;
}

/** The list with `id` moved `delta` places (keyboard: arrow up / down), kept inside the list. */
export function moveBy<T extends { id: string }>(
  list: readonly T[],
  id: string,
  delta: number,
): T[] {
  const from = list.findIndex((item) => item.id === id);
  if (from < 0) return [...list];
  const to = Math.min(list.length - 1, Math.max(0, from + delta));
  const target = list[to];
  return target ? moveTo(list, id, target.id) : [...list];
}

export const sameOrder = (a: readonly { id: string }[], b: readonly { id: string }[]) =>
  a.length === b.length && a.every((item, i) => item.id === b[i]?.id);
