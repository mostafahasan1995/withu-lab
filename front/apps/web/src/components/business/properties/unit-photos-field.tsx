"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState, type ChangeEvent } from "react";
import type { FieldError, FormValues } from "@/lib/business/properties-form";
import {
  PHOTO_ACCEPT,
  PHOTO_FIELDS,
  PHOTOS_MAX_TOTAL_BYTES,
  PHOTOS_PER_SAVE,
  photoProblem,
  pickedFiles,
  totalBytes,
  type PhotoErrorCode,
} from "@/lib/business/unit-photos";
import type { UnitPhoto } from "@/lib/media";
import { ErrorText, FormSection, listOf } from "./form-parts";
import { UnitThumb } from "./parts";

const fileClass =
  "block w-full min-w-0 cursor-pointer rounded-lg border border-dashed border-border bg-card p-2 text-sm text-muted-foreground file:me-3 file:h-10 file:cursor-pointer file:rounded-md file:border file:border-border file:bg-muted file:px-4 file:text-sm file:font-medium file:text-foreground hover:file:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive";

type Picked = { previews: string[]; error: PhotoErrorCode | null };

/**
 * One file input. Without JavaScript it is a plain input and the server action checks the
 * files. With JavaScript the picked files are checked at once (type, size, count): a bad pick
 * is cleared with its error shown, a good one shows its previews (blob: URLs, allowed by the CSP).
 */
function PhotoInput({
  name,
  label,
  hint,
  multiple,
  current,
  errors,
}: {
  name: string;
  label: string;
  hint: string;
  multiple?: boolean;
  /** The saved photo this input replaces. */
  current?: string | null;
  errors: Record<string, FieldError> | undefined;
}) {
  const t = useTranslations("web.business.properties.form");
  const [picked, setPicked] = useState<Picked>({ previews: [], error: null });
  useEffect(() => () => picked.previews.forEach((url) => URL.revokeObjectURL(url)), [picked]);

  const id = `field-${name}`;
  // A new good pick replaces the error of the last post.
  const error: FieldError | undefined = picked.error
    ? { code: picked.error }
    : picked.previews.length > 0
      ? undefined
      : errors?.[name];
  const described = [`${id}-hint`, error ? `${id}-error` : null].filter(Boolean).join(" ");

  function onChange(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const files = pickedFiles([...(input.files ?? [])]);
    const problem =
      photoProblem(files, multiple ? PHOTOS_PER_SAVE : 1) ??
      (totalBytes(files) > PHOTOS_MAX_TOTAL_BYTES ? "photo_total" : null);
    if (problem) input.value = "";
    setPicked({
      previews: problem ? [] : files.map((file) => URL.createObjectURL(file)),
      error: problem,
    });
  }

  return (
    <div className="flex min-w-0 flex-col gap-2" data-photo-field={name}>
      <label htmlFor={id} className="text-sm font-medium text-foreground">
        {label}
        <span className="ms-1 text-xs font-normal text-muted-foreground">{`(${t("optional")})`}</span>
      </label>
      {current && picked.previews.length === 0 ? (
        <UnitThumb
          src={current}
          width={240}
          height={160}
          className="aspect-[3/2] h-auto w-full max-w-60"
        />
      ) : null}
      {picked.previews.length > 0 ? (
        <ul className="grid grid-cols-3 gap-2" data-previews={picked.previews.length}>
          {picked.previews.map((url) => (
            <li key={url} className="overflow-hidden rounded-lg bg-muted">
              {/* eslint-disable-next-line @next/next/no-img-element -- a local blob: preview */}
              <img src={url} alt="" className="aspect-square h-auto w-full object-cover" />
            </li>
          ))}
        </ul>
      ) : null}
      <input
        id={id}
        type="file"
        name={name}
        accept={PHOTO_ACCEPT}
        multiple={multiple}
        onChange={onChange}
        aria-describedby={described}
        {...(error ? { "aria-invalid": true as const } : {})}
        className={fileClass}
      />
      <p id={`${id}-hint`} className="text-xs text-muted-foreground">
        {hint}
      </p>
      <ErrorText id={`${id}-error`} error={error} />
    </div>
  );
}

/**
 * Photos of the unit form: replace the cover, add gallery photos and tick saved ones to remove.
 * The backend keeps no order and no separate cover choice for saved photos.
 */
export function UnitPhotosSection({
  cover,
  photos,
  values,
  errors,
}: {
  cover: string | null;
  photos: UnitPhoto[];
  values: FormValues;
  errors: Record<string, FieldError> | undefined;
}) {
  const t = useTranslations("web.business.properties.form.unit");
  const removed = new Set(listOf(values, PHOTO_FIELDS.remove));

  return (
    <FormSection id="unit-photos" title={t("sections.photos")} hint={t("hints.photos")}>
      <input type="hidden" name="hasCover" value={cover ? "1" : "0"} />
      <PhotoInput
        name={PHOTO_FIELDS.cover}
        label={t("fields.coverImage")}
        hint={cover ? t("hints.coverReplace") : t("hints.coverFirst")}
        current={cover}
        errors={errors}
      />
      <PhotoInput
        name={PHOTO_FIELDS.photos}
        label={t("fields.images")}
        hint={t("hints.images", { max: PHOTOS_PER_SAVE })}
        multiple
        errors={errors}
      />
      {photos.length > 0 ? (
        <fieldset
          className="flex min-w-0 flex-col gap-2 sm:col-span-2"
          data-saved-photos={photos.length}
        >
          <legend className="mb-2 text-sm font-medium text-foreground">
            {t("fields.savedPhotos")}
          </legend>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {photos.map((photo, i) => (
              <li key={photo.id ?? photo.src} className="flex min-w-0 flex-col gap-2">
                <UnitThumb
                  src={photo.src}
                  width={160}
                  height={120}
                  className="aspect-[4/3] h-auto w-full"
                />
                {photo.id ? (
                  <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-border bg-card px-3 text-sm text-foreground has-checked:border-destructive has-checked:bg-destructive/5 has-checked:text-destructive">
                    <input
                      type="checkbox"
                      name={PHOTO_FIELDS.remove}
                      value={photo.id}
                      defaultChecked={removed.has(photo.id)}
                      aria-label={t("removePhotoOf", { number: i + 1 })}
                      className="size-4 shrink-0 accent-primary"
                    />
                    {t("removePhoto")}
                  </label>
                ) : null}
              </li>
            ))}
          </ul>
          <ErrorText id="field-removeImages-error" error={errors?.[PHOTO_FIELDS.remove]} />
        </fieldset>
      ) : null}
    </FormSection>
  );
}
