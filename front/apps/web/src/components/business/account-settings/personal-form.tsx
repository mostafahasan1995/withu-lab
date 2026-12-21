"use client";

import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { useActionState, useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDownIcon } from "@/components/business/contracts/contract-icons";
import { ImageIcon } from "@/components/business/icons";
import { Link } from "@/i18n/navigation";
import {
  ABOUT_MAX,
  BRANDING_ACCEPT,
  BRANDING_MAX_BYTES,
  brandingProblem,
  displayPhone,
  PERSONAL_MAX,
  personalValues,
  type AccountProfile,
  type BrandingProblem,
  type IdentityType,
  type PersonalField,
  type PersonalFormState,
  type PersonalValues,
  type TypeAccount,
} from "@/lib/business/account-settings";
import { savePersonalAction } from "@/lib/business/account-settings-actions";

const inputClass =
  "h-11 w-full min-w-0 rounded-lg border border-border bg-card px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive";
const labelClass = "text-sm font-bold text-foreground";

export const PERSONAL_FIRST_FIELD = "personal-username";

const IDENTITY_OPTIONS: readonly IdentityType[] = ["identity", "residence"];
const TYPE_ACCOUNT_OPTIONS: readonly TypeAccount[] = ["business", "company"];

/** The avatar picker: the current (or picked) image, and "تغيير الصورة". */
function AvatarField({
  current,
  picked,
  problem,
  onPick,
}: {
  current: string | null;
  picked: { src: string | null } | null;
  problem: BrandingProblem | null;
  onPick: (file: File | null) => void;
}) {
  const t = useTranslations("web.business.accountSettings.personal");
  const shown = picked?.src ?? (picked ? null : current);
  return (
    <div className="flex items-center justify-between gap-3" data-field-wrap="image">
      <div className="flex flex-col gap-2">
        <span className={labelClass}>{t("dialog.avatarLabel")}</span>
        <label
          htmlFor="personal-image"
          data-change-image="true"
          className="inline-flex h-9 cursor-pointer items-center gap-2 self-start rounded-lg bg-accent px-3 text-xs font-bold text-primary hover:bg-accent/70 focus-within:ring-2 focus-within:ring-ring"
        >
          <ImageIcon className="size-4" />
          {t("dialog.changeImage")}
        </label>
        <input
          id="personal-image"
          name="image"
          type="file"
          accept={BRANDING_ACCEPT}
          className="sr-only"
          aria-invalid={problem ? true : undefined}
          onChange={(event) => onPick(event.target.files?.[0] ?? null)}
        />
        {problem ? (
          <p className="text-xs font-medium text-destructive" data-field-error="true">
            {t(`dialog.imageError.${problem}`, { max: BRANDING_MAX_BYTES / (1024 * 1024) })}
          </p>
        ) : null}
      </div>
      <span className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-muted/40 text-primary">
        {shown ? (
          // eslint-disable-next-line @next/next/no-img-element -- a same-origin /media or blob: preview; next/image would add style=""
          <img
            src={shown}
            alt={t("avatarAlt")}
            data-avatar-preview={picked ? "new" : "saved"}
            className="size-full object-cover"
          />
        ) : (
          <ImageIcon className="size-7" />
        )}
      </span>
    </div>
  );
}

