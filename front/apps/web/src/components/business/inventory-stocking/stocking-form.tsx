"use client";

import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { useActionState, useMemo, useRef, useState } from "react";
import { UploadIcon } from "@/components/business/products/product-icons";
import { outlineLink } from "@/components/business/properties/parts";
import { Link } from "@/i18n/navigation";
import { saveStockingAction, type StockingFormState } from "@/lib/business/stocking-actions";
import { money2, type StockingProduct } from "@/lib/business/stocking";
import type { StockingLookups } from "@/lib/business/stocking-data";
import {
  Field,
  FailureBox,
  SelectBox,
  fieldIds,
  inputClass,
  invalidProps,
} from "@/components/business/purchases/form-fields";
import { BoxIcon } from "./stocking-icons";

/**
 * The create form (design A28 01): the count's data (warehouse, date, the two accounts, the
 * description and the image) and the products table (system quantity, the actual quantity the
 * owner enters, the live difference and the price). Posted as multipart to the server action,
 * either "حفظ" (approved at once) or "حفظ كمسودة". The backend prices and books it.
 */

const NS = "web.business.stocking.form";
const PREFIX = "stk";

type Errors = Partial<
  Record<"warehouse" | "revenueAccount" | "costAccount" | "image" | "products", boolean>
>;

/** A valid actual quantity: a non-negative number. */
const validQty = (value: string) => {
  const text = value.trim();
  return text !== "" && /^\d+(\.\d+)?$/.test(text);
};

