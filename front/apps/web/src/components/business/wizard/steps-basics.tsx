"use client";

import { cn } from "@withu/ui";
import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useState, type DragEvent, type ReactNode } from "react";
import { BuildingIcon, HomeIcon, ImageIcon } from "@/components/business/icons";
import { CloseIcon } from "@/components/site/icons";
import { PHOTO_ACCEPT, PHOTOS_PER_SAVE } from "@/lib/business/unit-photos";
import {
  DESCRIPTION_MAX,
  GUESTS_MAX,
  MIN_GALLERY,
  TITLE_MAX,
  toggled,
  type WizardCity,
  type WizardDraft,
  type WizardErrors,
  type WizardLookups,
} from "@/lib/business/wizard";
import { findPlace } from "@/lib/business/wizard-lookups";
import { VIDEO_ACCEPT } from "@/lib/business/wizard-media";
import type { LatLng } from "./location-picker";
import { LayoutIcon, SofaIcon, SparkIcon, VideoIcon } from "./wizard-icons";
import {
  CharCount,
  ChoiceCard,
  Counter,
  EmptyChoices,
  ErrorLine,
  Eyebrow,
  Field,
  inputClass,
  labelClass,
  StepLayout,
  textareaClass,
} from "./wizard-ui";

/** Steps 1-9: what the place is, its photos, title and address. */

export type StepProps = {
  draft: WizardDraft;
  set: (patch: Partial<WizardDraft>) => void;
  errors: WizardErrors;
  lookups: WizardLookups;
};

const T = "web.business.wizard.steps";

/** 1: a new property, or a unit of one of the owner's properties. */
export function StartStep({ draft, set, lookups }: StepProps) {
  const t = useTranslations(`${T}.start`);
  return (
    <div className="mx-auto flex w-full max-w-[41.25rem] flex-col gap-6 px-4 py-10">
      <div className="flex flex-col gap-3">
        <Eyebrow>{t("eyebrow")}</Eyebrow>
        <h1 id="step-title" className="text-2xl font-bold text-foreground sm:text-3xl">
          {t("title")}
        </h1>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <ChoiceCard
          type="radio"
          name="mode"
          checked={draft.mode === "property"}
          onChange={() => set({ mode: "property" })}
          title={t("property.title")}
          text={t("property.text")}
          icon={HomeIcon}
        />
        <ChoiceCard
          type="radio"
          name="mode"
          checked={draft.mode === "unit"}
          onChange={() => set({ mode: "unit" })}
          title={t("unit.title")}
          text={t("unit.text")}
          icon={BuildingIcon}
        />
      </div>
      {draft.mode === "unit" ? (
        lookups.properties.length > 0 ? (
          <Field id="wizard-property" label={t("propertyLabel")}>
            <select
              id="wizard-property"
              value={draft.propertyId}
              onChange={(e) => set({ propertyId: e.currentTarget.value })}
              className={inputClass}
            >
              <option value="">{t("propertyPlaceholder")}</option>
              {lookups.properties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </Field>
        ) : (
          <EmptyChoices text={t("noProperties")} />
        )
      ) : null}
    </div>
  );
}

/** 2: furnished or not, and the unit number. */
export function ClassificationStep({ draft, set, errors }: StepProps) {
  const t = useTranslations(`${T}.classification`);
  return (
    <StepLayout title={t("title")} text={t("text")}>
      <fieldset className="flex flex-col gap-3">
        <legend className={cn(labelClass, "mb-3")}>{t("label")}</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <ChoiceCard
            type="radio"
            name="furnishing"
            checked={draft.furnishing === "furnished"}
            onChange={() => set({ furnishing: "furnished" })}
            title={t("furnished")}
            icon={SofaIcon}
          />
          <ChoiceCard
            type="radio"
            name="furnishing"
            checked={draft.furnishing === "unfurnished"}
            onChange={() => set({ furnishing: "unfurnished" })}
            title={t("unfurnished")}
            icon={LayoutIcon}
          />
        </div>
      </fieldset>
      <Field id="wizard-unit-number" label={t("unitNumber")} error={errors.unitNumber} required>
        <input
          id="wizard-unit-number"
          value={draft.unitNumber}
          onChange={(e) => set({ unitNumber: e.currentTarget.value })}
          placeholder={t("unitNumberPlaceholder")}
          maxLength={100}
          required
          aria-invalid={errors.unitNumber && errors.unitNumber !== "required" ? true : undefined}
          aria-describedby={errors.unitNumber ? "wizard-unit-number-error" : undefined}
          className={inputClass}
        />
      </Field>
    </StepLayout>
  );
}

/** 3: the stay type (backend unit categories). */
export function StayTypeStep({ draft, set, lookups }: StepProps) {
  const t = useTranslations(`${T}.stayType`);
  return (
    <StepLayout title={t("title")} text={t("text")}>
      {lookups.categories.length === 0 ? (
        <EmptyChoices text={t("empty")} />
      ) : (
        <div className="flex flex-col gap-3" role="radiogroup" aria-labelledby="step-title">
          {lookups.categories.map((c, i) => (
            <ChoiceCard
              key={c.id}
              type="radio"
              name="category"
              checked={draft.categoryId === c.id}
              onChange={() => set({ categoryId: c.id })}
              title={c.name}
              text={c.description}
              icon={i % 2 === 0 ? BuildingIcon : HomeIcon}
            />
          ))}
        </div>
      )}
    </StepLayout>
  );
}

/** 4: how many guests. */
export function GuestsStep({ draft, set }: StepProps) {
  const t = useTranslations(`${T}.guests`);
  return (
    <StepLayout title={t("title")} text={t("text")}>
      <div className="flex flex-col gap-3">
        <p className={labelClass}>{t("label")}</p>
        <Counter
          value={draft.guests}
          onChange={(guests) => set({ guests })}
          min={1}
          max={GUESTS_MAX}
          label={t("counter")}
          decrease={t("decrease")}
          increase={t("increase")}
        />
      </div>
    </StepLayout>
  );
}

/** Checkbox cards of a list of backend features. */
export function FeatureGrid({
  name,
  options,
  selected,
  onToggle,
  empty,
}: {
  name: string;
  options: { id: string; name: string }[];
  selected: string[];
  onToggle: (id: string) => void;
  empty: string;
}) {
  if (options.length === 0) return <EmptyChoices text={empty} />;
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {options.map((o) => (
        <ChoiceCard
          key={o.id}
          type="checkbox"
          name={name}
          checked={selected.includes(o.id)}
          onChange={() => onToggle(o.id)}
          title={o.name}
          icon={SparkIcon}
          layout="stack"
        />
      ))}
    </div>
  );
}

