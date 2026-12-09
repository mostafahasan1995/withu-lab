"use client";

import { useLocale, useTranslations } from "next-intl";
import { startTransition, useActionState, useRef, useState } from "react";
import { Link } from "@/i18n/navigation";
import {
  saveDescriptionAction,
  saveLogoAction,
  type FooterFormState,
} from "@/lib/settings/footer-actions";
import { footerHref, LOGO_TYPES, type FooterInfo } from "@/lib/settings/footer";
import { FailureBox, FieldErrorText, inputClass, labelClass } from "./form-bits";
import { ImageIcon, InfoIcon, TrashIcon, UploadIcon } from "./settings-icons";
import { imageError } from "@/lib/settings/banners";

/**
 * "المعلومات" card of the footer page: the description and the logo. The design shows no save
 * button, so: the description gets "حفظ" / "إلغاء" as soon as it differs from the saved text;
 * "تغيير الصورة" uploads the picked logo at once; the trash asks before it removes the logo.
 */
export function FooterInfoCard({ footer }: { footer: FooterInfo }) {
  const t = useTranslations("admin.footer.info");
  const locale = useLocale();
  const [description, setDescription] = useState(footer.description);
  const [saved, setSaved] = useState(footer.description);
  // A new saved text from the server (after a save): the field starts from it.
  if (saved !== footer.description) {
    setSaved(footer.description);
    setDescription(footer.description);
  }
  const dirty = description.trim() !== footer.description.trim();
  const [textState, saveText, savingText] = useActionState<FooterFormState, FormData>(
    saveDescriptionAction,
    {},
  );
  const [logoState, saveLogo, savingLogo] = useActionState<FooterFormState<"logo">, FormData>(
    saveLogoAction,
    {},
  );
  const [logoError, setLogoError] = useState<ReturnType<typeof imageError>>(null);
  const logoInput = useRef<HTMLInputElement>(null);

  const hidden = (
    <>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="footerId" value={footer.id ?? ""} />
    </>
  );

  const pickLogo = (file: File | undefined) => {
    if (!file) return;
    const error = imageError(file, LOGO_TYPES);
    setLogoError(error);
    if (error) return;
    const form = new FormData();
    form.set("locale", locale);
    form.set("footerId", footer.id ?? "");
    form.set("logo", file, file.name);
    startTransition(() => saveLogo(form));
  };

  const shownLogoError = logoError ?? logoState.fieldErrors?.logo;

  return (
    <section
      aria-labelledby="footer-info-title"
      className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 sm:p-5"
      data-footer-info="true"
    >
      <h2
        id="footer-info-title"
        className="flex items-center gap-2 text-base font-bold text-foreground"
      >
        <InfoIcon className="size-4 text-primary" />
        {t("title")}
      </h2>
      <FailureBox
        error={textState.error ?? (logoState.error === "invalid" ? undefined : logoState.error)}
        message={textState.message ?? logoState.message}
        seq={(textState.seq ?? 0) + (logoState.seq ?? 0)}
      />
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <form action={saveText} className="flex min-w-0 flex-col gap-2" data-footer-description>
          {hidden}
          <label htmlFor="footer-description" className={labelClass}>
            {t("description")}
          </label>
          <textarea
            id="footer-description"
            name="description"
            rows={1}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder={t("descriptionPlaceholder")}
            className={`${inputClass} field-sizing-content h-auto min-h-[2.375rem] resize-none py-2 text-xs`}
          />
          {dirty ? (
            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={savingText}
                aria-busy={savingText || undefined}
                data-action="save-description"
                className="inline-flex h-9 items-center justify-center rounded-lg bg-primary px-5 text-sm font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
              >
                {t("save")}
              </button>
              <button
                type="button"
                onClick={() => setDescription(footer.description)}
                data-action="reset-description"
                className="inline-flex h-9 items-center justify-center rounded-lg border border-border bg-card px-4 text-sm font-bold text-foreground hover:bg-accent"
              >
                {t("cancel")}
              </button>
            </div>
          ) : null}
        </form>

        <div
          className="flex flex-wrap items-center gap-3 rounded-xl bg-muted/50 p-3"
          data-footer-logo={footer.logo ? "set" : "none"}
        >
          {footer.logo ? (
            // eslint-disable-next-line @next/next/no-img-element -- same-origin /media URL
            <img
              src={footer.logo}
              alt={t("logo")}
              className="h-10 w-[6.5rem] shrink-0 object-contain"
            />
          ) : (
            <span
              className="flex h-10 w-[6.5rem] shrink-0 items-center justify-center rounded-md border border-dashed border-border text-muted-foreground"
              aria-label={t("noLogo")}
            >
              <ImageIcon className="size-5" />
            </span>
          )}
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="text-sm font-medium text-foreground">{t("logo")}</span>
            <span className="text-xs text-muted-foreground" dir="ltr">
              {t("logoHint")}
            </span>
          </div>
          <input
            ref={logoInput}
            id="footer-logo"
            type="file"
            accept={LOGO_TYPES.join(",")}
            className="sr-only"
            aria-label={footer.logo ? t("changeLogo") : t("chooseLogo")}
            aria-describedby={shownLogoError ? "footer-logo-error" : undefined}
            onChange={(event) => {
              pickLogo(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
          <button
            type="button"
            onClick={() => logoInput.current?.click()}
            disabled={savingLogo}
            aria-busy={savingLogo || undefined}
            data-action="change-logo"
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-card px-3 text-sm text-foreground shadow-sm hover:bg-accent disabled:opacity-60"
          >
            <UploadIcon className="size-4" />
            {savingLogo ? t("uploading") : footer.logo ? t("changeLogo") : t("chooseLogo")}
          </button>
          {footer.logo ? (
            <Link
              href={footerHref({ deleteLogo: true })}
              scroll={false}
              aria-label={t("deleteLogo")}
              data-action="delete-logo"
              className="flex size-9 items-center justify-center rounded-lg text-destructive hover:bg-destructive/10"
            >
              <TrashIcon className="size-5" />
            </Link>
          ) : null}
          <div className="basis-full empty:hidden">
            <FieldErrorText id="footer-logo-error" error={shownLogoError} />
          </div>
        </div>
      </div>
    </section>
  );
}
