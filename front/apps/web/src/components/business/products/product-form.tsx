"use client";

import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { useActionState, useState } from "react";
import { ChevronDownIcon, TrashIcon } from "@/components/business/contracts/contract-icons";
import {
  FailureBox,
  Field,
  SelectBox,
  fieldIds,
  inputClass,
  invalidProps,
} from "@/components/business/purchases/form-fields";
import { Link } from "@/i18n/navigation";
import { lookupPath } from "@/lib/business/product-settings";
import {
  PRODUCT_TEXT_MAX,
  PRODUCT_TYPES,
  TAX_TYPES,
  checkProduct,
  missingChoices,
  productValuesFrom,
  type ProductChoices,
  type ProductComponentInput,
  type ProductErrors,
  type ProductField,
  type ProductNeed,
  type ProductNumberField,
  type ProductSelectField,
  type ProductTypeValue,
  type ProductValues,
} from "@/lib/business/products";
import {
  deleteProductAction,
  saveProductAction,
  type ProductDeleteState,
  type ProductFormState,
} from "@/lib/business/products-actions";
import { inventoryRoutes } from "@/lib/business/routes";

/**
 * The add / edit dialog body of a product, saved with a server action (works without
 * JavaScript). The fields are checked in the browser before sending and again by the action; a
 * field's error goes as soon as it is changed. The units, categories and brands come from the
 * product settings, the warehouses from the warehouses page: when one of them has no rows yet,
 * the dialog says so and links to it.
 */

const NS = "web.business.productList";

/** A select never looks read-only (Chromium matches `select:read-only`), like `SelectBox`. */
const selectClass = inputClass
  .split(" ")
  .filter((name) => !name.startsWith("read-only:"))
  .join(" ");

/** Where to add what the dialog needs (opened with its add dialog). */
const NEED_HREF: Record<ProductNeed, string> = {
  units: `${lookupPath("units")}?add=1`,
  categories: `${lookupPath("categories")}?add=1`,
  brands: `${lookupPath("brands")}?add=1`,
  warehouses: `${inventoryRoutes.warehouses}?add=1`,
};

const SELECT_CHOICES: Record<ProductSelectField, keyof ProductChoices> = {
  categoryId: "categories",
  brandId: "brands",
  purchaseUnitId: "units",
  unitId: "units",
  warehouseId: "warehouses",
  accountId: "accounts",
  taxId: "taxes",
};

/** A titled card grouping fields into one of the design's sections (two columns from sm up). */
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-xl border border-border p-4 sm:p-5">
      <h3 className="text-sm font-bold text-foreground">{title}</h3>
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </section>
  );
}

export function ProductForm({
  id,
  initial,
  choices,
  back,
}: {
  /** Edit: the product's id. */
  id?: string;
  initial: ProductValues;
  choices: ProductChoices;
  back: string;
}) {
  const [state, action, pending] = useActionState<ProductFormState, FormData>(
    saveProductAction,
    {},
  );
  const seq = state.seq ?? 0;
  return (
    <FormBody
      key={seq}
      state={state}
      action={action}
      pending={pending}
      id={id}
      start={state.values ?? initial}
      choices={choices}
      back={back}
    />
  );
}

