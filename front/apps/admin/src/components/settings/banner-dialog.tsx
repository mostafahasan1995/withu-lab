"use client";

import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { startTransition, useActionState, useState } from "react";
import { ChevronEndIcon, PlusIcon } from "@/components/icons";
import { Link } from "@/i18n/navigation";
import { saveBannerAction, type BannerFormState } from "@/lib/settings/banners-actions";
import {
  BANNER_IMAGE_TYPES,
  BANNER_SLIDERS,
  bannerValues,
  checkBanner,
  DESCRIPTION_MAX,
  emptyBannerValues,
  oneLineBreak,
  TITLE_MAX,
  type Banner,
  type BannerField,
  type BannerValues,
} from "@/lib/settings/banners";
import { DialogFrame, DialogHeader } from "./dialog-frame";
import {
  cancelClass,
  DialogFooter,
  FailureBox,
  fieldClass,
  FieldErrorText,
  inputClass,
  labelClass,
} from "./form-bits";
import { ImageField, type ImageChoice } from "./image-field";
import { PencilIcon } from "./settings-icons";

const FIRST_FIELD = "banner-slider";
/** The fields in the dialog's order (the first one with an error gets the focus). */
const FIELDS: BannerField[] = ["slider", "title", "description", "buttonText", "link", "image"];

type FieldErrors = NonNullable<BannerFormState["fieldErrors"]>;

/**
 * "اضافة بنر" (design -3) or "تعديل" (design -1). Saved with a server action; the list comes
 * back with a notice. A field's error goes as soon as its value is valid again.
 */
