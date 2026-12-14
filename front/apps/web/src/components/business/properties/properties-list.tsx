import type { Locale } from "@withu/i18n";
import { cn } from "@withu/ui";
import Form from "next/form";
import { useLocale, useTranslations } from "next-intl";
import { PageNav } from "@/components/business/bookings/bookings-table";
import {
  ArrowEndIcon,
  BuildingIcon,
  MapPinIcon,
  PencilIcon,
  PlusIcon,
  SearchIcon,
} from "@/components/business/icons";
import { IconTile, Panel, tones } from "@/components/business/panel";
import { Link } from "@/i18n/navigation";
import {
  editPropertyHref,
  hasPropertyFilters,
  addWizardHref,
  noPropertyFilters,
  propertiesHref,
  propertyHref,
  UNIT_STATUSES,
  type PropertiesList,
  type PropertyFilters,
  type PropertyRow,
  type SavedKind,
  type UnitStatus,
} from "@/lib/business/properties";
import { businessRoutes } from "@/lib/business/routes";
import { joined, outlineLink, PriceText, primaryLink, UnitStatePill, UnitThumb } from "./parts";

const field =
  "h-11 w-full rounded-lg border border-border bg-card ps-10 pe-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/**
 * Unit status tabs (links) and a GET search form. Filters live in the URL, so the list renders
 * on the server and every state can be shared or reloaded.
 */
