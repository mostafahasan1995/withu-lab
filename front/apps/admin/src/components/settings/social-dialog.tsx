"use client";

import { useLocale, useTranslations } from "next-intl";
import { startTransition, useActionState, useState } from "react";
import { PlusIcon } from "@/components/icons";
import { Link } from "@/i18n/navigation";
import { saveSocialAction, type FooterFormState } from "@/lib/settings/footer-actions";
import {
  checkSocial,
  ICON_TYPES,
  type SocialField,
  type SocialLink,
  type SocialValues,
} from "@/lib/settings/footer";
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

const FIRST_FIELD = "social-name";

/**
 * Add / edit a social link of the footer. The design has no screen for it, so it is the
 * banner dialog's frame with the fields the backend keeps: name, link and icon.
 */
export function SocialDialog({
  social,
  footerId,
  closeHref,
}: {
  social: SocialLink | null;
  footerId: string | null;
  closeHref: string;
}) {
  const t = useTranslations("admin.footer.socialForm");
  const ts = useTranslations("admin.settings.dialog");
  const locale = useLocale();
  const editing = social !== null;
  const [state, action, pending] = useActionState<FooterFormState<SocialField>, FormData>(
    saveSocialAction,
    {},
  );
  const [values, setValues] = useState<SocialValues>({
    name: social?.name ?? "",
    url: social?.url ?? "",
  });
  const [icon, setIcon] = useState<ImageChoice>({ file: null, keepCurrent: editing });
  const [touched, setTouched] = useState<{ seq: number; fields: Set<SocialField> }>({
    seq: 0,
    fields: new Set(),
  });

  const seq = state.seq ?? 0;
  const live = checkSocial(values, { file: icon.file, hasCurrent: icon.keepCurrent });
  const changed = touched.seq === seq ? touched.fields : new Set<SocialField>();
  const errors = Object.fromEntries(
    Object.entries(state.fieldErrors ?? {}).filter(
      ([field]) => !changed.has(field as SocialField) || field in live,
    ),
  ) as NonNullable<FooterFormState<SocialField>["fieldErrors"]>;

  const touch = (field: SocialField) =>
    setTouched((prev) => ({
      seq,
      fields: new Set([...(prev.seq === seq ? prev.fields : []), field]),
    }));
  const described = (field: SocialField) =>
    errors[field]
      ? { "aria-invalid": true as const, "aria-describedby": `social-${field}-error` }
      : {};

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (icon.file) form.set("icon", icon.file, icon.file.name);
    form.set("keepIcon", icon.keepCurrent ? "1" : "0");
    startTransition(() => action(form));
  };

  return (
    <DialogFrame
      closeHref={closeHref}
      labelledBy="social-dialog-title"
      size="form"
      name="social-form"
      focusId={FIRST_FIELD}
    >
      <DialogHeader
        titleId="social-dialog-title"
        title={editing ? t("editTitle") : t("addTitle")}
        subtitle={editing ? t("editBody") : t("addBody")}
        icon={editing ? <PencilIcon className="size-5" /> : <PlusIcon className="size-5" />}
        closeHref={closeHref}
      />
      <form
        onSubmit={submit}
        noValidate
        className="flex flex-col"
        data-social-form={editing ? "edit" : "add"}
      >
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="footerId" value={footerId ?? ""} />
        {social ? <input type="hidden" name="id" value={social.id} /> : null}

        <div className="flex flex-col gap-4 px-5 py-5 sm:px-6">
          {/* Field errors show next to their fields; this box is for the other failures. */}
          <FailureBox
            error={state.error === "invalid" ? undefined : state.error}
            message={state.message}
            seq={seq}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <div className={fieldClass()}>
              <label htmlFor={FIRST_FIELD} className={labelClass}>
                {t("fields.name")}
              </label>
              <input
                id={FIRST_FIELD}
                name="name"
                type="text"
                dir="auto"
                value={values.name}
                onChange={(event) => {
                  setValues((prev) => ({ ...prev, name: event.target.value }));
                  touch("name");
                }}
                placeholder={t("placeholders.name")}
                className={inputClass}
                {...described("name")}
              />
              <FieldErrorText id="social-name-error" error={errors.name} />
            </div>
            <div className={fieldClass()}>
              <label htmlFor="social-url" className={labelClass}>
                {t("fields.url")}
              </label>
              <input
                id="social-url"
                name="url"
                type="url"
                inputMode="url"
                dir="ltr"
                value={values.url}
                onChange={(event) => {
                  setValues((prev) => ({ ...prev, url: event.target.value }));
                  touch("url");
                }}
                placeholder={t("placeholders.url")}
                className={`${inputClass} rtl:placeholder:text-end`}
                {...described("url")}
              />
              <FieldErrorText id="social-url-error" error={errors.url} />
            </div>
            <div className={fieldClass(true)}>
              <label htmlFor="social-icon" className={labelClass}>
                {t("fields.icon")}
              </label>
              <ImageField
                id="social-icon"
                accept={ICON_TYPES}
                current={social?.icon ?? null}
                choice={icon}
                onChange={(next) => {
                  setIcon(next);
                  touch("icon");
                }}
                dropTitle={t("dropTitle")}
                hint={t("iconHint")}
                shape="square"
                invalid={Boolean(errors.icon)}
                describedBy={errors.icon ? "social-icon-error" : undefined}
              />
              <FieldErrorText id="social-icon-error" error={errors.icon} />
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