/** 5: amenities and safety items (`all_features` of type feature / safety_element). */
export function AmenitiesStep({ draft, set, lookups }: StepProps) {
  const t = useTranslations(`${T}.amenities`);
  const toggle = (id: string) => set({ features: toggled(draft.features, id) });
  return (
    <StepLayout title={t("title")} text={t("text")}>
      <section className="flex flex-col gap-3" aria-labelledby="amenities-offer">
        <h2 id="amenities-offer" className={labelClass}>
          {t("offer")}
        </h2>
        <FeatureGrid
          name="amenities"
          options={lookups.amenities}
          selected={draft.features}
          onToggle={toggle}
          empty={t("empty")}
        />
      </section>
      <section className="flex flex-col gap-3" aria-labelledby="amenities-safety">
        <h2 id="amenities-safety" className={labelClass}>
          {t("safety")}
        </h2>
        <FeatureGrid
          name="safety"
          options={lookups.safety}
          selected={draft.features}
          onToggle={toggle}
          empty={t("empty")}
        />
      </section>
    </StepLayout>
  );
}

/* ---------- 6: photos ---------- */

export type WizardFiles = { cover: File | null; gallery: File[]; video: File | null };

/** blob: previews of picked files (allowed by the CSP), revoked when the files change. */
function usePreviews(files: File[]): string[] {
  const urls = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);
  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls]);
  return urls;
}

const dropClass =
  "flex min-h-32 w-full cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-border bg-muted/40 p-5 text-center transition-colors hover:border-primary/60 has-focus-visible:ring-2 has-focus-visible:ring-ring";

function DropZone({
  id,
  title,
  hint,
  icon,
  accept,
  multiple,
  onFiles,
  describedBy,
}: {
  id: string;
  title: string;
  hint: string;
  icon: ReactNode;
  accept: string;
  multiple?: boolean;
  onFiles: (files: File[]) => void;
  describedBy?: string;
}) {
  const [over, setOver] = useState(false);
  const onDrop = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setOver(false);
    onFiles([...e.dataTransfer.files]);
  };
  return (
    <label
      htmlFor={id}
      className={cn(dropClass, over && "border-primary bg-primary/5")}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={onDrop}
    >
      <span className="text-primary">{icon}</span>
      <span className="text-sm font-bold text-primary">{title}</span>
      <span className="text-xs text-muted-foreground">{hint}</span>
      <input
        id={id}
        type="file"
        accept={accept}
        multiple={multiple}
        className="sr-only"
        aria-describedby={describedBy}
        onChange={(e) => {
          onFiles([...(e.currentTarget.files ?? [])]);
          e.currentTarget.value = "";
        }}
      />
    </label>
  );
}

