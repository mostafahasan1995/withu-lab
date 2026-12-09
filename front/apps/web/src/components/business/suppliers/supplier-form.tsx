"use client";

import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { useActionState, useState } from "react";
import {
  FailureBox,
  Field,
  SelectBox,
  fieldIds,
  inputClass,
  invalidProps,
} from "@/components/business/purchases/form-fields";
import { ChevronDownIcon } from "@/components/business/contracts/contract-icons";
import { outlineLink } from "@/components/business/properties/parts";
import { Link } from "@/i18n/navigation";
import { saveSupplierAction, type SupplierFormState } from "@/lib/business/suppliers-actions";
import {
  PAYMENT_METHODS,
  SUPPLIER_FIELDS,
  checkSupplier,
  type SupplierErrors,
  type SupplierField,
  type SupplierValues,
} from "@/lib/business/suppliers";

/**
 * The add / edit supplier dialog body (designs business-suppliers 01-02), saved with a server
 * action (works without JavaScript). An error goes as soon as its field is valid again.
 */

const NS = "web.business.suppliers.form";
const PREFIX = "supplier";

export function SupplierForm({
  id,
  initial,
  back,
}: {
  /** Edit: the supplier's id. */
  id?: string;
  initial: SupplierValues;
  back: string;
}) {
  const t = useTranslations(NS);
  const locale = useLocale();
  const [state, action, pending] = useActionState<SupplierFormState, FormData>(
    saveSupplierAction,
    {},
  );
  const seq = state.seq ?? 0;
  const start = state.values ?? initial;
  // Values typed since the last answer, to hide the errors of the fields fixed since.
  const [typed, setTyped] = useState<{ seq: number; values: Partial<SupplierValues> }>({
    seq,
    values: {},
  });
  const changed = typed.seq === seq ? typed.values : {};
  const editing = Boolean(id);
  const live = checkSupplier({ ...start, ...changed }, editing);
  const errors = Object.fromEntries(
    Object.entries(state.errors ?? {}).filter(([field]) => !(field in changed) || field in live),
  ) as SupplierErrors;
  const onChange = (event: React.ChangeEvent<HTMLFormElement>) => {
    const target = event.target as unknown as HTMLInputElement;
    const name = target.name as SupplierField;
    if (!SUPPLIER_FIELDS.includes(name)) return;
    setTyped((prev) => ({
      seq,
      values: { ...(prev.seq === seq ? prev.values : {}), [name]: target.value },
    }));
  };

  const field = (name: SupplierField, type = "text", wide = false) => {
    const { id: inputId, errorId } = fieldIds(PREFIX, name);
    const error = errors[name] ? t(`errors.${errors[name]}`) : null;
    return (
      <Field id={inputId} errorId={errorId} label={t(`fields.${name}`)} error={error} wide={wide}>
        <input
          id={inputId}
          name={name}
          type={type}
          defaultValue={start[name]}
          placeholder={t(`fields.${name}`)}
          autoComplete="off"
          dir={type === "email" ? "ltr" : undefined}
          {...invalidProps(error, errorId)}
          className={cn(inputClass, type === "email" && "text-end")}
        />
      </Field>
    );
  };

  const phone = (() => {
    const { id: inputId, errorId } = fieldIds(PREFIX, "phone");
    const error = errors.phone ? t(`errors.${errors.phone}`) : null;
    return (
      <Field id={inputId} errorId={errorId} label={t("fields.phone")} error={error}>
        <div
          dir="ltr"
          className={cn(
            "flex min-w-0 items-stretch overflow-hidden rounded-lg border bg-card focus-within:ring-2 focus-within:ring-ring",
            error ? "border-destructive" : "border-border",
          )}
        >
          {/* The design's country code menu (same as the warehouse dialog); the backend takes
              Saudi mobiles only, so +966 is the one choice. */}
          <span className="relative flex shrink-0 items-center gap-1 border-e border-border bg-muted/50 ps-3 text-sm font-bold text-foreground">
            <span aria-hidden="true">🇸🇦</span>
            <select
              name="dialCode"
              aria-label={t("dialCode")}
              defaultValue="966"
              data-dial-code="true"
              className="h-full cursor-pointer appearance-none bg-transparent ps-1 pe-8 text-sm font-bold text-foreground focus-visible:outline-none"
            >
              <option value="966">+966</option>
            </select>
            <ChevronDownIcon className="pointer-events-none absolute end-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          </span>
          <input
            id={inputId}
            name="phone"
            type="tel"
            inputMode="numeric"
            autoComplete="off"
            maxLength={16}
            defaultValue={start.phone}
            placeholder="000 000 0000"
            {...invalidProps(error, errorId)}
            className="h-11 w-full min-w-0 bg-transparent px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none"
          />
        </div>
      </Field>
    );
  })();

  const method = (() => {
    const { id: inputId, errorId } = fieldIds(PREFIX, "paymentMethod");
    const error = errors.paymentMethod ? t(`errors.${errors.paymentMethod}`) : null;
    return (
      <Field id={inputId} errorId={errorId} label={t("fields.paymentMethod")} error={error}>
        <SelectBox
          id={inputId}
          name="paymentMethod"
          value={start.paymentMethod}
          placeholder={t("placeholders.paymentMethod")}
          options={PAYMENT_METHODS.map((m) => ({
            value: m,
            label: t(`paymentMethods.${m}` as never),
          }))}
          invalid={invalidProps(error, errorId)}
        />
      </Field>
    );
  })();

  const showFailure = state.error && state.error !== "invalid";

  return (
    <form
      key={seq}
      action={action}
      noValidate
      onChange={onChange}
      data-supplier-form={id ? "edit" : "add"}
      className="flex flex-col"
    >
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="back" value={back} />
      {id ? <input type="hidden" name="id" value={id} /> : null}
      <div className="flex flex-col gap-4 px-5 py-5 sm:px-6">
        {showFailure ? (
          <FailureBox title={t(`failure.${state.error}`)} message={state.message} />
        ) : null}
        <div className="grid gap-4 sm:grid-cols-2">
          {field("name")}
          {field("companyName")}
          {phone}
          {field("email", "email")}
          {/* The edit dialog has no payment method; its address takes the whole row (design 02). */}
          {field("address", "text", editing)}
          {editing ? null : method}
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-start gap-3 border-t border-border px-5 py-4 sm:px-6">
        <button
          type="submit"
          disabled={pending}
          data-save="supplier"
          className="inline-flex h-11 min-w-28 items-center justify-center rounded-lg bg-primary px-8 text-sm font-bold text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
        >
          {pending ? t("saving") : t("save")}
        </button>
        <Link href={back} scroll={false} className={cn(outlineLink, "h-11 px-5")}>
          {t("cancel")}
        </Link>
      </div>
    </form>
  );
}
