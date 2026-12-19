import { isLocale, type Locale } from "@withu/i18n";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense } from "react";
import { SkeletonRows } from "@/components/bookings/bookings-table";
import { PendingEmpty, PendingError, PendingTable } from "@/components/properties/pending-table";
import { UnitDialog } from "@/components/properties/unit-dialog";
import { SettingsNotice } from "@/components/settings/notice";
import { pageMetadata } from "@/components/shell/empty-page";
import { getPendingUnits, getUnitDetails } from "@/lib/properties/data";
import { parseQuery, propertiesHref, type SearchParams } from "@/lib/properties/units";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<SearchParams> };

export const generateMetadata = pageMetadata("properties");

async function Results({
  locale,
  page,
  selected,
}: {
  locale: Locale;
  page: number;
  selected: string | null;
}) {
  const result = await getPendingUnits(locale, page);
  if (result.state === "error") return <PendingError page={page} />;
  return result.list.rows.length === 0 ? (
    <PendingEmpty />
  ) : (
    <PendingTable list={result.list} selected={selected} />
  );
}

async function Dialog({ locale, id, page }: { locale: Locale; id: string; page: number }) {
  const result = await getUnitDetails(locale, id);
  return <UnitDialog result={result} closeHref={propertiesHref({ page })} page={page} />;
}

/**
 * "عقاراتي ووحداتي" (QA B12, no design yet): the units waiting for the admin's approval, their
 * details, and approve / refuse. Approving makes the unit public; refusing tells the owner.
 */
export default async function PropertiesPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const query = parseQuery(await searchParams);
  const t = await getTranslations("admin.properties");

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6">
      <header>
        <h1 className="text-2xl font-extrabold text-foreground lg:text-3xl">{t("title")}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{t("subtitle")}</p>
      </header>

      {query.notice ? (
        <SettingsNotice
          text={t(`notice.${query.notice}`)}
          closeHref={propertiesHref({ page: query.page })}
          closeLabel={t("notice.close")}
        />
      ) : null}

      <Suspense key={query.page} fallback={<SkeletonRows label={t("loading")} />}>
        <Results locale={locale} page={query.page} selected={query.unit} />
      </Suspense>

      {query.unit ? (
        <Suspense key={query.unit} fallback={null}>
          <Dialog locale={locale} id={query.unit} page={query.page} />
        </Suspense>
      ) : null}
    </div>
  );
}
