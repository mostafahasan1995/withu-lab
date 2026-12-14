"use client";

import { cn } from "@withu/ui";
import { Logo } from "@withu/theme/logo";
import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "@/i18n/navigation";
import { noPropertyFilters, propertiesHref } from "@/lib/business/properties";
import type { FormError } from "@/lib/business/properties-form";
import {
  PHOTO_FIELDS,
  PHOTOS_MAX_TOTAL_BYTES,
  PHOTOS_PER_SAVE,
  photoProblem,
  pickedFiles,
  totalBytes,
} from "@/lib/business/unit-photos";
import {
  canProceed,
  draftKey,
  emptyDraft,
  firstInvalidStep,
  LAST_STEP,
  nextStep,
  parseDraft,
  prevStep,
  stepErrors,
  stepName,
  type WizardCity,
  type WizardContext,
  type WizardDraft,
  type WizardErrors,
  type WizardLookups,
} from "@/lib/business/wizard";
import { submitWizardAction, uploadWizardVideoAction } from "@/lib/business/wizard-actions";
import { VIDEO_FIELD, videoProblem } from "@/lib/business/wizard-media";
import {
  AddressStep,
  AmenitiesStep,
  ClassificationStep,
  GuestsStep,
  LocationStep,
  PhotosStep,
  StartStep,
  StayTypeStep,
  TitleStep,
  type StepProps,
  type WizardFiles,
} from "./steps-basics";
import {
  BookingStep,
  DiscountsStep,
  EntryStep,
  HostStep,
  PreviewStep,
  PricesStep,
  ServicesStep,
  VibeStep,
  WeekendStep,
} from "./steps-details";
import { ArrowNextIcon, ArrowStartIcon, SaveIcon } from "./wizard-icons";

type Props = {
  lookups: WizardLookups;
  cities: WizardCity[];
  /** The signed-in owner: the local draft is kept per account. */
  accountId: string;
  /** `?property=`: start as "add a unit to this property". */
  propertyId: string | null;
};

type Failure = { error: FormError | "video"; message?: string };

/**
 * "Add property / unit" wizard of the business area (design: 18 steps after an intro, own top
 * bar without the sidebar). The state lives here; "Save and exit" keeps it in localStorage
 * for this account and the page resumes from it. "Confirm" sends everything at once
 * (src/lib/business/wizard-actions.ts).
 */
