"use client";

import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { useActionState, useMemo, useRef, useState } from "react";
import { TrashIcon } from "@/components/business/contracts/contract-icons";
import { PlusIcon } from "@/components/business/icons";
import { outlineLink } from "@/components/business/properties/parts";
import { Link } from "@/i18n/navigation";
import { saveInvoiceAction, type InvoiceFormState } from "@/lib/business/purchases-actions";
import { inventoryRoutes } from "@/lib/business/routes";
import {
  DISCOUNT_TYPES,
  MAX_LINES,
  checkInvoiceDraft,
  emptyDraft,
  emptyLine,
  formatAmount,
  lineAmounts,
  riyals,
  totalsOf,
  type DraftErrors,
  type InvoiceDraft,
  type InvoiceKind,
  type LineDraft,
  type ParentOption,
  type PurchaseLookups,
} from "@/lib/business/purchases";
import { FailureBox, Field, SelectBox, fieldIds, inputClass, invalidProps } from "./form-fields";

/**
 * The purchase invoice form (design business-purchases 03: invoice data, products, summary) and
 * the returned invoice form (02, one product, inside the dialog). The values are kept here and
 * posted as JSON to the server action; the totals are worked out like the backend does
 * (halalas, half up), so the summary shows what will be stored.
 */

const NS = "web.business.purchases.form";
const PREFIX = "inv";

type Props = {
  kind: InvoiceKind;
  lookups: PurchaseLookups;
  /** Returned invoices: the purchase invoices with a balance left. */
  parents?: ParentOption[];
  /** The list href (filters kept after the save). */
  back: string;
  cancelHref: string;
  /** Edit (purchase invoices only): the invoice's id and its saved values. */
  id?: string;
  initial?: InvoiceDraft;
};