export function BannerDialog({ banner, closeHref }: { banner: Banner | null; closeHref: string }) {
  const t = useTranslations("admin.banners.form");
  const ts = useTranslations("admin.settings.dialog");
  const locale = useLocale();
  const editing = banner !== null;
  const [state, action, pending] = useActionState<BannerFormState, FormData>(saveBannerAction, {});
  const [values, setValues] = useState<BannerValues>(
    banner ? bannerValues(banner) : emptyBannerValues(),
  );
  const [image, setImage] = useState<ImageChoice>({ file: null, keepCurrent: editing });
  // Errors found in the browser before sending (a wrong or too big image is never uploaded).
  const [local, setLocal] = useState<{ seq: number; round: number; errors: FieldErrors } | null>(
    null,
  );
  const [touched, setTouched] = useState<{ round: string; fields: Set<BannerField> }>({
    round: "",
    fields: new Set(),
  });

  // Errors of the last check (the browser's, or the server's answer after it), minus the
  // fields fixed since then.
  const seq = state.seq ?? 0;
  const fromBrowser = local !== null && local.seq === seq;
  const round = fromBrowser ? `b${local.round}` : `s${seq}`;
  const reported: FieldErrors = fromBrowser ? local.errors : (state.fieldErrors ?? {});
  const live = checkBanner(values, { file: image.file, hasCurrent: image.keepCurrent });
  const changed = touched.round === round ? touched.fields : new Set<BannerField>();
  const errors = Object.fromEntries(
    Object.entries(reported).filter(
      ([field]) => !changed.has(field as BannerField) || field in live,
    ),
  ) as FieldErrors;

  const touch = (field: BannerField) =>
    setTouched((prev) => ({
      round,
      fields: new Set([...(prev.round === round ? prev.fields : []), field]),
    }));
  const set = (field: keyof BannerValues) => (value: string) => {
    setValues((prev) => ({ ...prev, [field]: value }));
    touch(field);
  };
  const described = (field: BannerField) =>
    errors[field]
      ? { "aria-invalid": true as const, "aria-describedby": `banner-${field}-error` }
      : {};

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const first = FIELDS.find((field) => field in live);
    if (first) {
      setLocal((prev) => ({ seq, round: (prev?.round ?? 0) + 1, errors: live }));
      document.getElementById(`banner-${first}`)?.focus();
      return;
    }
    const form = new FormData(event.currentTarget);
    if (image.file) form.set("image", image.file, image.file.name);
    form.set("keepImage", image.keepCurrent ? "1" : "0");
    startTransition(() => action(form));
  };

  const label = (field: BannerField, htmlFor = `banner-${field}`) => (
    <label htmlFor={htmlFor} className={labelClass}>
      {t(`fields.${field}`)}
    </label>
  );

  return (
    <DialogFrame
      closeHref={closeHref}
      labelledBy="banner-dialog-title"
      size="form"
      name="banner-form"
      focusId={FIRST_FIELD}
    >
      <DialogHeader
        titleId="banner-dialog-title"
        title={editing ? t("editTitle") : t("addTitle")}
        subtitle={editing ? t("editBody") : t("addBody")}
        icon={editing ? <PencilIcon className="size-5" /> : <PlusIcon className="size-5" />}
        closeHref={closeHref}
      />
      <form
        onSubmit={submit}
        noValidate
        className="flex flex-col"
        data-banner-form={editing ? "edit" : "add"}
      >
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="back" value={closeHref} />
        {banner ? <input type="hidden" name="id" value={banner.id} /> : null}

        <div className="flex flex-col gap-4 px-5 py-5 sm:px-6">
          {/* Field errors show next to their fields; this box is for the other failures. */}
          <FailureBox
            error={state.error === "invalid" ? undefined : state.error}
            message={state.message}
            seq={seq}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <div className={fieldClass()}>
              {label("slider")}
              <div className="relative">
                <select
                  id={FIRST_FIELD}
                  name="slider"
                  value={values.slider}
                  onChange={(event) => set("slider")(event.target.value)}
                  className={`${inputClass} cursor-pointer appearance-none pe-9`}
                  {...described("slider")}
                >
                  {BANNER_SLIDERS.map((n) => (
                    <option key={n} value={String(n)}>
                      {n}
                    </option>
                  ))}
                </select>
                <ChevronEndIcon className="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 rotate-90 text-muted-foreground" />
              </div>
              <FieldErrorText id="banner-slider-error" error={errors.slider} />
            </div>
            <div className={fieldClass()}>
              {label("title")}
              {/* One line like the design's field; it grows to a second line when the title
                  has its line break (the site's two-line title). */}
              <textarea
                id="banner-title"
                name="title"
                rows={values.title.includes("\n") ? 2 : 1}
                value={values.title}
                onChange={(event) => set("title")(oneLineBreak(event.target.value))}
                placeholder={t("placeholders.title")}
                maxLength={TITLE_MAX}
                className={cn(inputClass, "h-auto resize-none py-[0.6875rem] leading-5")}
                {...described("title")}
              />
              <FieldErrorText id="banner-title-error" error={errors.title} />
            </div>
            <div className={fieldClass(true)}>
              {label("description")}
              <textarea
                id="banner-description"
                name="description"
                rows={3}
                value={values.description}
                onChange={(event) => set("description")(event.target.value)}
                placeholder={t("placeholders.description")}
                maxLength={DESCRIPTION_MAX}
                className={`${inputClass} h-auto min-h-[4.25rem] resize-none py-3`}
                {...described("description")}
              />
              <FieldErrorText id="banner-description-error" error={errors.description} />
            </div>
            <div className={fieldClass()}>
              {label("buttonText")}
              <input
                id="banner-buttonText"
                name="buttonText"
                type="text"
                value={values.buttonText}
                onChange={(event) => set("buttonText")(event.target.value)}
                placeholder={t("placeholders.buttonText")}
                className={inputClass}
                {...described("buttonText")}
              />
              <FieldErrorText id="banner-buttonText-error" error={errors.buttonText} />
            </div>
            <div className={fieldClass()}>
              {label("link")}
              <input
                id="banner-link"
                name="link"
                type="url"
                inputMode="url"
                dir="ltr"
                value={values.link}
                onChange={(event) => set("link")(event.target.value)}
                placeholder={t("placeholders.link")}
                className={`${inputClass} rtl:placeholder:text-end`}
                {...described("link")}
              />
              <FieldErrorText id="banner-link-error" error={errors.link} />
            </div>
            <div className={fieldClass(true)}>
              {label("image")}
              <ImageField
                id="banner-image"
                accept={BANNER_IMAGE_TYPES}
                current={banner?.image ?? null}
                choice={image}
                onChange={(next) => {
                  setImage(next);
                  touch("image");
                }}
                dropTitle={t("dropTitle")}
                hint={t("imageHint")}
                shape="wide"
                invalid={Boolean(errors.image)}
                describedBy={errors.image ? "banner-image-error" : undefined}
              />
              <FieldErrorText id="banner-image-error" error={errors.image} />
            </div>
          </div>
        </div>

        <DialogFooter
          submitLabel={editing ? ts("save") : ts("add")}
          pending={pending}
          note={editing ? ts("savedAfterConfirm") : undefined}
          cancel={
            <Link href={closeHref} scroll={false} className={cancelClass} data-action="cancel">
              {ts("cancel")}
            </Link>
          }
        />
      </form>
    </DialogFrame>
  );
}