export function PropertyWizard({ lookups, cities, accountId, propertyId }: Props) {
  const t = useTranslations("web.business.wizard");
  const locale = useLocale();
  const router = useRouter();
  const [draft, setDraft] = useState<WizardDraft>(() =>
    withProperty(emptyDraft(), propertyId, lookups),
  );
  const [files, setFiles] = useState<WizardFiles>({ cover: null, gallery: [], video: null });
  const [pickProblem, setPickProblem] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  /** Field errors the server answered (a taken unit number), until the field changes. */
  const [answered, setAnswered] = useState<WizardErrors>({});
  const [doneHref, setDoneHref] = useState<string | null>(null);

  // Resume a saved draft (after the first render, so the server and the browser agree).
  useEffect(() => {
    const saved = parseDraft(readStorage(draftKey(accountId)));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage is browser-only
    if (saved) setDraft(withProperty(saved, propertyId, lookups));
  }, [accountId, propertyId, lookups]);

  const ctx: WizardContext = useMemo(
    () => ({ lookups, photos: { cover: files.cover !== null, gallery: files.gallery.length } }),
    [lookups, files],
  );
  const step = draft.step;
  const errors = useMemo(
    () => ({ ...stepErrors(step, draft, ctx), ...answered }),
    [step, draft, ctx, answered],
  );
  // A unit number the server refused keeps "Next" off until it changes.
  const ready =
    canProceed(step, draft, ctx) && !(stepName(step) === "classification" && answered.unitNumber);

  const set = (patch: Partial<WizardDraft>) => {
    setFailure(null);
    setAnswered((a) =>
      Object.fromEntries(Object.entries(a).filter(([field]) => !(field in patch))),
    );
    setDraft((d) => ({ ...d, ...patch }));
  };
  const go = (to: number) => {
    setFailure(null);
    setDraft((d) => ({ ...d, step: to }));
    window.scrollTo({ top: 0 });
  };

  function saveAndExit() {
    writeStorage(draftKey(accountId), JSON.stringify(draft));
    router.push(propertiesHref(noPropertyFilters));
  }

  /* ----- photos ----- */
  function pickCover(picked: File[]) {
    const list = pickedFiles(picked);
    if (list.length === 0) {
      setFiles((f) => ({ ...f, cover: null }));
      return;
    }
    const problem =
      photoProblem(list, 1) ??
      (totalBytes([...list, ...files.gallery]) > PHOTOS_MAX_TOTAL_BYTES ? "photo_total" : null);
    setPickProblem(problem);
    if (!problem) setFiles((f) => ({ ...f, cover: list[0] ?? null }));
  }
  function pickGallery(picked: File[]) {
    const all = [...files.gallery, ...pickedFiles(picked)];
    const problem =
      photoProblem(all, PHOTOS_PER_SAVE) ??
      (totalBytes(files.cover ? [files.cover, ...all] : all) > PHOTOS_MAX_TOTAL_BYTES
        ? "photo_total"
        : null);
    setPickProblem(problem);
    if (!problem) setFiles((f) => ({ ...f, gallery: all }));
  }
  function pickVideo(file: File | null) {
    const problem = file ? videoProblem(file) : null;
    setPickProblem(problem);
    if (!problem) setFiles((f) => ({ ...f, video: file }));
  }

  /* ----- confirm ----- */
  async function submit() {
    const invalid = firstInvalidStep(draft, ctx);
    if (invalid !== null) {
      go(invalid);
      setFailure({ error: "invalid" });
      return;
    }
    setSending(true);
    setFailure(null);
    const form = new FormData();
    form.set("locale", locale);
    form.set("draft", JSON.stringify(draft));
    if (files.cover) form.append(PHOTO_FIELDS.cover, files.cover, files.cover.name);
    for (const photo of files.gallery) form.append(PHOTO_FIELDS.photos, photo, photo.name);
    try {
      const result = await submitWizardAction(form);
      if (!result.ok) {
        if (result.step) setDraft((d) => ({ ...d, step: result.step ?? d.step }));
        if (result.fields) setAnswered(result.fields);
        setFailure({ error: result.error, ...(result.message ? { message: result.message } : {}) });
        return;
      }
      // Saved: the draft is done.
      removeStorage(draftKey(accountId));
      if (files.video && result.unitId) {
        const body = new FormData();
        body.set("locale", locale);
        body.set("unitId", result.unitId);
        body.append(VIDEO_FIELD, files.video, files.video.name);
        const video = await uploadWizardVideoAction(body);
        if (!video.ok) {
          setDoneHref(result.href);
          setFailure({ error: "video" });
          return;
        }
      }
      router.push(result.href);
    } catch {
      setFailure({ error: "unavailable" });
    } finally {
      setSending(false);
    }
  }

  const props: StepProps = { draft, set, errors, lookups };
  const coverList = useMemo(() => (files.cover ? [files.cover] : []), [files.cover]);
  const coverUrl = usePreview(coverList);

  return (
    <div className="flex min-h-dvh flex-1 flex-col bg-background">
      <header className="sticky top-0 z-20 flex h-20 items-center justify-between gap-4 border-b border-border bg-card px-4 sm:px-8">
        <Logo className="h-8 w-auto sm:h-10" />
        <button
          type="button"
          onClick={saveAndExit}
          className="flex h-11 items-center gap-2 rounded-lg border border-border bg-muted/50 px-5 text-sm font-medium text-foreground transition-colors hover:bg-accent"
        >
          <SaveIcon className="size-4" />
          {t("saveExit")}
        </button>
      </header>

      <main className="flex flex-1 flex-col justify-center" aria-labelledby="step-title">
        {step === 0 ? (
          <Intro onStart={() => go(1)} />
        ) : (
          <StepBody
            step={step}
            props={props}
            cities={cities}
            files={files}
            pickCover={pickCover}
            pickGallery={pickGallery}
            removeGallery={(i) =>
              setFiles((f) => ({ ...f, gallery: f.gallery.filter((_, j) => j !== i) }))
            }
            pickVideo={pickVideo}
            pickProblem={pickProblem}
            coverUrl={coverUrl}
          />
        )}
      </main>

      {step > 0 ? (
        <footer className="sticky bottom-0 z-20 border-t border-border bg-card">
          <Progress step={step} />
          {failure ? (
            <FailureLine
              failure={failure}
              doneHref={doneHref}
              onContinue={(href) => router.push(href)}
            />
          ) : null}
          <div className="mx-auto flex max-w-[37.5rem] items-center justify-between gap-4 px-4 py-3">
            <button
              type="button"
              onClick={() => go(prevStep(step, draft))}
              className="flex h-11 items-center gap-2 rounded-lg border border-border bg-card px-5 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              <ArrowStartIcon className="size-4" />
              {t("prev")}
            </button>
            <p className="flex flex-col items-center text-xs" aria-live="polite">
              <span className="font-bold text-foreground">{t("progress")}</span>
              <span className="text-muted-foreground" dir="ltr">
                <span className="font-bold text-primary">{step}</span>
                {` / ${LAST_STEP}`}
              </span>
            </p>
            {step < LAST_STEP ? (
              <button
                type="button"
                onClick={() => go(nextStep(step, draft))}
                disabled={!ready}
                className={primaryButton}
              >
                {t("next")}
                <ArrowNextIcon className="size-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={submit}
                disabled={sending || doneHref !== null}
                className={primaryButton}
              >
                {sending ? t("sending") : t("confirm")}
              </button>
            )}
          </div>
        </footer>
      ) : null}
    </div>
  );
}

