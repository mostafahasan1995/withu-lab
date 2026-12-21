"use client";

import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { useActionState, useEffect, useRef, useState } from "react";
import { TrashIcon } from "@/components/business/contracts/contract-icons";
import { ImageIcon, PencilIcon } from "@/components/business/icons";
import {
  FailureBox,
  Field,
  fieldIds,
  inputClass,
  invalidProps,
} from "@/components/business/purchases/form-fields";
import { FolderIcon } from "@/components/business/warehouses/warehouse-icons";
import { Link } from "@/i18n/navigation";
import {
  BRAND_IMAGE_ACCEPT,
  BRAND_IMAGE_MAX_BYTES,
  LOOKUP_FIELDS,
  LOOKUP_TEXT_MAX,
  brandImageProblem,
  checkLookup,
  type BrandImageProblem,
  type LookupErrors,
  type LookupField,
  type LookupKind,
  type LookupValues,
} from "@/lib/business/product-settings";
import {
  deleteLookupAction,
  saveLookupAction,
  type LookupDeleteState,
  type LookupFormState,
} from "@/lib/business/product-settings-actions";

/**
 * The add / edit dialog body of a unit, category or brand (designs business-product-settings
 * 03-08), saved with a server action (works without JavaScript). The fields are checked in the
 * browser before sending (so a picked brand image is kept), and again by the action; an error
 * goes as soon as its field is valid again.
 */

const NS = "web.business.productSettings";

type Picked = { name: string; src: string | null; problem: BrandImageProblem | null };

/**
 * "صورة" of a brand (designs 05 and 08): the picker ("اختر الملف من جهازك" / "استعراض الملفات",
 * or a dropped file) or the image with its change (pencil) and remove (trash) buttons.
 */
function BrandImageZone({
  current,
  serverProblem,
  onProblem,
}: {
  /** `/media/…` of the saved image, or null. */
  current: string | null;
  serverProblem: BrandImageProblem | null;
  onProblem: (problem: BrandImageProblem | null) => void;
}) {
  const t = useTranslations(`${NS}.form.image`);
  const te = useTranslations(`${NS}.form.errors`);
  const inputRef = useRef<HTMLInputElement>(null);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [removed, setRemoved] = useState(false);
  const [over, setOver] = useState(false);
  // The preview is a blob: URL, released when replaced and when the dialog goes.
  useEffect(() => {
    const src = picked?.src;
    return () => {
      if (src) URL.revokeObjectURL(src);
    };
  }, [picked]);

  const pick = (file: File | null) => {
    if (!file) {
      setPicked(null);
      onProblem(null);
      return;
    }
    const problem = brandImageProblem(file);
    setPicked({ name: file.name, src: problem ? null : URL.createObjectURL(file), problem });
    onProblem(problem);
  };
  const clear = () => {
    if (picked) {
      if (inputRef.current) inputRef.current.value = "";
      pick(null);
    } else {
      setRemoved(true);
    }
  };
  const onDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setOver(false);
    const file = event.dataTransfer.files[0];
    const input = inputRef.current;
    if (!file || !input) return;
    const transfer = new DataTransfer();
    transfer.items.add(file);
    input.files = transfer.files;
    pick(file);
  };

  const shown = picked ? picked.src : removed ? null : current;
  const problem = picked ? picked.problem : serverProblem;
  const inputId = "brands-image";
  const errorId = `${inputId}-error`;
  const square =
    "inline-flex size-9 cursor-pointer items-center justify-center rounded-lg border border-border bg-card hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <span className="text-sm font-bold text-foreground" id={`${inputId}-label`}>
        {t("label")}
      </span>
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={onDrop}
        data-image-zone={shown ? "image" : "empty"}
        className={cn(
          "relative flex min-h-[8.5rem] flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border bg-muted/40 p-5 text-center transition-colors has-[input[type=file]:focus-visible]:ring-2 has-[input[type=file]:focus-visible]:ring-ring",
          over && "border-primary bg-accent",
          problem && "border-destructive",
        )}
      >
        <input
          ref={inputRef}
          id={inputId}
          name="image"
          type="file"
          accept={BRAND_IMAGE_ACCEPT}
          className="sr-only"
          aria-labelledby={`${inputId}-label`}
          aria-describedby={problem ? errorId : undefined}
          aria-invalid={problem ? true : undefined}
          onChange={(event) => pick(event.target.files?.[0] ?? null)}
        />
        {removed && !picked ? <input type="hidden" name="removeImage" value="1" /> : null}
        {shown ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element -- a same-origin /media or blob: preview; next/image would add style="" */}
            <img
              src={shown}
              alt={t("preview")}
              className="max-h-24 w-auto max-w-full rounded-md object-contain"
              data-brand-preview={picked ? "new" : "saved"}
            />
            <div className="absolute end-3 bottom-3 flex items-center gap-2">
              <label htmlFor={inputId} className={cn(square, "text-info")} data-image-change="true">
                <PencilIcon className="size-4" />
                <span className="sr-only">{t("change")}</span>
              </label>
              <button
                type="button"
                onClick={clear}
                className={cn(square, "text-destructive")}
                data-image-remove="true"
              >
                <TrashIcon className="size-4" />
                <span className="sr-only">{t("remove")}</span>
              </button>
            </div>
          </>
        ) : (
          <>
            <ImageIcon className="size-9 text-primary" />
            <span className="text-sm font-bold text-foreground">
              {picked ? picked.name : t("choose")}
            </span>
            <label
              htmlFor={inputId}
              data-image-browse="true"
              className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-border bg-card px-4 text-xs font-bold text-primary hover:bg-accent"
            >
              <FolderIcon className="size-4" />
              {t("browse")}
            </label>
          </>
        )}
      </div>
      {problem ? (
        <p id={errorId} className="text-xs font-medium text-destructive" data-field-error="true">
          {te(problem, { max: BRAND_IMAGE_MAX_BYTES / (1024 * 1024) })}
        </p>
      ) : null}
    </div>
  );
}

