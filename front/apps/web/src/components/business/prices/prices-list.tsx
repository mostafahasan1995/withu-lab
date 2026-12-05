import Form from "next/form";
import { useLocale, useTranslations } from "next-intl";
import { SearchIcon } from "@/components/business/icons";
import { Panel } from "@/components/business/panel";
import { PageNav } from "@/components/business/bookings/bookings-table";
import { SubmitOnChange } from "@/components/business/bookings/submit-on-change";
import { primaryLink } from "@/components/business/properties/parts";
import { Link } from "@/i18n/navigation";
import {
  hasPriceFilters,
  noPriceFilters,
  PRICE_SORTS,
  pricesHref,
  pricesPath,
  type PriceFilters,
  type PriceListResult,
} from "@/lib/business/prices";
import { addWizardHref } from "@/lib/business/properties";
import { SEARCH_MAX } from "@/lib/business/query";
import { PropertyPriceCard } from "./property-price-card";

const control =
  "h-11 rounded-lg border border-border bg-card text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/**
 * Search by property name and the order (design 00). A plain GET form: the list is rendered on
 * the server from the URL.
 */
export function PricesToolbar({ filters }: { filters: PriceFilters }) {
  const t = useTranslations("web.business.prices.toolbar");
  const locale = useLocale();
  return (
    <Form
      role="search"
      action={`/${locale}${pricesPath}`}
      className="flex flex-wrap items-center gap-3"
      aria-label={t("label")}
    >
      <label className="relative min-w-0 flex-1 sm:max-w-sm">
        <span className="sr-only">{t("search")}</span>
        <SearchIcon className="pointer-events-none absolute inset-y-0 start-3 my-auto size-4 text-muted-foreground" />
        <input
          type="search"
          name="q"
          defaultValue={filters.search ?? ""}
          maxLength={SEARCH_MAX}
          placeholder={t("search")}
          className={`${control} w-full ps-9 pe-3 placeholder:text-muted-foreground`}
        />
      </label>
      <label className="relative">
        <span className="sr-only">{t("sort")}</span>
        <select
          name="sort"
          defaultValue={filters.sort}
          className={`${control} appearance-none ps-3 pe-9`}
          data-price-sort="true"
        >
          {PRICE_SORTS.map((sort) => (
            <option key={sort} value={sort}>
              {t(`sorts.${sort}`)}
            </option>
          ))}
        </select>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 end-3 my-auto h-fit text-xs text-muted-foreground"
        >
          ▾
        </span>
        <SubmitOnChange selector="select[data-price-sort]" />
      </label>
      <button type="submit" className="sr-only">
        {t("apply")}
      </button>
    </Form>
  );
}

/** One card per property; each expands to its units' prices (designs 00, 01). */
export function PricesResults({
  list,
  filters,
}: {
  list: Extract<PriceListResult, { state: "ok" }>;
  filters: PriceFilters;
}) {
  const t = useTranslations("web.business.prices");
  return (
    <section aria-labelledby="prices-results" className="flex flex-col gap-3">
      <h2 id="prices-results" className="sr-only">
        {t("results", { total: list.total })}
      </h2>
      <ul className="flex flex-col gap-3">
        {list.rows.map((property) => (
          <PropertyPriceCard key={property.id} property={property} />
        ))}
      </ul>
      <PageNav
        page={list.page}
        lastPage={list.lastPage}
        href={(page) => pricesHref({ ...filters, page })}
        label={t("pages")}
      />
    </section>
  );
}

export function PricesEmpty({ filters }: { filters: PriceFilters }) {
  const t = useTranslations("web.business.prices");
  const searched = hasPriceFilters(filters);
  return (
    <Panel data-prices-empty="true" className="flex flex-col items-center gap-3 py-12 text-center">
      <p className="text-base font-bold text-foreground">
        {searched ? t("empty.searchTitle") : t("empty.title")}
      </p>
      <p className="max-w-md text-sm text-muted-foreground">
        {searched ? t("empty.searchText") : t("empty.text")}
      </p>
      {searched ? (
        <Link href={pricesHref(noPriceFilters)} className={primaryLink}>
          {t("empty.clear")}
        </Link>
      ) : (
        <Link href={addWizardHref()} className={primaryLink}>
          {t("empty.add")}
        </Link>
      )}
    </Panel>
  );
}

export function PricesError({ filters }: { filters: PriceFilters }) {
  const t = useTranslations("web.business.prices");
  return (
    <Panel role="alert" data-prices-error="true" className="flex flex-col items-start gap-3">
      <p className="text-sm text-foreground">{t("error")}</p>
      <Link
        href={pricesHref(filters)}
        className="inline-flex h-10 items-center rounded-lg border border-border bg-card px-4 text-sm font-medium text-foreground hover:bg-accent"
      >
        {t("retry")}
      </Link>
    </Panel>
  );
}