/** The body of the "تعديل المعلومات" modal. Works without JavaScript (posts to a server action). */
export function PersonalForm({ profile, back }: { profile: AccountProfile; back: string }) {
  const t = useTranslations("web.business.accountSettings.personal");
  const tf = useTranslations("web.business.pricing.common.failure");
  const locale = useLocale();
  const [state, action, pending] = useActionState<PersonalFormState, FormData>(
    savePersonalAction,
    {},
  );
  const seq = state.seq ?? 0;
  const values: PersonalValues = state.values ?? personalValues(profile);

  const [pick, setPick] = useState<{
    seq: number;
    src: string | null;
    problem: BrandingProblem | null;
  } | null>(null);
  const picked = pick && pick.seq === seq ? pick : null;
  const urls = useRef<string[]>([]);
  useEffect(() => () => urls.current.forEach((url) => URL.revokeObjectURL(url)), []);

  const onPick = (file: File | null) => {
    if (picked?.src) URL.revokeObjectURL(picked.src);
    if (!file) {
      setPick(null);
      return;
    }
    const problem = brandingProblem(file);
    const src = problem ? null : URL.createObjectURL(file);
    if (src) urls.current.push(src);
    setPick({ seq, src, problem });
  };

  const failureRef = useRef<HTMLDivElement>(null);
  const failed = state.error && state.error !== "invalid";
  useEffect(() => {
    if (failed) failureRef.current?.focus();
  }, [failed, state.seq]);

  const error = (name: PersonalField) => state.fieldErrors?.[name];
  const described = (name: PersonalField) =>
    error(name)
      ? { "aria-invalid": true as const, "aria-describedby": `personal-${name}-error` }
      : {};

  const field = (name: PersonalField, control: ReactNode, wide = false) => {
    const err = error(name);
    return (
      <div className={cn("flex min-w-0 flex-col gap-2", wide && "sm:col-span-2")}>
        <label htmlFor={`personal-${name}`} className={labelClass}>
          {t(`fields.${name}`)}
        </label>
        {control}
        {err ? (
          <p
            id={`personal-${name}-error`}
            className="text-xs font-medium text-destructive"
            data-field-error="true"
          >
            {err === "email" ? t("emailError") : t("tooLong", { max: PERSONAL_MAX })}
          </p>
        ) : null}
      </div>
    );
  };

  const text = (name: PersonalField) => (
    <input
      id={`personal-${name}`}
      name={name}
      type={name === "email" ? "email" : "text"}
      dir={name === "email" ? "ltr" : undefined}
      defaultValue={values[name] ?? ""}
      maxLength={PERSONAL_MAX}
      data-field={name}
      className={inputClass}
      {...described(name)}
    />
  );

  const select = (name: "identityType" | "typeAccount", options: readonly string[]) => (
    <div className="relative">
      <select
        id={`personal-${name}`}
        name={name}
        defaultValue={values[name] ?? options[0]}
        data-field={name}
        className={cn(inputClass, "appearance-none pe-9")}
      >
        {options.map((option) => (
          <option key={option} value={option}>
            {t(`options.${name}.${option}`)}
          </option>
        ))}
      </select>
      <ChevronDownIcon className="pointer-events-none absolute inset-y-0 end-3 my-auto size-4 text-muted-foreground" />
    </div>
  );

  const readOnly = (name: "phone" | "city", value: string) => (
    <div className="flex min-w-0 flex-col gap-2">
      <label className={cn(labelClass, "flex items-center gap-1")}>
        {t(`fields.${name}`)}
        <span className="text-xs font-medium text-muted-foreground">{t("dialog.viewOnly")}</span>
      </label>
      <input
        type="text"
        value={value}
        readOnly
        disabled
        dir={name === "phone" ? "ltr" : undefined}
        data-field={`${name}-readonly`}
        className={cn(
          inputClass,
          "cursor-not-allowed bg-muted/40 text-muted-foreground",
          name === "phone" && "text-end",
        )}
      />
    </div>
  );

  return (
    <form
      key={seq}
      action={action}
      noValidate
      className="flex flex-col gap-5 px-5 py-5 sm:px-6"
      data-personal-form="edit"
    >
      <input type="hidden" name="locale" value={locale} />

      {failed ? (
        <div
          ref={failureRef}
          tabIndex={-1}
          role="alert"
          data-form-error={state.error}
          className="flex flex-col gap-1 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive focus-visible:outline-none"
        >
          <p className="font-bold">{state.error ? tf(state.error) : null}</p>
          {state.message ? <p>{state.message}</p> : null}
        </div>
      ) : null}

      <AvatarField
        current={profile.image}
        picked={picked}
        problem={picked?.problem ?? null}
        onPick={onPick}
      />

      <section className="flex flex-col gap-4" aria-labelledby="personal-owner-title">
        <h3 id="personal-owner-title" className="text-sm font-bold text-primary">
          {t("dialog.ownerSection")}
        </h3>
        <div className="grid gap-4 sm:grid-cols-2">
          {field("username", text("username"))}
          {field("email", text("email"))}
          {field("identityType", select("identityType", IDENTITY_OPTIONS))}
          {field("identityResidence", text("identityResidence"))}
          {readOnly("phone", displayPhone(profile.phone))}
          {readOnly("city", profile.city ?? "")}
        </div>
      </section>

      <section className="flex flex-col gap-4" aria-labelledby="personal-establishment-title">
        <h3 id="personal-establishment-title" className="text-sm font-bold text-primary">
          {t("dialog.establishmentSection")}
        </h3>
        <div className="grid gap-4 sm:grid-cols-2">
          {field("typeAccount", select("typeAccount", TYPE_ACCOUNT_OPTIONS))}
          {field("companyName", text("companyName"))}
          {field("taxNumber", text("taxNumber"))}
          {field("commercialRegistrationNo", text("commercialRegistrationNo"))}
          {field(
            "about",
            <textarea
              id="personal-about"
              name="about"
              rows={3}
              defaultValue={values.about ?? ""}
              maxLength={ABOUT_MAX}
              data-field="about"
              className={cn(inputClass, "h-auto min-h-24 py-2.5")}
              {...described("about")}
            />,
            true,
          )}
        </div>
      </section>

      <div className="flex justify-end gap-3 border-t border-border pt-4">
        <Link
          href={back}
          scroll={false}
          data-action="cancel-personal"
          className="inline-flex h-11 min-w-28 items-center justify-center rounded-lg border border-border bg-card px-6 text-sm font-medium text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {t("cancel")}
        </Link>
        <button
          type="submit"
          disabled={pending || Boolean(picked?.problem)}
          aria-busy={pending || undefined}
          data-save-personal="true"
          className="inline-flex h-11 min-w-28 items-center justify-center rounded-lg bg-primary px-8 text-sm font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {pending ? t("saving") : t("save")}
        </button>
      </div>
    </form>
  );
}