export function PropertiesFilters({ filters }: { filters: PropertyFilters }) {
  const t = useTranslations("web.business.properties");
  const locale = useLocale() as Locale;
  const tabs: (UnitStatus | null)[] = [null, ...UNIT_STATUSES];

  return (
    <section aria-label={t("filters.label")} className="flex flex-col gap-4">
      <nav aria-label={t("filters.status")} className="-mx-1 overflow-x-auto px-1">
        {/* tab-bar: the new status pill grows in (packages/theme/interaction.css). */}
        <ul className="tab-bar tab-bar-pill flex w-max gap-2">
          {tabs.map((status) => {
            const active = filters.status === status;
            return (
              <li key={status ?? "all"}>
                <Link
                  href={propertiesHref({ ...filters, status, page: 1 })}
                  aria-current={active ? "page" : undefined}
                  data-status-tab={status ?? "all"}
                  className={cn(
                    "inline-flex h-9 items-center rounded-lg border px-3 text-sm font-medium whitespace-nowrap",
                    active
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-card text-foreground hover:bg-accent",
                  )}
                >
                  {status ? t(`status.${status}`) : t("filters.all")}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <Form
        action={`/${locale}${businessRoutes.properties}`}
        role="search"
        className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-sm sm:flex-row sm:items-end"
      >
        {filters.status ? <input type="hidden" name="status" value={filters.status} /> : null}
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <label htmlFor="properties-search" className="text-xs font-medium text-muted-foreground">
            {t("filters.search")}
          </label>
          <div className="relative">
            <SearchIcon
              aria-hidden="true"
              className="pointer-events-none absolute start-3 top-1/2 size-5 -translate-y-1/2 text-muted-foreground"
            />
            <input
              id="properties-search"
              type="search"
              name="search"
              maxLength={100}
              defaultValue={filters.search ?? ""}
              placeholder={t("filters.searchPlaceholder")}
              className={field}
            />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="submit"
            className="inline-flex h-11 flex-1 items-center justify-center rounded-lg bg-primary px-5 text-sm font-bold text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:flex-none"
          >
            {t("filters.apply")}
          </button>
          {hasPropertyFilters(filters) ? (
            <Link
              href={propertiesHref(noPropertyFilters)}
              className="inline-flex h-11 items-center justify-center rounded-lg border border-border px-4 text-sm font-medium whitespace-nowrap text-foreground hover:bg-accent"
            >
              {t("filters.clear")}
            </Link>
          ) : null}
        </div>
      </Form>
    </section>
  );
}

/** "Saved" note after a form sent the owner back to the list (`?saved=`). */
export function SavedNotice({ kind }: { kind: SavedKind }) {
  const t = useTranslations("web.business.properties.saved");
  return (
    <p
      role="status"
      data-saved={kind}
      className={cn("rounded-xl px-4 py-3 text-sm font-medium", tones.success)}
    >
      {t(kind)}
    </p>
  );
}

/** One property with its units: a table from md up, a list on phones. */
export function PropertyCard({
  property: p,
  filters,
}: {
  property: PropertyRow;
  filters: PropertyFilters;
}) {
  const t = useTranslations("web.business.properties");
  const head = "whitespace-nowrap px-3 py-3 text-start text-xs font-medium text-muted-foreground";
  const cell = "whitespace-nowrap px-3 py-3 text-xs text-muted-foreground";
  const place = joined([p.city, p.neighborhood]);

  return (
    <Panel
      data-property={p.id}
      aria-labelledby={`property-${p.id}`}
      className="flex flex-col gap-0 px-0 py-0 lg:px-0 lg:py-0"
    >
      <div className="flex flex-col gap-4 px-5 py-4 sm:flex-row sm:items-start sm:justify-between lg:px-6">
        <div className="flex min-w-0 items-start gap-3">
          {p.cover ? (
            <UnitThumb src={p.cover} width={40} className="size-10" />
          ) : (
            <IconTile icon={BuildingIcon} tone="primary" />
          )}
          <div className="flex min-w-0 flex-col gap-1">
            <h2 id={`property-${p.id}`} className="text-base font-bold text-foreground">
              <Link href={propertyHref(p.id)} className="hover:text-primary">
                {p.name}
              </Link>
            </h2>
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              {place ? (
                <span className="inline-flex items-center gap-1">
                  <MapPinIcon className="size-4 shrink-0" />
                  {place}
                </span>
              ) : null}
              {p.code ? <span dir="ltr">#{p.code}</span> : null}
              <span>{t("unitCount", { count: p.units.length })}</span>
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={addWizardHref(p.id)} className={cn(outlineLink, "h-9 px-3")}>
            <PlusIcon className="size-4" />
            {t("addUnit")}
          </Link>
          <Link href={editPropertyHref(p.id)} className={cn(outlineLink, "h-9 px-3")}>
            <PencilIcon className="size-4" />
            {t("edit")}
          </Link>
          <Link
            href={propertyHref(p.id)}
            aria-label={t("viewProperty", { name: p.name })}
            className={cn(outlineLink, "h-9 px-3")}
          >
            {t("details")}
            <ArrowEndIcon className="size-4 rtl:rotate-180" />
          </Link>
        </div>
      </div>

      {p.units.length === 0 ? (
        <p className="border-t border-border px-5 py-4 text-sm text-muted-foreground lg:px-6">
          {filters.status ? t("noMatchingUnits") : t("noUnits")}
        </p>
      ) : (
        <>
          <ul className="flex flex-col border-t border-border md:hidden">
            {p.units.map((u) => (
              <li key={u.id} data-unit={u.id} className="border-b border-border last:border-b-0">
                <Link
                  href={propertyHref(p.id, { unit: u.id })}
                  aria-label={t("viewUnit", { name: u.title })}
                  className="flex items-center gap-3 px-5 py-4"
                >
                  <UnitThumb src={u.cover} width={48} className="size-12" />
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="truncate text-sm font-bold text-foreground">{u.title}</span>
                    <span className="truncate text-xs text-muted-foreground">
                      {joined([
                        u.unitNumber ? t("unitNumber", { number: u.unitNumber }) : null,
                        u.category,
                        u.guests !== null ? t("guests", { count: u.guests }) : null,
                      ])}
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    <span className="text-sm font-bold text-foreground">
                      <PriceText price={u.price} rent={u.rent} />
                    </span>
                    <UnitStatePill state={u.state} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>

          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[42.5rem] border-collapse">
              <thead className="border-y border-border">
                <tr>
                  <th scope="col" className={cn(head, "ps-5 lg:ps-6")}>
                    {t("columns.unit")}
                  </th>
                  <th scope="col" className={head}>
                    {t("columns.category")}
                  </th>
                  <th scope="col" className={head}>
                    {t("columns.guests")}
                  </th>
                  <th scope="col" className={head}>
                    {t("columns.price")}
                  </th>
                  <th scope="col" className={head}>
                    {t("columns.status")}
                  </th>
                  <th scope="col" className={cn(head, "pe-5 lg:pe-6")}>
                    <span className="sr-only">{t("columns.details")}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {p.units.map((u) => (
                  <tr
                    key={u.id}
                    data-unit={u.id}
                    className="relative border-b border-border transition-colors last:border-b-0 hover:bg-muted"
                  >
                    <td className={cn(cell, "ps-5 lg:ps-6")}>
                      <span className="flex items-center gap-3">
                        <UnitThumb src={u.cover} width={40} className="size-10" />
                        <span className="flex flex-col">
                          {/* The link covers the whole row (after:inset-0), so a click anywhere opens it. */}
                          <Link
                            href={propertyHref(p.id, { unit: u.id })}
                            className="text-sm font-bold text-foreground after:absolute after:inset-0 focus-visible:outline-none"
                          >
                            {u.title}
                          </Link>
                          {u.unitNumber || u.code ? (
                            <span className="flex flex-wrap gap-x-2 text-[0.6875rem]">
                              {u.unitNumber ? (
                                <span data-unit-number={u.unitNumber}>
                                  {t("unitNumber", { number: u.unitNumber })}
                                </span>
                              ) : null}
                              {u.code ? <span dir="ltr">#{u.code}</span> : null}
                            </span>
                          ) : null}
                        </span>
                      </span>
                    </td>
                    <td className={cell}>
                      <span className="flex flex-col">
                        <span className="text-foreground">{u.category ?? "-"}</span>
                        {u.unitType ? <span className="text-[0.6875rem]">{u.unitType}</span> : null}
                      </span>
                    </td>
                    <td className={cell}>
                      {u.guests !== null ? t("guests", { count: u.guests }) : "-"}
                    </td>
                    <td className={cn(cell, "font-bold text-foreground")}>
                      <PriceText price={u.price} rent={u.rent} />
                    </td>
                    <td className={cell}>
                      <UnitStatePill state={u.state} />
                    </td>
                    <td className={cn(cell, "pe-5 text-end lg:pe-6")}>
                      <Link
                        href={propertyHref(p.id, { unit: u.id })}
                        aria-label={t("viewUnit", { name: u.title })}
                        className="relative z-10 inline-flex size-9 items-center justify-center rounded-md border border-border bg-card text-foreground hover:bg-accent"
                      >
                        <ArrowEndIcon className="size-4 rtl:rotate-180" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Panel>
  );
}

/** The page of property cards, its count and the page links. */
export function PropertiesResults({
  list,
  filters,
}: {
  list: PropertiesList;
  filters: PropertyFilters;
}) {
  const t = useTranslations("web.business.properties");
  const first = (list.page - 1) * list.perPage + 1;
  return (
    <section aria-labelledby="properties-results" className="flex flex-col gap-4">
      <h2 id="properties-results" className="text-sm font-bold text-foreground">
        {t("results", { from: first, to: first + list.rows.length - 1, total: list.total })}
      </h2>
      {list.rows.map((property) => (
        <PropertyCard key={property.id} property={property} filters={filters} />
      ))}
      {list.lastPage > 1 ? (
        <div className="rounded-xl border border-border bg-card shadow-sm [&>nav]:border-t-0">
          <PageNav
            page={list.page}
            lastPage={list.lastPage}
            href={(page) => propertiesHref({ ...filters, page })}
            label={t("pagination.label")}
          />
        </div>
      ) : null}
    </section>
  );
}

/** Nothing to list: a first-time note with the add button, or a hint to change the search. */
export function PropertiesEmpty({ filters }: { filters: PropertyFilters }) {
  const t = useTranslations("web.business.properties");
  const filtered = hasPropertyFilters(filters);
  return (
    <section
      data-state="empty"
      className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border bg-card px-6 py-16 text-center"
    >
      <span className="flex size-12 items-center justify-center rounded-lg bg-accent text-primary">
        <BuildingIcon className="size-6" />
      </span>
      <p className="font-bold text-foreground">
        {filtered ? t("empty.filteredTitle") : t("empty.title")}
      </p>
      <p className="max-w-md text-sm text-muted-foreground">
        {filtered ? t("empty.filteredBody") : t("empty.body")}
      </p>
      {filtered ? (
        <Link
          href={propertiesHref(noPropertyFilters)}
          className="mt-2 inline-flex h-10 items-center rounded-lg border border-border px-4 text-sm font-medium text-foreground hover:bg-accent"
        >
          {t("filters.clear")}
        </Link>
      ) : (
        <Link href={addWizardHref()} className={cn(primaryLink, "mt-2")}>
          <PlusIcon className="size-4" />
          {t("add")}
        </Link>
      )}
    </section>
  );
}

/** The backend failed: say so and offer the same URL again. */
export function PropertiesError({ filters }: { filters: PropertyFilters }) {
  const t = useTranslations("web.business.properties.error");
  return (
    <section
      role="alert"
      data-state="error"
      className="flex flex-col items-center gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-6 py-16 text-center"
    >
      <p className="font-bold text-destructive">{t("title")}</p>
      <p className="text-sm text-muted-foreground">{t("body")}</p>
      <Link href={propertiesHref(filters)} className={cn(primaryLink, "mt-2")}>
        {t("retry")}
      </Link>
    </section>
  );
}