function Thumb({ src, label, onRemove }: { src: string; label: string; onRemove: () => void }) {
  return (
    <li className="relative overflow-hidden rounded-lg bg-muted">
      {/* eslint-disable-next-line @next/next/no-img-element -- a local blob: preview */}
      <img src={src} alt="" className="aspect-square h-auto w-full object-cover" />
      <button
        type="button"
        onClick={onRemove}
        aria-label={label}
        title={label}
        className="absolute end-1.5 top-1.5 flex size-7 items-center justify-center rounded-full bg-card text-foreground shadow-sm hover:text-destructive"
      >
        <CloseIcon className="size-3.5" />
      </button>
    </li>
  );
}

export function PhotosStep({
  files,
  onCover,
  onGallery,
  onRemoveGallery,
  onVideo,
  problem,
  errors,
}: {
  files: WizardFiles;
  onCover: (files: File[]) => void;
  onGallery: (files: File[]) => void;
  onRemoveGallery: (index: number) => void;
  onVideo: (file: File | null) => void;
  /** The last rejected pick (type, size, count). */
  problem: string | null;
  errors: WizardErrors;
}) {
  const t = useTranslations(`${T}.photos`);
  const te = useTranslations("web.business.wizard.errors");
  const coverList = useMemo(() => (files.cover ? [files.cover] : []), [files.cover]);
  const [coverUrl] = usePreviews(coverList);
  const galleryUrls = usePreviews(files.gallery);
  const showCountError = files.gallery.length > 0 && errors.gallery;

  return (
    <StepLayout title={t("title")} text={t("text")}>
      <p className={labelClass}>{t("min")}</p>
      {files.cover && coverUrl ? (
        <ul className="grid w-40 grid-cols-1">
          <Thumb src={coverUrl} label={t("removeCover")} onRemove={() => onCover([])} />
        </ul>
      ) : (
        <DropZone
          id="wizard-cover"
          title={t("cover")}
          hint={t("coverHint")}
          icon={<ImageIcon className="size-6" />}
          accept={PHOTO_ACCEPT}
          onFiles={onCover}
          describedBy="wizard-photo-rules"
        />
      )}
      <DropZone
        id="wizard-gallery"
        title={t("gallery")}
        hint={t("galleryHint")}
        icon={<ImageIcon className="size-6" />}
        accept={PHOTO_ACCEPT}
        multiple
        onFiles={onGallery}
        describedBy="wizard-photo-rules wizard-photo-count"
      />
      {galleryUrls.length > 0 ? (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5" data-previews={galleryUrls.length}>
          {galleryUrls.map((url, i) => (
            <Thumb
              key={url}
              src={url}
              label={t("remove", { number: i + 1 })}
              onRemove={() => onRemoveGallery(i)}
            />
          ))}
        </ul>
      ) : null}
      <div className="flex flex-col gap-1">
        <p id="wizard-photo-count" className="self-end text-xs text-muted-foreground">
          {t("count", { count: files.gallery.length, min: MIN_GALLERY, max: PHOTOS_PER_SAVE })}
        </p>
        <p id="wizard-photo-rules" className="text-xs text-muted-foreground">
          {t("rules", { max: PHOTOS_PER_SAVE })}
        </p>
        {showCountError ? <ErrorLine id="wizard-gallery-error" code={errors.gallery} /> : null}
        {problem ? (
          <p className="text-xs font-medium text-destructive" role="alert">
            {te(problem)}
          </p>
        ) : null}
      </div>
      <hr className="border-border" />
      {files.video ? (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card p-4">
          <span className="flex min-w-0 items-center gap-3 text-sm">
            <VideoIcon className="size-5 shrink-0 text-primary" />
            <span className="truncate" dir="auto">
              {files.video.name}
            </span>
          </span>
          <button
            type="button"
            onClick={() => onVideo(null)}
            className="text-sm font-medium text-destructive hover:underline"
          >
            {t("removeVideo")}
          </button>
        </div>
      ) : (
        <DropZone
          id="wizard-video"
          title={t("video")}
          hint={t("videoHint")}
          icon={<VideoIcon className="size-6" />}
          accept={VIDEO_ACCEPT}
          onFiles={(picked) => onVideo(picked[0] ?? null)}
        />
      )}
      <p className="text-xs text-muted-foreground">{t("notSaved")}</p>
    </StepLayout>
  );
}