export function StockingForm({
  lookups,
  back,
  cancelHref,
}: {
  lookups: StockingLookups;
  back: string;
  cancelHref: string;
}) {
  const t = useTranslations(NS);
  const locale = useLocale();
  const [state, action, pending] = useActionState<StockingFormState, FormData>(
    saveStockingAction,
    {},
  );

  const [warehouseId, setWarehouseId] = useState("");
  const [date, setDate] = useState("");
  const [revenueAccount, setRevenueAccount] = useState("");
  const [costAccount, setCostAccount] = useState("");
  const [actuals, setActuals] = useState<Record<string, string>>({});
  const [fileName, setFileName] = useState<string | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const fileRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const products = useMemo(
    () => lookups.products.filter((p) => p.warehouseId === warehouseId),
    [lookups.products, warehouseId],
  );
  // The lines the owner has actually counted, in table order.
  const counted = products.filter((p) => validQty(actuals[p.id] ?? ""));

  const clear = (key: keyof Errors) => {
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: false }));
  };

  const onSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    const found: Errors = {
      warehouse: !warehouseId,
      revenueAccount: !revenueAccount,
      costAccount: !costAccount,
      image: !fileRef.current?.files?.length,
      products: counted.length === 0,
    };
    if (Object.values(found).some(Boolean)) {
      event.preventDefault();
      setErrors(found);
    }
  };

  const ids = (name: string) => fieldIds(PREFIX, name);
  const err = (key: keyof Errors, name: string) => {
    if (!errors[key]) return null;
    return { message: t(`errors.${name}`), errorId: ids(key).errorId };
  };

  const diffOf = (product: StockingProduct) => {
    const value = actuals[product.id] ?? "";
    if (!validQty(value)) return null;
    return Number(value) - product.systemQty;
  };

  const failure =
    state.error && state.error !== "invalid" ? (
      <FailureBox title={t(`failure.${state.error}`)} message={state.message} />
    ) : state.error === "invalid" || Object.values(errors).some(Boolean) ? (
      <FailureBox title={t("failure.invalid")} />
    ) : null;

  const accountField = (
    name: "revenueAccount" | "costAccount",
    apiName: string,
    value: string,
    set: (v: string) => void,
  ) => {
    const { id, errorId } = ids(name);
    const error = err(name, name);
    return (
      <Field id={id} errorId={errorId} label={t(`fields.${name}`)} error={error?.message}>
        <SelectBox
          id={id}
          name={apiName}
          value={value}
          options={lookups.accounts.map((a) => ({ value: a.id, label: a.label }))}
          placeholder={t("placeholders.account")}
          invalid={invalidProps(error?.message, errorId)}
          onValue={(v) => {
            set(v);
            clear(name);
          }}
        />
      </Field>
    );
  };

  return (
    <form
      ref={formRef}
      action={action}
      onSubmit={onSubmit}
      noValidate
      data-stocking-form="new"
      className="flex flex-col gap-6"
    >
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="back" value={back} />
      {counted.map((product, index) => (
        <div key={product.id} className="hidden">
          <input type="hidden" name={`products[${index}][product_id]`} value={product.id} />
          <input
            type="hidden"
            name={`products[${index}][current_quantity]`}
            value={product.systemQty}
          />
          <input
            type="hidden"
            name={`products[${index}][actual_quantity]`}
            value={(actuals[product.id] ?? "").trim()}
          />
        </div>
      ))}

      {failure}

      {/* ---- Count data ---- */}
      <section
        aria-labelledby="stocking-data-title"
        className="flex flex-col gap-5 rounded-xl border border-border bg-card p-4 text-card-foreground shadow-sm sm:p-5"
      >
        <div>
          <h2 id="stocking-data-title" className="text-base font-bold text-foreground">
            {t("dataTitle")}
          </h2>
          <p className="text-xs text-muted-foreground">{t("dataSubtitle")}</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            id={ids("warehouse").id}
            errorId={ids("warehouse").errorId}
            label={t("fields.warehouse")}
            error={err("warehouse", "warehouse")?.message}
          >
            <SelectBox
              id={ids("warehouse").id}
              name="ware_house_id"
              value={warehouseId}
              options={lookups.warehouses.map((w) => ({ value: w.id, label: w.label }))}
              placeholder={t("placeholders.warehouse")}
              invalid={invalidProps(
                err("warehouse", "warehouse")?.message,
                ids("warehouse").errorId,
              )}
              onValue={(v) => {
                setWarehouseId(v);
                setActuals({});
                clear("warehouse");
              }}
            />
          </Field>
          <Field id={ids("date").id} errorId={ids("date").errorId} label={t("fields.date")}>
            <input
              id={ids("date").id}
              name="date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className={inputClass}
            />
          </Field>
          {accountField(
            "revenueAccount",
            "revenue_excess_quantities",
            revenueAccount,
            setRevenueAccount,
          )}
          {accountField("costAccount", "cost_missing_quantities", costAccount, setCostAccount)}
          <Field
            id={ids("description").id}
            errorId={ids("description").errorId}
            label={t("fields.description")}
            wide
          >
            <textarea
              id={ids("description").id}
              name="description"
              rows={3}
              maxLength={255}
              placeholder={t("placeholders.description")}
              className={cn(inputClass, "h-auto resize-y py-2.5")}
            />
          </Field>
          <ImageDrop
            fileRef={fileRef}
            fileName={fileName}
            error={err("image", "image")?.message}
            errorId={ids("image").errorId}
            labels={{
              label: t("fields.image"),
              title: t("upload.title"),
              hint: t("upload.hint"),
              change: t("upload.change"),
            }}
            onPick={(name) => {
              setFileName(name);
              clear("image");
            }}
          />
        </div>
      </section>

      {/* ---- Products ---- */}
      <section
        aria-labelledby="stocking-products-title"
        className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 text-card-foreground shadow-sm sm:p-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="stocking-products-title" className="text-base font-bold text-foreground">
              {t("productsTitle")}
            </h2>
            <p className="text-xs text-muted-foreground">{t("productsSubtitle")}</p>
          </div>
          {warehouseId && products.length > 0 ? (
            <span
              className="rounded-md bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground"
              data-products-count
            >
              {t("productsBadge", { count: products.length })}
            </span>
          ) : null}
        </div>
        {errors.products ? (
          <p className="text-xs font-medium text-destructive" data-field-error="true">
            {t("errors.products")}
          </p>
        ) : null}
        {!warehouseId ? (
          <p
            className="rounded-lg border border-dashed border-border bg-muted/40 px-4 py-8 text-center text-sm text-muted-foreground"
            data-no-warehouse
          >
            {t("noWarehouse")}
          </p>
        ) : products.length === 0 ? (
          <p
            className="rounded-lg border border-dashed border-border bg-muted/40 px-4 py-8 text-center text-sm text-muted-foreground"
            data-no-products
          >
            {t("noProducts")}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[40rem] border-collapse">
              <thead className="bg-muted/40">
                <tr>
                  <th className="px-4 py-3 text-start text-xs font-medium text-muted-foreground">
                    {t("table.product")}
                  </th>
                  <th className="px-4 py-3 text-start text-xs font-medium text-muted-foreground">
                    {t("table.systemQty")}
                  </th>
                  <th className="px-4 py-3 text-start text-xs font-medium text-muted-foreground">
                    {t("table.actualQty")}
                  </th>
                  <th className="px-4 py-3 text-start text-xs font-medium text-muted-foreground">
                    {t("table.difference")}
                  </th>
                  <th className="px-4 py-3 text-end text-xs font-medium text-muted-foreground">
                    {t("table.price")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {products.map((product) => {
                  const diff = diffOf(product);
                  return (
                    <tr
                      key={product.id}
                      data-product={product.id}
                      className="border-t border-border"
                    >
                      <td className="px-4 py-3 text-sm font-medium text-foreground">
                        <span className="flex items-center gap-2">
                          <BoxIcon className="size-4 text-muted-foreground" />
                          {product.name}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-sm text-foreground" data-system>
                        {product.systemQty}
                      </td>
                      <td className="px-4 py-3">
                        <input
                          type="text"
                          inputMode="numeric"
                          dir="ltr"
                          aria-label={`${t("table.actualQty")} - ${product.name}`}
                          value={actuals[product.id] ?? ""}
                          onChange={(e) => {
                            const value = e.target.value;
                            setActuals((prev) => ({ ...prev, [product.id]: value }));
                            clear("products");
                          }}
                          data-actual={product.id}
                          className={cn(inputClass, "h-10 w-28 text-center")}
                        />
                      </td>
                      <td className="px-4 py-3" data-diff={product.id}>
                        {diff === null ? (
                          <span className="inline-flex min-w-10 justify-center rounded-md bg-muted px-2 py-1 text-xs font-bold text-muted-foreground">
                            —
                          </span>
                        ) : (
                          <span
                            className={cn(
                              "inline-flex min-w-10 justify-center rounded-md px-2 py-1 text-xs font-bold",
                              diff < 0
                                ? "bg-destructive/10 text-destructive"
                                : diff > 0
                                  ? "bg-success/10 text-success"
                                  : "bg-muted text-muted-foreground",
                            )}
                          >
                            {diff > 0 ? `+${diff}` : diff}
                          </span>
                        )}
                      </td>
                      <td
                        className="px-4 py-3 text-end text-sm font-bold text-foreground"
                        dir="ltr"
                      >
                        {money2(product.price)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          name="is_draft"
          value="0"
          disabled={pending}
          aria-busy={pending || undefined}
          data-save="stocking"
          className="inline-flex h-11 min-w-28 items-center justify-center rounded-lg bg-primary px-8 text-sm font-bold text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
        >
          {pending ? t("saving") : t("save")}
        </button>
        <button
          type="submit"
          name="is_draft"
          value="1"
          disabled={pending}
          aria-busy={pending || undefined}
          data-save-draft="stocking"
          className="inline-flex h-11 min-w-28 items-center justify-center rounded-lg bg-muted px-6 text-sm font-bold text-foreground hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
        >
          {t("saveDraft")}
        </button>
        <Link href={cancelHref} className={cn(outlineLink, "h-11 px-5")}>
          {t("cancel")}
        </Link>
      </div>
    </form>
  );
}

function ImageDrop({
  fileRef,
  fileName,
  error,
  errorId,
  labels,
  onPick,
}: {
  fileRef: React.RefObject<HTMLInputElement | null>;
  fileName: string | null;
  error?: string | null;
  errorId: string;
  labels: { label: string; title: string; hint: string; change: string };
  onPick: (name: string | null) => void;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <span className="text-sm font-bold text-foreground">{labels.label}</span>
      <button
        type="button"
        onClick={() => fileRef.current?.click()}
        data-image-open="stocking"
        aria-describedby={error ? errorId : undefined}
        className={cn(
          "flex min-h-[7.5rem] flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-5 text-center transition-colors hover:bg-accent",
          error ? "border-destructive" : "border-primary/40 bg-primary/5",
        )}
      >
        <UploadIcon className="size-6 text-primary" />
        <span className="text-sm font-bold text-primary">
          {fileName ? labels.change : labels.title}
        </span>
        <span className="text-xs text-muted-foreground">{fileName ?? labels.hint}</span>
      </button>
      <input
        ref={fileRef}
        type="file"
        name="file"
        accept="image/*"
        className="sr-only"
        data-image-file="stocking"
        onChange={(e) => onPick(e.target.files?.[0]?.name ?? null)}
      />
      {error ? (
        <p id={errorId} className="text-xs font-medium text-destructive" data-field-error="true">
          {error}
        </p>
      ) : null}
    </div>
  );
}
