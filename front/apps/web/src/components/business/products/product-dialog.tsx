import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { TrashIcon } from "@/components/business/contracts/contract-icons";
import { CloseIcon } from "@/components/business/icons";
import { tones } from "@/components/business/panel";
import { PromoDialogHeader } from "@/components/business/pricing/promo-form";
import { PromoOverlay } from "@/components/business/pricing/promo-list";
import { FailureBox } from "@/components/business/purchases/form-fields";
import { Link } from "@/i18n/navigation";
import {
  productValuesOf,
  productsHref,
  type ProductChoices,
  type ProductFilters,
  type ProductRow,
} from "@/lib/business/products";
import { ProductDeleteForm, ProductForm } from "./product-form";

const NS = "web.business.productList";

/** "إضافة منتج" (`?add=1`) or "تعديل منتج" (`?edit=<id>`) over the list. */
export function ProductDialog({
  filters,
  editing,
  row,
  choices,
}: {
  filters: ProductFilters;
  editing: boolean;
  /** Edit: the product (null when it is not the owner's or is gone). */
  row: ProductRow | null;
  /** The selects' options; null when they could not be loaded. */
  choices: ProductChoices | null;
}) {
  const t = useTranslations(`${NS}.form`);
  const closeHref = productsHref(filters);
  return (
    <PromoOverlay closeHref={closeHref} focusId="product-name" dialog="product-form">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="product-dialog-title"
        className="relative flex max-h-[calc(100dvh-2rem)] w-full max-w-[50rem] flex-col overflow-y-auto rounded-2xl bg-card text-card-foreground shadow-xl"
      >
        <PromoDialogHeader
          titleId="product-dialog-title"
          title={editing ? t("editTitle") : t("addTitle")}
          subtitle={editing ? t("editBody") : t("addBody")}
          editing={editing}
          closeHref={closeHref}
        />
        {editing && !row ? (
          <div className="p-6">
            <FailureBox title={t("failure.not_found")} />
          </div>
        ) : !choices ? (
          <div className="p-6" data-state="choices">
            <FailureBox title={t("failure.choices")} />
          </div>
        ) : (
          <ProductForm
            id={row?.id}
            productType={row?.productType}
            initial={productValuesOf(row)}
            choices={choices}
            back={closeHref}
          />
        )}
      </div>
    </PromoOverlay>
  );
}

/** "هل أنت متأكد من حذف المنتج؟" over the list, when the URL has `?delete=<id>`. */
export function ProductDeleteDialog({ id, filters }: { id: string; filters: ProductFilters }) {
  const t = useTranslations(`${NS}.deleteDialog`);
  const tc = useTranslations(NS);
  const locale = useLocale();
  const closeHref = productsHref(filters);
  const cancelId = "product-delete-cancel";
  return (
    <PromoOverlay closeHref={closeHref} focusId={cancelId} dialog="delete">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="product-delete-title"
        aria-describedby="product-delete-body"
        className="relative flex w-full max-w-sm flex-col items-center gap-3 rounded-xl bg-card p-6 text-center text-card-foreground shadow-xl"
      >
        <Link
          href={closeHref}
          scroll={false}
          aria-label={tc("close")}
          className="absolute end-4 top-4 flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <CloseIcon className="size-4" />
        </Link>
        <span
          className={cn(
            "flex size-12 items-center justify-center rounded-lg border border-destructive/20",
            tones.danger,
          )}
        >
          <TrashIcon className="size-6" />
        </span>
        <h2 id="product-delete-title" className="text-lg font-bold text-foreground">
          {t("title")}
        </h2>
        <p id="product-delete-body" className="text-sm text-muted-foreground">
          {t("body")}
        </p>
        <ProductDeleteForm id={id} locale={locale} back={closeHref} cancelId={cancelId} />
      </div>
    </PromoOverlay>
  );
}