function FormBody({
  state,
  action,
  pending,
  id,
  start,
  choices,
  back,
}: {
  state: ProductFormState;
  action: (form: FormData) => void;
  pending: boolean;
  id?: string;
  start: ProductValues;
  choices: ProductChoices;
  back: string;
}) {
  const t = useTranslations(`${NS}.form`);
  const locale = useLocale();
  // Errors found in the browser when "حفظ" was pressed (the form was not sent).
  const [local, setLocal] = useState<ProductErrors | null>(null);
  // Fields changed since the last check: their errors are hidden.
  const [changed, setChanged] = useState<ReadonlySet<string>>(new Set());
  const [forSale, setForSale] = useState(start.forSale);
  const [type, setType] = useState<ProductTypeValue>(start.productType);
  const [components, setComponents] = useState<ProductComponentInput[]>(
    start.components.length ? start.components : [{ productId: "", count: "1" }],
  );
  const touchComponents = () => setChanged((s) => new Set(s).add("components"));
  const setComponent = (index: number, patch: Partial<ProductComponentInput>) => {
    setComponents((rows) => rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
    touchComponents();
  };
  const addComponent = () => {
    setComponents((rows) => [...rows, { productId: "", count: "1" }]);
    touchComponents();
  };
  const removeComponent = (index: number) => {
    setComponents((rows) => (rows.length <= 1 ? rows : rows.filter((_, i) => i !== index)));
    touchComponents();
  };
  const codes = local ?? state.errors ?? {};
  const texts = local ? {} : (state.fieldTexts ?? {});
  const errorOf = (field: ProductField): string | null => {
    if (changed.has(field)) return null;
    const code = codes[field];
    if (code) return t(`errors.${code}`, { max: PRODUCT_TEXT_MAX });
    return texts[field] ?? null;
  };
  const missing = missingChoices(choices);

  const onChange = (event: React.ChangeEvent<HTMLFormElement>) => {
    const name = (event.target as unknown as HTMLInputElement).name;
    if (name && !changed.has(name)) setChanged(new Set(changed).add(name));
  };

  const onSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    const form = event.currentTarget;
    const problems = checkProduct(productValuesFrom(new FormData(form)));
    const fields = Object.keys(problems) as ProductField[];
    if (!fields.length) return;
    event.preventDefault();
    setLocal(problems);
    setChanged(new Set());
    // The first field with an error, in the form's order.
    const target = [...form.querySelectorAll<HTMLElement>("[data-product-field]")].find((el) =>
      fields.includes(el.dataset.productField as ProductField),
    );
    target?.focus();
  };

  const text = (name: "name" | "code") => {
    const { id: inputId, errorId } = fieldIds("product", name);
    const error = errorOf(name);
    return (
      <Field id={inputId} errorId={errorId} label={t(`fields.${name}`)} error={error}>
        <input
          id={inputId}
          name={name}
          type="text"
          autoComplete="off"
          maxLength={PRODUCT_TEXT_MAX}
          defaultValue={start[name]}
          placeholder={t(`placeholders.${name}`)}
          data-product-field={name}
          dir={name === "code" ? "auto" : undefined}
          {...invalidProps(error, errorId)}
          className={inputClass}
        />
      </Field>
    );
  };

  const number = (name: ProductNumberField) => {
    const { id: inputId, errorId } = fieldIds("product", name);
    const error = errorOf(name);
    return (
      <Field id={inputId} errorId={errorId} label={t(`fields.${name}`)} error={error}>
        <input
          id={inputId}
          name={name}
          type="text"
          inputMode={name === "alertQuantity" ? "numeric" : "decimal"}
          dir="ltr"
          autoComplete="off"
          maxLength={12}
          defaultValue={start[name]}
          placeholder="0"
          data-product-field={name}
          {...invalidProps(error, errorId)}
          className={cn(inputClass, "text-end")}
        />
      </Field>
    );
  };

  const select = (name: ProductSelectField) => {
    const { id: inputId, errorId } = fieldIds("product", name);
    const error = errorOf(name);
    return (
      <Field id={inputId} errorId={errorId} label={t(`fields.${name}`)} error={error}>
        <SelectBox
          id={inputId}
          name={name}
          value={start[name]}
          options={choices[SELECT_CHOICES[name]]}
          placeholder={t("choose")}
          invalid={{ ...invalidProps(error, errorId), "data-product-field": name }}
        />
      </Field>
    );
  };

  const detailsIds = fieldIds("product", "details");
  const detailsError = errorOf("details");
  const taxTypeIds = fieldIds("product", "taxType");
  const taxTypeError = errorOf("taxType");
  const componentsError = changed.has("components")
    ? null
    : codes.components
      ? t("combined.error")
      : (texts.components ?? null);
  // A combined product cannot contain itself.
  const componentOptions = id
    ? choices.products.filter((option) => option.value !== id)
    : choices.products;
  const showFailure = state.error && state.error !== "invalid";

  return (
    <form
      action={action}
      noValidate
      onChange={onChange}
      onSubmit={onSubmit}
      data-product-form={id ? "edit" : "add"}
      className="flex flex-col"
    >
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="back" value={back} />
      {id ? <input type="hidden" name="id" value={id} /> : null}
      {/* The dynamic combined-product rows travel as JSON (the form also works server-side). */}
      <input type="hidden" name="components" value={JSON.stringify(components)} />
      <input type="hidden" name="productType" value={type} />
      <div className="flex flex-col gap-4 px-5 py-5 sm:px-6">
        {showFailure ? (
          <FailureBox title={t(`failure.${state.error}`)} message={state.message} />
        ) : null}
        {missing.length ? (
          <div
            role="note"
            data-product-needs={missing.join(",")}
            className="flex flex-col gap-2 rounded-lg border border-border bg-muted/50 px-3 py-2.5 text-xs text-muted-foreground"
          >
            <p>{t("needs.body")}</p>
            <ul className="flex flex-wrap gap-x-4 gap-y-1">
              {missing.map((need) => (
                <li key={need}>
                  <Link
                    href={NEED_HREF[need]}
                    data-need={need}
                    className="font-bold text-primary underline-offset-2 hover:underline"
                  >
                    {t(`needs.${need}`)}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {/* معلومات المنتج */}
        <Section title={t("sections.info")}>
          {text("name")}
          {text("code")}
          {select("categoryId")}
          <Field
            id="product-productType"
            errorId="product-productType-error"
            label={t("fields.type")}
          >
            <div className="relative">
              <select
                id="product-productType"
                value={type}
                onChange={(event) => setType(event.target.value as ProductTypeValue)}
                className={cn(selectClass, "appearance-none pe-9")}
              >
                {PRODUCT_TYPES.map((value) => (
                  <option key={value} value={value}>
                    {t(`types.${value}`)}
                  </option>
                ))}
              </select>
              <ChevronDownIcon className="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            </div>
          </Field>
          <Field
            id={detailsIds.id}
            errorId={detailsIds.errorId}
            label={t("fields.details")}
            error={detailsError}
            wide
          >
            <textarea
              id={detailsIds.id}
              name="details"
              rows={3}
              defaultValue={start.details}
              placeholder={t("placeholders.details")}
              data-product-field="details"
              {...invalidProps(detailsError, detailsIds.errorId)}
              className={cn(inputClass, "h-[5rem] resize-y py-2.5")}
            />
          </Field>
        </Section>

        {/* مكونات المنتج المركب (only for a combined product) */}
        {type === "combined" ? (
          <section
            data-combined-section
            className="flex flex-col gap-4 rounded-xl border border-border p-4 sm:p-5"
          >
            <h3 className="text-sm font-bold text-foreground">{t("sections.combined")}</h3>
            {componentsError ? (
              <p role="alert" data-combined-error className="text-xs font-medium text-destructive">
                {componentsError}
              </p>
            ) : null}
            <div className="flex flex-col gap-3">
              <div className="hidden grid-cols-[1fr_7rem_2.5rem] gap-3 px-1 text-xs text-muted-foreground sm:grid">
                <span>{t("combined.product")}</span>
                <span>{t("combined.quantity")}</span>
                <span className="sr-only">{t("combined.remove")}</span>
              </div>
              {components.map((component, index) => (
                <div
                  key={index}
                  data-combined-row
                  className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_7rem_2.5rem] sm:items-center"
                >
                  <SelectBox
                    id={`product-component-${index}`}
                    value={component.productId}
                    options={componentOptions}
                    placeholder={t("combined.choose")}
                    onValue={(value) => setComponent(index, { productId: value })}
                    invalid={{ "data-combined-product": index }}
                  />
                  <input
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    autoComplete="off"
                    maxLength={9}
                    aria-label={t("combined.quantity")}
                    value={component.count}
                    onChange={(event) => setComponent(index, { count: event.target.value })}
                    data-combined-count={index}
                    className={cn(inputClass, "text-end")}
                  />
                  <button
                    type="button"
                    onClick={() => removeComponent(index)}
                    disabled={components.length <= 1}
                    aria-label={t("combined.remove")}
                    data-combined-remove={index}
                    className="inline-flex size-10 items-center justify-center rounded-lg border border-border text-destructive hover:bg-destructive/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40"
                  >
                    <TrashIcon className="size-4" />
                  </button>
                </div>
              ))}
            </div>
            <div>
              <button
                type="button"
                onClick={addComponent}
                data-combined-add
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-border bg-muted px-4 text-sm font-medium text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span aria-hidden>+</span>
                {t("combined.add")}
              </button>
            </div>
          </section>
        ) : null}

        {/* المستودع والتصنيف */}
        <Section title={t("sections.warehouse")}>
          {select("warehouseId")}
          {select("brandId")}
          {select("unitId")}
          {select("purchaseUnitId")}
          {number("alertQuantity")}
          <Field
            id="product-currentQuantity"
            errorId="product-currentQuantity-error"
            label={t("fields.currentQuantity")}
          >
            <input
              id="product-currentQuantity"
              type="text"
              inputMode="numeric"
              dir="ltr"
              readOnly
              defaultValue={start.currentQuantity}
              placeholder="0"
              aria-describedby="product-currentQuantity-hint"
              className={cn(inputClass, "cursor-not-allowed bg-muted/60 text-end")}
            />
            <span
              id="product-currentQuantity-hint"
              className="mt-1 block text-xs text-muted-foreground"
            >
              {t("hints.currentQuantity")}
            </span>
          </Field>
          {select("accountId")}
        </Section>

        {/* الأسعار والضريبة */}
        <Section title={t("sections.prices")}>
          {number("purchasePrice")}
          {select("taxId")}
          <label
            htmlFor="product-forSale"
            className="flex cursor-pointer items-center gap-3 rounded-lg border border-border bg-muted/40 px-3 py-3 sm:col-span-2"
          >
            <input
              id="product-forSale"
              name="forSale"
              type="checkbox"
              value="1"
              defaultChecked={start.forSale}
              onChange={(event) => setForSale(event.target.checked)}
              className="size-4 accent-primary"
            />
            <span className="flex flex-col gap-0.5">
              <span className="text-sm font-bold text-foreground">{t("fields.forSale")}</span>
              <span className="text-xs text-muted-foreground">{t("hints.forSale")}</span>
            </span>
          </label>
          {number("sellingPrice")}
          <Field
            id={taxTypeIds.id}
            errorId={taxTypeIds.errorId}
            label={t("fields.taxType")}
            error={taxTypeError}
          >
            <div className="relative">
              <select
                id={taxTypeIds.id}
                name="taxType"
                defaultValue={start.taxType}
                data-product-field="taxType"
                {...invalidProps(taxTypeError, taxTypeIds.errorId)}
                className={cn(selectClass, "appearance-none pe-9")}
              >
                {TAX_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {t(`taxTypes.${type}`)}
                  </option>
                ))}
              </select>
              <ChevronDownIcon className="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            </div>
          </Field>
          <p className="text-xs text-muted-foreground sm:col-span-2" data-selling-hint>
            {forSale ? t("hints.sellingRequired") : t("hints.sellingOptional")}
          </p>
        </Section>
      </div>
      <div className="flex flex-wrap items-center justify-start gap-3 border-t border-border px-5 py-4 sm:px-6">
        <button
          type="submit"
          disabled={pending}
          aria-busy={pending || undefined}
          data-save="product"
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
export function ProductDeleteForm({
  id,
  locale,
  back,
  cancelId,
}: {
  id: string;
  locale: string;
  back: string;
  cancelId: string;
}) {
  const t = useTranslations(NS);
  const [state, action, pending] = useActionState<ProductDeleteState, FormData>(
    deleteProductAction,
    {},
  );
  return (
    <form action={action} className="mt-2 flex w-full flex-col gap-3" data-delete-form="product">
      {state.error ? (
        <FailureBox title={t(`deleteFailure.${state.error}`)} message={state.message} />
      ) : null}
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