export function InvoiceForm({ kind, lookups, parents = [], back, cancelHref, id, initial }: Props) {
  const t = useTranslations(NS);
  const tb = useTranslations("web.business");
  const locale = useLocale();
  const currency = tb("currency");
  const [state, action, pending] = useActionState<InvoiceFormState, FormData>(
    saveInvoiceAction,
    {},
  );
  const [draft, setDraft] = useState<InvoiceDraft>(() => initial ?? emptyDraft());
  const formRef = useRef<HTMLFormElement>(null);
  // Errors shown: the server's last answer, or what was checked / fixed here since it.
  const seq = state.seq ?? 0;
  const [local, setLocal] = useState<{ seq: number; errors: DraftErrors } | null>(null);
  const errors = local && local.seq === seq ? local.errors : (state.errors ?? {});
  const setErrors = (next: DraftErrors) => setLocal({ seq, errors: next });

  const rates = useMemo(
    () => new Map(lookups.taxes.map((tax) => [tax.id, tax.rate])),
    [lookups.taxes],
  );
  const amounts = draft.lines.map((line) =>
    lineAmounts({
      count: line.count,
      priceUnit: line.priceUnit,
      discountType: line.discountType,
      discount: line.discount,
      vatRate: line.taxId ? (rates.get(line.taxId) ?? "0") : "0",
    }),
  );
  const totals = totalsOf(amounts);

  /** A changed field's error goes; the others stay until the next save. */
  const clear = (keys: string[]) => {
    if (!keys.some((key) => key in errors)) return;
    setErrors(Object.fromEntries(Object.entries(errors).filter(([key]) => !keys.includes(key))));
  };
  const set = (field: keyof Omit<InvoiceDraft, "lines">, value: string) => {
    setDraft((prev) => ({ ...prev, [field]: value }));
    clear([field]);
  };
  const setLine = (index: number, patch: Partial<LineDraft>) => {
    setDraft((prev) => ({
      ...prev,
      lines: prev.lines.map((line, i) => (i === index ? { ...line, ...patch } : line)),
    }));
    clear(Object.keys(patch).map((key) => `lines.${index}.${key}`));
  };
  /** Picking a product fills what is still empty from the product card. */
  const pickProduct = (index: number, productId: string) => {
    const product = lookups.products.find((p) => p.id === productId);
    const line = draft.lines[index];
    if (!line) return;
    const patch: Partial<LineDraft> = { productId };
    if (product) {
      if (!line.categoryName) patch.categoryName = product.name;
      if (!line.priceUnit && product.price && Number(product.price) > 0)
        patch.priceUnit = product.price;
      if (
        !line.accountId &&
        product.accountId &&
        lookups.accounts.some((a) => a.id === product.accountId)
      )
        patch.accountId = product.accountId;
      if (!line.taxId && product.taxId && rates.has(product.taxId)) patch.taxId = product.taxId;
    }
    setLine(index, patch);
  };
  const addLine = () =>
    setDraft((prev) =>
      prev.lines.length >= MAX_LINES ? prev : { ...prev, lines: [...prev.lines, emptyLine()] },
    );
  /** The design has a delete button on every product; the only one is emptied instead. */
  const removeLine = (index: number) => {
    setDraft((prev) => ({
      ...prev,
      lines: prev.lines.length > 1 ? prev.lines.filter((_, i) => i !== index) : [emptyLine()],
    }));
    // Errors of the lines after it moved up one place: show them again on the next save.
    setErrors(
      Object.fromEntries(Object.entries(errors).filter(([key]) => !key.startsWith("lines."))),
    );
  };

  const onSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    const found = checkInvoiceDraft(draft, kind);
    if (Object.keys(found).length) {
      event.preventDefault();
      setErrors(found);
      const firstKey = Object.keys(found)[0]!.replace(/\./g, "-");
      requestAnimationFrame(() =>
        formRef.current?.querySelector<HTMLElement>(`#${PREFIX}-${firstKey}`)?.focus(),
      );
    }
  };

  const errorOf = (key: string) => (errors[key] ? t(`errors.${errors[key]}`) : null);
  const ids = (key: string) => fieldIds(PREFIX, key.replace(/\./g, "-"));

  const text = (key: keyof Omit<InvoiceDraft, "lines">, label: string, type = "text") => {
    const { id, errorId } = ids(key);
    const error = errorOf(key);
    return (
      <Field id={id} errorId={errorId} label={label} error={error}>
        <input
          id={id}
          type={type}
          value={draft[key]}
          onChange={(e) => set(key, e.target.value)}
          placeholder={type === "date" ? undefined : label}
          {...invalidProps(error, errorId)}
          className={inputClass}
        />
      </Field>
    );
  };
  const select = (
    key: keyof Omit<InvoiceDraft, "lines">,
    label: string,
    placeholder: string,
    options: { value: string; label: string }[],
    onValue?: (value: string) => void,
  ) => {
    const { id, errorId } = ids(key);
    const error = errorOf(key);
    return (
      <Field id={id} errorId={errorId} label={label} error={error}>
        <SelectBox
          id={id}
          value={draft[key]}
          options={options}
          placeholder={placeholder}
          invalid={invalidProps(error, errorId)}
          onValue={onValue ?? ((value) => set(key, value))}
        />
      </Field>
    );
  };

  const supplierOptions = lookups.suppliers.map((s) => ({ value: s.id, label: s.label }));
  const termOptions = lookups.paymentTerms.map((term) => ({ value: term.id, label: term.label }));
  const accountOptions = lookups.accounts.map((a) => ({ value: a.id, label: a.label }));

  const lineFields = (line: LineDraft, index: number, withDiscountType: boolean) => {
    const key = (field: keyof LineDraft) => `lines.${index}.${field}`;
    const lineText = (
      field: "categoryName" | "count" | "priceUnit" | "discount",
      label: string,
      extra: { inputMode?: "numeric" | "decimal"; suffix?: string } = {},
    ) => {
      const { id, errorId } = ids(key(field));
      const error = errorOf(key(field));
      const input = (
        <input
          id={id}
          type="text"
          inputMode={extra.inputMode}
          dir={extra.inputMode ? "ltr" : undefined}
          value={line[field]}
          onChange={(e) => setLine(index, { [field]: e.target.value })}
          placeholder={label}
          {...invalidProps(error, errorId)}
          className={cn(inputClass, extra.inputMode && "text-end", extra.suffix && "pe-14")}
        />
      );
      return (
        <Field id={id} errorId={errorId} label={label} error={error}>
          {extra.suffix ? (
            <div className="relative">
              {input}
              <span className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-xs font-bold text-foreground">
                {extra.suffix}
              </span>
            </div>
          ) : (
            input
          )}
        </Field>
      );
    };
    const lineSelect = (
      field: "productId" | "accountId" | "taxId" | "discountType",
      label: string,
      placeholder: string,
      options: { value: string; label: string }[],
      onValue: (value: string) => void,
    ) => {
      const { id, errorId } = ids(key(field));
      const error = errorOf(key(field));
      return (
        <Field id={id} errorId={errorId} label={label} error={error}>
          <SelectBox
            id={id}
            value={line[field]}
            options={options}
            placeholder={placeholder}
            invalid={invalidProps(error, errorId)}
            onValue={onValue}
          />
        </Field>
      );
    };
    return {
      product: lineSelect(
        "productId",
        t("fields.product"),
        // The dialog's placeholders are the labels; the add page says "اختر …" (designs 02, 03).
        kind === "returned" ? t("fields.product") : t("placeholders.product"),
        lookups.products.map((p) => ({ value: p.id, label: p.label })),
        (value) => pickProduct(index, value),
      ),
      name: lineText("categoryName", t("fields.categoryName")),
      account: lineSelect(
        "accountId",
        t("fields.account"),
        t("placeholders.account"),
        accountOptions,
        (value) => setLine(index, { accountId: value }),
      ),
      count: lineText("count", t("fields.count"), { inputMode: "numeric" }),
      price: lineText("priceUnit", t("fields.priceUnit"), {
        inputMode: "decimal",
        suffix: currency,
      }),
      tax: lineSelect(
        "taxId",
        t("fields.tax"),
        t("placeholders.tax"),
        lookups.taxes.map((tax) => ({
          value: tax.id,
          label: `${tax.label} (${Number(tax.rate)}%)`,
        })),
        (value) => setLine(index, { taxId: value }),
      ),
      discountType: withDiscountType
        ? lineSelect(
            "discountType",
            t("fields.discountType"),
            t("placeholders.discountType"),
            DISCOUNT_TYPES.map((type) => ({ value: type, label: t(`discountTypes.${type}`) })),
            (value) => setLine(index, { discountType: value === "percent" ? "percent" : "fixed" }),
          )
        : null,
      discount: lineText("discount", t("fields.discount"), { inputMode: "decimal" }),
    };
  };

  const failure =
    state.error && state.error !== "invalid" ? (
      <FailureBox title={t(`failure.${state.error}`)} message={state.message} />
    ) : Object.keys(errors).length ? (
      <FailureBox title={t("failure.invalid")} />
    ) : null;

  const hidden = (
    <>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="kind" value={kind} />
      {id ? <input type="hidden" name="id" value={id} /> : null}
      <input type="hidden" name="back" value={back} />
      <input type="hidden" name="draft" value={JSON.stringify(draft)} />
    </>
  );

  const buttons = (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="submit"
        disabled={pending}
        data-save="invoice"
        className="inline-flex h-11 min-w-28 items-center justify-center rounded-lg bg-primary px-8 text-sm font-bold text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
      >
        {pending ? t("saving") : t("save")}
      </button>
      <Link
        href={cancelHref}
        scroll={kind === "purchases"}
        className={cn(outlineLink, "h-11 px-5")}
      >
        {t("cancel")}
      </Link>
    </div>
  );

  if (kind === "returned") {
    const line = draft.lines[0] ?? emptyLine();
    const f = lineFields(line, 0, false);
    const parentOptions = parents
      .filter((p) => !draft.supplierId || !p.supplierId || p.supplierId === draft.supplierId)
      .map((p) => ({ value: p.id, label: p.label }));
    const total = amounts[0]?.total ?? 0;
    return (
      <form
        ref={formRef}
        action={action}
        onSubmit={onSubmit}
        noValidate
        data-invoice-form="returned"
        className="flex flex-col"
      >
        {hidden}
        <div className="flex flex-col gap-4 px-5 py-5 sm:px-6">
          {failure}
          <div className="grid gap-4 sm:grid-cols-2">
            {text("invoiceNumber", t("fields.invoiceNumber"))}
            {select(
              "parentInvoice",
              t("fields.parentInvoice"),
              t("placeholders.parentInvoice"),
              parentOptions,
              (value) => {
                // The original invoice's supplier is the returned invoice's supplier.
                const parent = parents.find((p) => p.id === value);
                const supplierId = draft.supplierId || parent?.supplierId || "";
                setDraft((prev) => ({ ...prev, parentInvoice: value, supplierId }));
                clear(["parentInvoice", "supplierId"]);
              },
            )}
            {select("supplierId", t("fields.supplier"), t("fields.supplier"), supplierOptions)}
            {select(
              "accountPaidId",
              t("fields.accountPaid"),
              t("placeholders.account"),
              accountOptions,
            )}
            {text("dueDate", t("fields.dueDate"), "date")}
            {text("releaseDate", t("fields.releaseDate"), "date")}
            {text("supplyDate", t("fields.supplyDate"), "date")}
            {select("paymentTermId", t("fields.paymentTerm"), t("fields.paymentTerm"), termOptions)}
            {f.product}
            {f.name}
            {f.account}
            {f.count}
            {f.price}
            {f.discount}
            {f.tax}
            <Field
              id={`${PREFIX}-total`}
              errorId={`${PREFIX}-total-error`}
              label={t("fields.total")}
            >
              <input
                id={`${PREFIX}-total`}
                type="text"
                readOnly
                dir="ltr"
                value={formatAmount(riyals(total), currency)}
                data-line-total="0"
                className={cn(inputClass, "text-end")}
              />
            </Field>
          </div>
        </div>
        <div className="flex justify-start border-t border-border px-5 py-4 sm:px-6">{buttons}</div>
      </form>
    );
  }

  return (
    <form
      ref={formRef}
      action={action}
      onSubmit={onSubmit}
      noValidate
      data-invoice-form="purchases"
      className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]"
    >
      {hidden}
      <div className="flex min-w-0 flex-col gap-6">
        {failure}
        <section
          aria-labelledby="invoice-data-title"
          className="flex flex-col gap-5 rounded-xl border border-border bg-card p-4 text-card-foreground shadow-sm sm:p-5"
        >
          <h2 id="invoice-data-title" className="text-base font-bold text-foreground">
            {t("dataTitle")}
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {text("invoiceNumber", t("fields.invoiceNumber"))}
            {select(
              "supplierId",
              t("fields.supplier"),
              t("placeholders.supplier"),
              supplierOptions,
            )}
            {text("dueDate", t("fields.dueDate"), "date")}
            {select(
              "paymentTermId",
              t("fields.paymentTerm"),
              t("placeholders.paymentTerm"),
              termOptions,
            )}
            {text("releaseDate", t("fields.releaseDate"), "date")}
            {text("supplyDate", t("fields.supplyDate"), "date")}
          </div>

          <div className="flex items-center justify-between gap-3">
            <h3 className="text-base font-bold text-foreground">{t("products")}</h3>
            <button
              type="button"
              onClick={addLine}
              disabled={draft.lines.length >= MAX_LINES}
              data-add-line="true"
              className={cn(outlineLink, "disabled:opacity-60")}
            >
              <PlusIcon className="size-4" />
              {t("addLine")}
            </button>
          </div>
          {/* The backend needs a product on every purchase line (it adds the stock): say so. */}
          {lookups.products.length === 0 ? (
            <p
              role="note"
              className="rounded-lg border border-border bg-muted/50 px-3 py-2 text-xs text-muted-foreground"
              data-no-products="true"
            >
              {t("productRequired")}{" "}
              <Link
                href={`${inventoryRoutes.items}?add=1`}
                data-add-product="true"
                className="font-bold text-primary underline-offset-2 hover:underline"
              >
                {t("addProduct")}
              </Link>
            </p>
          ) : null}
          {errors.lines ? (
            <p className="text-xs font-medium text-destructive" data-field-error="true">
              {t("errors.lines")}
            </p>
          ) : null}
          <ol className="flex flex-col gap-4">
            {draft.lines.map((line, index) => {
              const f = lineFields(line, index, true);
              return (
                <li
                  // Lines have no id of their own; the index is their identity while editing.
                  key={index}
                  data-line={index}
                  className="flex flex-col gap-4 rounded-xl bg-muted/50 p-4"
                >
                  <div className="flex items-center justify-between gap-3">
                    <h4 className="text-sm font-bold text-foreground">
                      {t("lineTitle", { n: index + 1 })}
                    </h4>
                    <button
                      type="button"
                      onClick={() => removeLine(index)}
                      aria-label={t("removeLine", { n: index + 1 })}
                      data-remove-line={index}
                      className="flex size-8 items-center justify-center rounded-md text-destructive hover:bg-destructive/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <TrashIcon className="size-4" />
                    </button>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    {f.product}
                    {f.name}
                    {f.account}
                    {f.count}
                    {f.price}
                    {f.tax}
                    {f.discountType}
                    {f.discount}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
        {buttons}
      </div>

      <aside
        aria-labelledby="invoice-summary-title"
        data-summary="true"
        className="flex flex-col gap-1 rounded-xl border border-border bg-card p-4 text-card-foreground shadow-sm lg:sticky lg:top-24"
      >
        <h2
          id="invoice-summary-title"
          className="mb-2 flex h-11 items-center justify-center rounded-lg bg-primary text-sm font-bold text-primary-foreground"
        >
          {t("summary.title")}
        </h2>
        <SummaryRow
          label={t("summary.discount")}
          value={formatAmount(riyals(totals.discount), currency)}
          name="discount"
        />
        <SummaryRow
          label={t("summary.taxable")}
          value={formatAmount(riyals(totals.taxable), currency)}
          name="taxable"
        />
        <SummaryRow
          label={t("summary.vat")}
          value={formatAmount(riyals(totals.vat), currency)}
          name="vat"
        />
        <SummaryRow
          label={t("summary.total")}
          value={formatAmount(riyals(totals.total), currency)}
          name="total"
          strong
        />
      </aside>
    </form>
  );
}

function SummaryRow({
  label,
  value,
  name,
  strong,
}: {
  label: string;
  value: string;
  name: string;
  strong?: boolean;
}) {
  return (
    <p
      className={cn(
        "flex items-center justify-between gap-3 py-2.5",
        strong ? "pt-3" : "border-b border-dashed border-border",
      )}
    >
      <span className="text-xs text-muted-foreground">{label}</span>
      <span
        dir="ltr"
        data-total={name}
        className={cn(
          "shrink-0 font-bold whitespace-nowrap text-foreground",
          strong ? "text-base" : "text-xs",
        )}
      >
        {value}
      </span>
    </p>
  );
}