/** 7: title (30) and description (2500, plain text). */
export function TitleStep({ draft, set, errors }: StepProps) {
  const t = useTranslations(`${T}.title`);
  return (
    <StepLayout title={t("title")} text={t("text")}>
      <Field
        id="wizard-title"
        label={t("label")}
        error={draft.title ? errors.title : undefined}
        required
      >
        <input
          id="wizard-title"
          value={draft.title}
          onChange={(e) => set({ title: e.currentTarget.value.slice(0, TITLE_MAX) })}
          maxLength={TITLE_MAX}
          placeholder={t("placeholder")}
          className={inputClass}
        />
        <CharCount value={draft.title} max={TITLE_MAX} />
      </Field>
      <Field
        id="wizard-description"
        label={t("description")}
        error={errors.description}
        hint={<p className="text-xs text-muted-foreground">{t("plainText")}</p>}
      >
        <textarea
          id="wizard-description"
          value={draft.description}
          onChange={(e) => set({ description: e.currentTarget.value.slice(0, DESCRIPTION_MAX) })}
          maxLength={DESCRIPTION_MAX}
          rows={6}
          placeholder={t("descriptionPlaceholder")}
          className={textareaClass}
        />
        <CharCount value={draft.description} max={DESCRIPTION_MAX} />
      </Field>
    </StepLayout>
  );
}

/* ---------- 8: map ---------- */

const LocationPicker = dynamic(() => import("./location-picker"), {
  ssr: false,
  loading: () => <MapLoading />,
});

function MapLoading() {
  const t = useTranslations(`${T}.location`);
  return (
    <div className="flex size-full items-center justify-center bg-muted text-sm text-muted-foreground">
      {t("loading")}
    </div>
  );
}

const pointOf = (d: WizardDraft): LatLng | null => {
  const lat = Number(d.lat);
  const lng = Number(d.lng);
  return d.lat !== "" && d.lng !== "" && Number.isFinite(lat) && Number.isFinite(lng)
    ? { lat, lng }
    : null;
};

export function LocationStep({ draft, set, cities }: StepProps & { cities: WizardCity[] }) {
  const t = useTranslations(`${T}.location`);
  const [query, setQuery] = useState("");
  const [focus, setFocus] = useState<LatLng | null>(null);
  const [notFound, setNotFound] = useState(false);
  const point = pointOf(draft);
  const labels = useMemo(
    () => ({ label: t("map"), pin: t("pin"), zoomIn: t("zoomIn"), zoomOut: t("zoomOut") }),
    [t],
  );

  function search() {
    const place = findPlace(query, cities);
    setNotFound(!place);
    if (!place) return;
    setFocus({ lat: place.lat, lng: place.lng });
    set({
      lat: String(place.lat),
      lng: String(place.lng),
      ...(draft.city === "" && place.name !== query.trim() ? { city: place.name } : {}),
    });
  }

  return (
    <StepLayout title={t("title")} text={t("text")}>
      <form
        className="flex gap-2"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          search();
        }}
      >
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.currentTarget.value)}
          placeholder={t("search")}
          aria-label={t("search")}
          className={inputClass}
        />
        <button
          type="submit"
          className="h-12 shrink-0 rounded-lg border border-border bg-card px-5 text-sm font-bold text-foreground hover:bg-accent"
        >
          {t("searchButton")}
        </button>
      </form>
      {notFound ? (
        <p className="text-xs font-medium text-destructive" role="alert">
          {t("notFound")}
        </p>
      ) : null}
      <div className="h-72 overflow-hidden rounded-xl border border-border bg-muted sm:h-80">
        <LocationPicker
          value={point}
          focus={focus}
          onPick={(p) => set({ lat: String(p.lat), lng: String(p.lng) })}
          labels={labels}
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        {point ? (
          <span>
            {t("picked")} <span dir="ltr">{`${draft.lat}, ${draft.lng}`}</span>
          </span>
        ) : (
          <span>{t("hint")}</span>
        )}
        {point ? (
          <button
            type="button"
            className="font-medium text-primary hover:underline"
            onClick={() => set({ lat: "", lng: "" })}
          >
            {t("clear")}
          </button>
        ) : null}
      </div>
    </StepLayout>
  );
}

/** 9: the address (shared with guests only after booking). */
export function AddressStep({ draft, set, errors }: StepProps) {
  const t = useTranslations(`${T}.address`);
  const fields = ["street", "building", "city", "neighborhood", "zipCode"] as const;
  return (
    <StepLayout title={t("title")} text={t("text")}>
      {fields.map((name) => (
        <Field
          key={name}
          id={`wizard-${name}`}
          label={t(name)}
          error={draft[name] ? errors[name] : undefined}
          required={name === "city"}
        >
          <input
            id={`wizard-${name}`}
            value={draft[name]}
            onChange={(e) => set({ [name]: e.currentTarget.value })}
            placeholder={t(`${name}Placeholder`)}
            autoComplete={
              name === "street"
                ? "address-line1"
                : name === "building"
                  ? "address-line2"
                  : name === "city"
                    ? "address-level2"
                    : name === "zipCode"
                      ? "postal-code"
                      : "address-level3"
            }
            className={inputClass}
          />
        </Field>
      ))}
    </StepLayout>
  );
}