/** `?property=` of one of the owner's properties: the wizard adds a unit to it. */
function withProperty(d: WizardDraft, id: string | null, l: WizardLookups): WizardDraft {
  if (!id || !l.properties.some((p) => p.id === id)) return d;
  return { ...d, mode: "unit", propertyId: id };
}

const primaryButton =
  "flex h-11 min-w-28 items-center justify-center gap-2 rounded-lg bg-primary px-6 text-sm font-bold text-primary-foreground transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50";

function usePreview(files: File[]): string | null {
  const url = useMemo(() => (files[0] ? URL.createObjectURL(files[0]) : null), [files]);
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  return url;
}

/** The step's page. */
function StepBody({
  step,
  props,
  cities,
  files,
  pickCover,
  pickGallery,
  removeGallery,
  pickVideo,
  pickProblem,
  coverUrl,
}: {
  step: number;
  props: StepProps;
  cities: WizardCity[];
  files: WizardFiles;
  pickCover: (files: File[]) => void;
  pickGallery: (files: File[]) => void;
  removeGallery: (index: number) => void;
  pickVideo: (file: File | null) => void;
  pickProblem: string | null;
  coverUrl: string | null;
}) {
  switch (stepName(step)) {
    case "start":
      return <StartStep {...props} />;
    case "classification":
      return <ClassificationStep {...props} />;
    case "stayType":
      return <StayTypeStep {...props} />;
    case "guests":
      return <GuestsStep {...props} />;
    case "amenities":
      return <AmenitiesStep {...props} />;
    case "photos":
      return (
        <PhotosStep
          files={files}
          onCover={pickCover}
          onGallery={pickGallery}
          onRemoveGallery={removeGallery}
          onVideo={pickVideo}
          problem={pickProblem}
          errors={props.errors}
        />
      );
    case "title":
      return <TitleStep {...props} />;
    case "location":
      return <LocationStep {...props} cities={cities} />;
    case "address":
      return <AddressStep {...props} />;
    case "vibe":
      return <VibeStep {...props} />;
    case "booking":
      return <BookingStep {...props} />;
    case "prices":
      return <PricesStep {...props} />;
    case "weekend":
      return <WeekendStep {...props} />;
    case "services":
      return <ServicesStep {...props} />;
    case "discounts":
      return <DiscountsStep {...props} />;
    case "entry":
      return <EntryStep {...props} />;
    case "host":
      return <HostStep {...props} />;
    case "preview":
      return (
        <PreviewStep
          draft={props.draft}
          cover={coverUrl}
          categoryName={
            props.lookups.categories.find((c) => c.id === props.draft.categoryId)?.name ?? null
          }
        />
      );
    default:
      return null;
  }
}