export function LookupForm({
  kind,
  id,
  initial,
  image,
  back,
}: {
  kind: LookupKind;
  /** Edit: the row's id. */
  id?: string;
  initial: LookupValues;
  /** Brands: `/media/…` of the saved image, or null. */
  image: string | null;
  back: string;
}) {
  const t = useTranslations(`${NS}.form`);
  const locale = useLocale();
  const [state, action, pending] = useActionState<LookupFormState, FormData>(saveLookupAction, {});
  const seq = state.seq ?? 0;
  const start = state.values ?? initial;
  const editing = Boolean(id);
  const fields = LOOKUP_FIELDS[kind];
  // Values typed since the last answer, to hide the errors of the fields fixed since.
  const [typed, setTyped] = useState<{ seq: number; values: Partial<LookupValues> }>({
    seq,
    values: {},
  });
  // Errors found in the browser when "حفظ" was pressed (the form was not sent).
  const [local, setLocal] = useState<{ seq: number; errors: LookupErrors } | null>(null);
  const [imageProblem, setImageProblem] = useState<{
    seq: number;
    problem: BrandImageProblem | null;
  }>({ seq, problem: null });
  const changed = typed.seq === seq ? typed.values : {};
  const live = checkLookup(kind, { ...start, ...changed }, editing);
  const found = local?.seq === seq ? local.errors : (state.errors ?? {});
  const errors = Object.fromEntries(
    Object.entries(found).filter(([field]) => !(field in changed) || field in live),
  ) as LookupErrors;
  const pickedProblem = imageProblem.seq === seq ? imageProblem.problem : null;

  const onChange = (event: React.ChangeEvent<HTMLFormElement>) => {
    const target = event.target as unknown as HTMLInputElement;
    const name = target.name as LookupField;
    if (!fields.includes(name)) return;
    setTyped((prev) => ({
      seq,
      values: { ...(prev.seq === seq ? prev.values : {}), [name]: target.value },
    }));
  };

  const onSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    const data = new FormData(event.currentTarget);
    const values: LookupValues = { name: "", symbol: "", description: "" };
    for (const field of fields) {
      const value = data.get(field);
      values[field] = typeof value === "string" ? value : "";
    }
    const problems = checkLookup(kind, values, editing);
    const firstInvalid = fields.find((field) => problems[field]);
    if (!firstInvalid && !pickedProblem) return;
    event.preventDefault();
    setLocal({ seq, errors: problems });
    setTyped({ seq, values: {} });
    const target = firstInvalid ? `${kind}-${firstInvalid}` : "brands-image";
    event.currentTarget.querySelector<HTMLElement>(`#${target}`)?.focus();
  };

  const field = (name: LookupField) => {
    const { id: inputId, errorId } = fieldIds(kind, name);
    const code = errors[name];
    const error = code ? t(`errors.${code}`, { max: LOOKUP_TEXT_MAX }) : null;
    const common = {
      id: inputId,
      name,
      defaultValue: start[name],
      placeholder: t(`placeholders.${name}`),
      ...invalidProps(error, errorId),
    };
    return (
      <Field key={name} id={inputId} errorId={errorId} label={t(`fields.${name}`)} error={error}>
        {name === "description" ? (
          <textarea {...common} rows={4} className={cn(inputClass, "h-[5.5rem] resize-y py-2.5")} />
        ) : (
          <input
            {...common}
            type="text"
            autoComplete="off"
            maxLength={LOOKUP_TEXT_MAX}
            className={inputClass}
          />
        )}
      </Field>
    );
  };

  const showFailure = state.error && state.error !== "invalid";

  return (
    <form
      key={seq}
      action={action}
      noValidate
      onChange={onChange}
      onSubmit={onSubmit}
      data-lookup-form={id ? "edit" : "add"}
      className="flex flex-col"
    >
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="back" value={back} />
      {id ? <input type="hidden" name="id" value={id} /> : null}
      <div className="flex flex-col gap-4 px-5 py-5 sm:px-6">
        {showFailure ? (
          <FailureBox title={t(`failure.${state.error}`)} message={state.message} />
        ) : null}
        <div className={cn("grid gap-4", kind === "units" && "sm:grid-cols-2")}>
          {fields.map(field)}
          {kind === "brands" ? (
            <BrandImageZone
              current={image}
              serverProblem={state.image ?? null}
              onProblem={(problem) => setImageProblem({ seq, problem })}
            />
          ) : null}
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-start gap-3 border-t border-border px-5 py-4 sm:px-6">
        <button
          type="submit"
          disabled={pending}
          aria-busy={pending || undefined}
          data-save={kind}
          className="inline-flex h-11 min-w-28 items-center justify-center rounded-lg bg-primary px-8 text-sm font-bold text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
        >
          {pending ? t("saving") : t("save")}
        </button>
        <Link
          href={back}
          scroll={false}
          className="inline-flex h-11 items-center justify-center rounded-lg border border-border bg-muted px-5 text-sm font-medium text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {t("cancel")}
        </Link>
      </div>
    </form>
  );
}

