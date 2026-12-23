import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import { CloseIcon } from "@/components/business/icons";
import { tones } from "@/components/business/panel";
import { PromoOverlay } from "@/components/business/pricing/promo-list";
import { BoxIcon } from "@/components/business/warehouses/warehouse-icons";
import { Link } from "@/i18n/navigation";
import { FailureBox } from "@/components/business/purchases/form-fields";
import { productsHref, type ProductFilters, type ProductRow } from "@/lib/business/products";

/**
 * "تفاصيل المنتج" (`?view=<id>`): a read-only modal, distinct from the edit dialog. Built from the
 * product row (A19 design-2). Fields the backend does not send on this DTO — the general discount,
 * "منتج خارجي", "مشابه لمنتج" and the other-unit prices table — show "–" or are omitted.
 */

const NS = "web.business.productList";

const amount = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const integer = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

export function ProductDetailsDialog({
  row,
  filters,
  currency,
}: {
  /** The product (null when it is not the owner's or is gone). */
  row: ProductRow | null;
  filters: ProductFilters;
  currency: string;
}) {
  const t = useTranslations(`${NS}.details`);
  const tc = useTranslations(NS);
  const closeHref = productsHref(filters);
  const money = (value: number | null) =>
    value === null ? "–" : `${amount.format(value)} ${currency}`;
  const dash = (value: string | null) => value || "–";

  return (
    <PromoOverlay closeHref={closeHref} focusId="product-details-close" dialog="product-details">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="product-details-title"
        data-dialog-panel="product-details"
        className="relative flex max-h-[calc(100dvh-2rem)] w-full max-w-[52rem] flex-col overflow-y-auto rounded-2xl bg-card text-card-foreground shadow-xl"
      >
        <header className="flex items-center justify-between gap-3 border-b border-border px-5 py-4 sm:px-6">
          <h2 id="product-details-title" className="text-lg font-bold text-foreground">
            {t("title")}
          </h2>
          <Link
            id="product-details-close"
            href={closeHref}
            scroll={false}
            aria-label={tc("close")}
            className="flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <CloseIcon className="size-4" />
          </Link>
        </header>

        {!row ? (
          <div className="p-6">
            <FailureBox title={t("notFound")} />
          </div>
        ) : (
          <div className="flex flex-col gap-5 px-5 py-5 sm:px-6">
            {/* The product name, code and status. */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <BoxIcon className="size-6" />
                </span>
                <span className="flex flex-col gap-0.5">
                  <span className="text-base font-bold text-foreground">{row.name || "–"}</span>
                  <span className="text-xs text-muted-foreground" dir="ltr">
                    {row.code || "–"}
                  </span>
                </span>
              </div>
              <div className="flex items-center gap-2">
                {row.productType === "combined" ? (
                  <span
                    data-combined-badge
                    className="inline-flex items-center rounded-md bg-primary/10 px-2.5 py-1 text-xs font-bold text-primary"
                  >
                    {t("combinedBadge")}
                  </span>
                ) : null}
                <StatusBadge forSale={row.forSale} />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Card title={t("info")}>
                <Row label={t("warehouse")} value={dash(row.warehouse)} />
                <Row label={t("category")} value={dash(row.category)} />
                <Row label={t("brand")} value={dash(row.brand)} />
                <Row label={t("unit")} value={dash(row.unit)} />
                <Row label={t("purchaseUnit")} value={dash(row.purchaseUnit)} />
                <Row label={t("account")} value={dash(row.account)} />
                <Row label={t("external")} value={t("no")} />
                <Row label={t("similar")} value="–" />
              </Card>
              <Card title={t("prices")}>
                <Row label={t("purchasePrice")} value={money(row.purchasePrice)} ltr />
                <Row label={t("sellingPrice")} value={money(row.sellingPrice)} ltr />
                <Row label={t("tax")} value={dash(row.taxLabel)} />
                <Row
                  label={t("taxIncluded")}
                  value={t(row.taxType === "included" ? "yes" : "no")}
                />
                <Row label={t("discount")} value="–" />
                <Row
                  label={t("quantity")}
                  value={row.quantity === null ? "–" : integer.format(row.quantity)}
                  ltr
                />
                <Row
                  label={t("alertQuantity")}
                  value={row.alertQuantity === null ? "–" : integer.format(row.alertQuantity)}
                  ltr
                />
              </Card>
            </div>

            <Card title={t("detailsText")}>
              <p className="text-sm text-foreground">{row.details || "–"}</p>
            </Card>

            {row.productType === "combined" && row.components.length ? (
              <section
                data-combined-components
                className="flex flex-col gap-3 rounded-xl border border-border p-4"
              >
                <h3 className="text-sm font-bold text-foreground">{t("components")}</h3>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs text-muted-foreground">
                      <th className="py-2 text-start font-medium">{t("componentProduct")}</th>
                      <th className="py-2 text-end font-medium">{t("componentQuantity")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {row.components.map((component, index) => (
                      <tr key={`${component.subProductId}-${index}`} data-combined-component>
                        <td className="py-2.5 font-medium text-foreground">
                          {component.subProductName || "–"}
                        </td>
                        <td className="py-2.5 text-end font-bold text-foreground" dir="ltr">
                          {integer.format(component.count)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            ) : null}
          </div>
        )}

        <div className="flex items-center justify-start gap-3 border-t border-border px-5 py-4 sm:px-6">
          <Link
            href={closeHref}
            scroll={false}
            className="inline-flex h-11 items-center justify-center rounded-lg border border-border bg-muted px-6 text-sm font-medium text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {t("close")}
          </Link>
        </div>
      </div>
    </PromoOverlay>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-border p-4">
      <h3 className="text-sm font-bold text-foreground">{title}</h3>
      <dl className="flex flex-col divide-y divide-border">{children}</dl>
    </section>
  );
}

function Row({ label, value, ltr }: { label: string; value: string; ltr?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm font-bold text-foreground" dir={ltr ? "ltr" : undefined}>
        {value}
      </dd>
    </div>
  );
}

function StatusBadge({ forSale }: { forSale: boolean }) {
  const t = useTranslations(NS);
  return (
    <span
      data-status={forSale ? "for-sale" : "not-for-sale"}
      className={cn(
        "inline-flex items-center rounded-md px-2.5 py-1 text-xs font-bold",
        forSale ? tones.success : "bg-muted text-muted-foreground",
      )}
    >
      {t(forSale ? "status.forSale" : "status.notForSale")}
    </span>
  );
}