/** Progress line: one segment per step, filled up to the current one (follows the direction). */
function Progress({ step }: { step: number }) {
  const t = useTranslations("web.business.wizard");
  return (
    <div
      className="mx-auto flex h-1 max-w-[81.25rem] bg-muted"
      role="progressbar"
      aria-valuemin={1}
      aria-valuemax={LAST_STEP}
      aria-valuenow={step}
      aria-label={t("progressLabel", { step, total: LAST_STEP })}
    >
      {Array.from({ length: LAST_STEP }, (_, i) => (
        <span key={i} className={cn("flex-1", i < step && "bg-primary")} />
      ))}
    </div>
  );
}

function FailureLine({
  failure,
  doneHref,
  onContinue,
}: {
  failure: Failure;
  doneHref: string | null;
  onContinue: (href: string) => void;
}) {
  const t = useTranslations("web.business.wizard.failure");
  return (
    <div
      role="alert"
      className="mx-auto flex max-w-[56.25rem] flex-wrap items-center justify-center gap-3 px-4 pt-3 text-center text-sm font-medium text-destructive"
    >
      <span>{t(failure.error)}</span>
      {failure.message ? <span className="text-foreground">{failure.message}</span> : null}
      {doneHref ? (
        <button
          type="button"
          onClick={() => onContinue(doneHref)}
          className="font-bold text-primary underline"
        >
          {t("continue")}
        </button>
      ) : null}
    </div>
  );
}

/** The intro (design 00): two photos and the invitation to start. */
function Intro({ onStart }: { onStart: () => void }) {
  const t = useTranslations("web.business.wizard.intro");
  return (
    <div className="mx-auto grid w-full max-w-[81.25rem] items-center gap-10 px-4 py-10 sm:px-8 lg:grid-cols-[1fr_1.4fr] lg:gap-20">
      <div className="flex flex-col gap-5">
        <p className="flex items-center gap-2 text-xs font-bold text-primary">
          <span aria-hidden="true" className="h-px w-6 bg-highlight" />
          {t("eyebrow")}
        </p>
        <h1
          id="step-title"
          className="text-4xl leading-tight font-bold text-foreground sm:text-5xl"
        >
          {t("title")} <span className="text-primary">{t("titleAccent")}</span>
        </h1>
        <p className="max-w-md text-sm leading-7 text-muted-foreground">{t("text")}</p>
        <button type="button" onClick={onStart} className={cn(primaryButton, "self-start")}>
          {t("start")}
          <ArrowNextIcon className="size-4" />
        </button>
      </div>
      <div className="grid grid-cols-[1.35fr_1fr] items-end gap-1">
        <div className="relative aspect-[393/494] overflow-hidden rounded-2xl bg-muted">
          <Image
            src="/mock/stay-2.webp"
            alt=""
            fill
            priority
            sizes="(min-width: 1440px) 27.29vw, (min-width: 1024px) 393px, 55vw"
            className="absolute inset-0 size-full object-cover"
          />
        </div>
        <div className="relative aspect-[290/372] overflow-hidden rounded-2xl bg-muted">
          <Image
            src="/mock/category-villa.webp"
            alt=""
            fill
            sizes="(min-width: 1440px) 20.14vw, (min-width: 1024px) 290px, 40vw"
            className="absolute inset-0 size-full object-cover"
          />
        </div>
      </div>
    </div>
  );
}

/* localStorage can throw (private mode, quota, blocked storage): the draft is then not kept. */
function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}
function writeStorage(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Not kept; the owner leaves anyway.
  }
}
function removeStorage(key: string) {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Nothing to remove.
  }
}
