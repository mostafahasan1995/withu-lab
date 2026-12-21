"use client";

import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { checkItem, LIMITS } from "@/lib/site-pages/form";
import type { FieldError, ItemField, ItemValues, SiteItem } from "@/lib/site-pages/types";
import { TrashIcon } from "./icons";
import { Field, inputClass, Modal, NS, useFieldError } from "./parts";

export type ItemErrors = Partial<Record<ItemField, FieldError>>;

const dialogButton =
  "inline-flex h-11 flex-1 items-center justify-center rounded-lg px-4 text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60";
const cancelButton = cn(
  dialogButton,
  "border border-border bg-card font-medium text-foreground hover:bg-accent",
);

/** "إضافة بند" / "تعديل البند": title and description; checked here, then by the backend. */
export function ItemDialog({
  item,
  pending,
  errors,
  onSubmit,
  onClose,
}: {
  /** null = a new clause. */
  item: SiteItem | null;
  pending: boolean;
  /** Errors the server answered. */
  errors: ItemErrors;
  onSubmit: (values: ItemValues) => void;
  onClose: () => void;
}) {
  const t = useTranslations(`${NS}.dialog`);
  const errorText = useFieldError();
  const [values, setValues] = useState<ItemValues>({
    title: item?.title ?? "",
    description: item?.description ?? "",
  });
  const [local, setLocal] = useState<ItemErrors>({});
  const shown = { ...errors, ...local };

  const submit = () => {
    const checked = checkItem(values);
    if (!checked.ok) {
      setLocal(checked.fieldErrors);
      document.getElementById(`item-${Object.keys(checked.fieldErrors)[0]}`)?.focus();
      return;
    }
    onSubmit(values);
  };

  const set = (field: ItemField, value: string) => {
    setValues((prev) => ({ ...prev, [field]: value }));
    setLocal((prev) => ({ ...prev, [field]: undefined }));
  };

  const titleError = errorText(shown.title);
  const descriptionError = errorText(shown.description);

  return (
    <Modal
      id="item-form"
      title={item ? t("editTitle") : t("addTitle")}
      onClose={onClose}
      focusId="item-title"
      className="max-w-lg"
    >
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
        className="flex flex-col gap-4"
      >
        <Field id="item-title" label={t("fields.title")} error={titleError}>
          <input
            id="item-title"
            name="title"
            value={values.title}
            maxLength={LIMITS.title + 50}
            onChange={(event) => set("title", event.target.value)}
            aria-invalid={titleError ? true : undefined}
            aria-describedby={titleError ? "item-title-error" : undefined}
            className={cn(inputClass(Boolean(titleError)), "h-11")}
          />
        </Field>
        <Field id="item-description" label={t("fields.description")} error={descriptionError}>
          <textarea
            id="item-description"
            name="description"
            rows={6}
            value={values.description}
            onChange={(event) => set("description", event.target.value)}
            aria-invalid={descriptionError ? true : undefined}
            aria-describedby={descriptionError ? "item-description-error" : undefined}
            className={cn(inputClass(Boolean(descriptionError)), "h-auto min-h-32 py-2 leading-6")}
          />
        </Field>
        <div className="mt-2 flex flex-col gap-2 sm:flex-row">
          <button
            type="submit"
            disabled={pending}
            data-item-submit
            className={cn(dialogButton, "bg-primary text-primary-foreground hover:bg-primary/90")}
          >
            {pending ? t("saving") : t("save")}
          </button>
          <button type="button" onClick={onClose} className={cancelButton}>
            {t("cancel")}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/**
 * "هل أنت متأكد من حذف البند؟": the delete pattern of this batch's designs (admin-banners
 * banners-s-2, admin-bookings-v2 s-1): red trash box, title, "can't restore" line, تأكيد + إلغاء.
 */
export function DeleteItemDialog({
  pending,
  onConfirm,
  onClose,
}: {
  pending: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const t = useTranslations(`${NS}.delete`);
  const small =
    "inline-flex h-8 flex-1 items-center justify-center rounded-lg px-4 text-xs font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60";
  return (
    <Modal
      id="item-delete"
      alert
      title={
        <span className="flex flex-col items-center gap-3">
          <span className="flex size-12 items-center justify-center rounded-lg border border-destructive/20 bg-destructive/10 text-destructive">
            <TrashIcon className="size-5" />
          </span>
          {t("title")}
        </span>
      }
      titleClassName="text-base"
      describedBy="item-delete-body"
      onClose={onClose}
      focusId="item-delete-cancel"
      className="max-w-[19rem] items-center gap-3 p-5 text-center"
    >
      <p id="item-delete-body" className="text-xs text-muted-foreground">
        {t("body")}
      </p>
      <div className="mt-2 flex w-full gap-2">
        <button
          type="button"
          onClick={onConfirm}
          disabled={pending}
          data-confirm-delete
          className={cn(
            small,
            "bg-destructive text-destructive-foreground hover:bg-destructive/90",
          )}
        >
          {t("confirm")}
        </button>
        <button
          id="item-delete-cancel"
          type="button"
          onClick={onClose}
          className={cn(small, "border border-border bg-card text-foreground hover:bg-accent")}
        >
          {t("cancel")}
        </button>
      </div>
    </Modal>
  );
}
