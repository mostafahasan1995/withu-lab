import { isLocale, type Locale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PlusIcon } from "@/components/business/icons";
import { primaryLink } from "@/components/business/properties/parts";
import {
  PropertiesEmpty,
  PropertiesError,
  PropertiesFilters,
  PropertiesResults,
  SavedNotice,
} from "@/components/business/properties/properties-list";
import { Link } from "@/i18n/navigation";
import {
  addWizardHref,
  parsePropertyFilters,
  parseSaved,
  type PropertyFilters,
} from "@/lib/business/properties";
import { getProperties } from "@/lib/business/properties-data";
import type { SearchParams } from "@/lib/business/query";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.meta" });
  return { title: t("properties"), robots: { index: false } };
}

async function Results({ locale, filters }: { locale: Locale; filters: PropertyFilters }) {
  const result = await getProperties(locale, filters);
  if (result.state === "error") return <PropertiesError filters={filters} />;
  if (result.rows.length === 0) return <PropertiesEmpty filters={filters} />;
  return <PropertiesResults list={result} filters={filters} />;
}

/**
 * The owner's properties with their units: unit status tabs, search by name and pages.
 * Every filter is a URL search param, so the list renders on the server. No Suspense boundary
 * (and no loading.tsx): the page arrives as complete HTML, so the forms' redirect back here
 * shows the saved notice without JavaScript too. Guarded by ../layout.tsx.
 */
export default async function BusinessPropertiesPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const query = await searchParams;
  const filters = parsePropertyFilters(query);
  const saved = parseSaved(query);
  const t = await getTranslations("web.business.properties");

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-extrabold text-foreground lg:text-3xl">{t("title")}</h1>
          <p className="mt-2 text-sm text-muted-foreground">{t("subtitle")}</p>
        </div>
        <Link href={addWizardHref()} className={primaryLink}>
          <PlusIcon className="size-4" />
          {t("add")}
        </Link>
      </header>

      {saved ? <SavedNotice kind={saved} /> : null}

      <PropertiesFilters filters={filters} />

      {/* Re-mounted per status tab, so the new list fades in. */}
      <div key={filters.status ?? "all"} className="tab-panel" data-tab-panel>
        <Results locale={locale} filters={filters} />
      </div>
    </div>
  );
}