/**
 * The delete dialog's buttons ("تأكيد" / "إلغاء"). When the backend refuses, the dialog stays
 * open with its message.
 */
export function LookupDeleteForm({
  kind,
  id,
  locale,
  back,
  cancelId,
}: {
  kind: LookupKind;
  id: string;
  locale: string;
  back: string;
  cancelId: string;
}) {
  const t = useTranslations(NS);
  const [state, action, pending] = useActionState<LookupDeleteState, FormData>(
    deleteLookupAction,
    {},
  );
  return (
    <form action={action} className="mt-2 flex w-full flex-col gap-3" data-delete-form={kind}>
      {state.error ? (
        <FailureBox title={t(`deleteFailure.${state.error}`)} message={state.message} />
      ) : null}
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="back" value={back} />
      <div className="flex w-full flex-col gap-2 sm:flex-row">
        <button
          type="submit"
          disabled={pending}
          aria-busy={pending || undefined}
          data-confirm-delete="true"
          className="inline-flex h-11 flex-1 items-center justify-center rounded-lg bg-destructive px-4 text-sm font-bold text-destructive-foreground hover:bg-destructive/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
        >
          {t("confirm")}
        </button>
        <Link
          id={cancelId}
          href={back}
          scroll={false}
          className="inline-flex h-11 flex-1 items-center justify-center rounded-lg border border-border bg-card px-4 text-sm font-medium text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {t("cancel")}
        </Link>
      </div>
    </form>
  );
}
