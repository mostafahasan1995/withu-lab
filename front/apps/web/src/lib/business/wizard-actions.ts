"use server";

import { defaultLocale, isLocale, type Locale } from "@withu/i18n";
import { businessClient, getData } from "./data";
import { editUnitHref, noPropertyFilters, propertiesHref } from "./properties";
import { getWizardLookups, PROPERTIES, sendData, sendPhotos } from "./properties-data";
import { backendFailure, type FormError } from "./properties-form";
import { createdIdsOf } from "./properties-map";
import { isUuid } from "./query";
import { unitNumberTaken } from "./unit-number";
import {
  PHOTO_FIELDS,
  PHOTOS_MAX_TOTAL_BYTES,
  PHOTOS_PER_SAVE,
  photoProblem,
  pickedFiles,
  totalBytes,
  unitPhotosBody,
} from "./unit-photos";
import {
  BACKEND_FIELD_STEPS,
  firstInvalidStep,
  MIN_GALLERY,
  parseDraft,
  stepOfBackendField,
  wizardBody,
  WIZARD_STEPS,
  type WizardErrorCode,
} from "./wizard";
import { VIDEO_FIELD, videoProblem } from "./wizard-media";

/**
 * Server actions of the add wizard. The browser sends the draft (JSON) and the picked files;
 * the action checks them again, then:
 * 1. POST /business/property/add          the property (mode `property`) and the unit, in one
 *                                          backend transaction (AddWizardDto, see ./wizard.ts)
 * 2. PUT  /business/unit/updateImages/:id  the cover and the gallery (multipart)
 * 3. PUT  /business/unit/updateImages/:id  `new_video`, as its own call (uploadWizardVideoAction)
 * The unit starts as `wait`: an admin accepts it before guests see it.
 */

export type WizardResult =
  | {
      ok: true;
      /** Where the browser goes next (without the locale). */
      href: string;
      unitId: string | null;
    }
  | {
      ok: false;
      error: FormError;
      /** Backend texts (already in the request language). */
      message?: string;
      /** The step to show again. */
      step?: number;
      /** Draft fields to mark on that step (a unit number another unit has). */
      fields?: Partial<Record<string, WizardErrorCode>>;
    };

const localeOf = (value: FormDataEntryValue | null): Locale =>
  isLocale(value) ? value : defaultLocale;

const filesOf = (form: FormData, name: string): File[] =>
  pickedFiles(form.getAll(name).filter((v): v is File => typeof v !== "string"));

/** Every backend key of the add call maps to itself, so its errors keep their keys. */
const SAME_KEYS: Record<string, string> = Object.fromEntries(
  Object.keys(BACKEND_FIELD_STEPS).map((key) => [key, key]),
);

export async function submitWizardAction(form: FormData): Promise<WizardResult> {
  const locale = localeOf(form.get("locale"));
  const raw = form.get("draft");
  const draft = parseDraft(typeof raw === "string" ? raw : null);
  if (!draft) return { ok: false, error: "invalid" };

  const covers = filesOf(form, PHOTO_FIELDS.cover);
  const gallery = filesOf(form, PHOTO_FIELDS.photos);
  const photosStep = WIZARD_STEPS.indexOf("photos") + 1;
  if (
    photoProblem(covers, 1) ||
    photoProblem(gallery, PHOTOS_PER_SAVE) ||
    totalBytes([...covers, ...gallery]) > PHOTOS_MAX_TOTAL_BYTES ||
    gallery.length < MIN_GALLERY
  ) {
    return { ok: false, error: "invalid", step: photosStep };
  }
  const invalid = firstInvalidStep(draft, {
    lookups: null,
    photos: { cover: covers.length === 1, gallery: gallery.length },
  });
  if (invalid !== null) return { ok: false, error: "invalid", step: invalid };

  const client = await businessClient(locale);
  if (!client) return { ok: false, error: "session" };

  // A unit of an existing property: its number must be free there (the backend checks it too).
  if (draft.mode === "unit") {
    const property = await getData(client, `${PROPERTIES}/show/${draft.propertyId}`, "");
    if (property.ok && unitNumberTaken(property.data, draft.unitNumber)) {
      return {
        ok: false,
        error: "invalid",
        step: WIZARD_STEPS.indexOf("classification") + 1,
        fields: { unitNumber: "taken" },
      };
    }
  }

  const saved =
    draft.newServices.length > 0 ? ((await getWizardLookups(locale))?.services ?? []) : [];
  const sent = await sendData(client, "POST", `${PROPERTIES}/add`, wizardBody(draft, saved));
  if (!sent.ok) {
    const failure = backendFailure(sent.status, sent.body, SAME_KEYS);
    const keys = Object.keys(failure.fieldErrors ?? {});
    const texts = Object.values(failure.fieldErrors ?? {}).flatMap((e) =>
      "text" in e ? [e.text] : [],
    );
    const message = [...texts, failure.message].filter(Boolean).join(" ");
    const step = keys.map(stepOfBackendField).find((s) => s !== null) ?? undefined;
    return {
      ok: false,
      error: failure.error ?? "backend",
      ...(message ? { message } : {}),
      ...(step ? { step } : {}),
    };
  }

  const ids = createdIdsOf(sent.data);
  const unitId = ids.unitId && isUuid(ids.unitId) ? ids.unitId : null;
  const propertyId = draft.mode === "unit" ? draft.propertyId : ids.propertyId;
  const done = propertiesHref(noPropertyFilters, { saved: "unit_created" });
  if (!unitId) return { ok: true, href: done, unitId: null };

  const body = unitPhotosBody({ cover: covers[0] ?? null, photos: gallery, remove: [] }, false);
  if (body) {
    const uploaded = await sendPhotos(client, unitId, body);
    // The unit exists now: its edit page says the photos are missing (sending the wizard
    // again would add a second unit).
    if (!uploaded.ok && propertyId && isUuid(propertyId)) {
      return { ok: true, href: `${editUnitHref(propertyId, unitId)}?photos=failed`, unitId };
    }
  }
  return { ok: true, href: done, unitId };
}

/** The optional video of a new unit (`new_video` of the photos route). */
export async function uploadWizardVideoAction(form: FormData): Promise<{ ok: boolean }> {
  const locale = localeOf(form.get("locale"));
  const unitId = form.get("unitId");
  const video = filesOf(form, VIDEO_FIELD)[0];
  if (typeof unitId !== "string" || !isUuid(unitId) || !video || videoProblem(video)) {
    return { ok: false };
  }
  const client = await businessClient(locale);
  if (!client) return { ok: false };
  const body = new FormData();
  body.append("new_video", video, video.name);
  const sent = await sendPhotos(client, unitId, body);
  return { ok: sent.ok };
}
