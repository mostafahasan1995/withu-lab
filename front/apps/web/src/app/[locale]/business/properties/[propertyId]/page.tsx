import { isLocale, type Locale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense } from "react";
import { DrawerFrame } from "@/components/business/bookings/booking-drawer";
import { UnitDrawerBody, UnitDrawerSkeleton } from "@/components/business/properties/unit-details";
import { PropertyProblem, PropertyView } from "@/components/business/properties/property-view";
import { parseUnitParam, propertyHref, type UnitResult } from "@/lib/business/properties";
import { getProperty, getUnit, getUnitLookups } from "@/lib/business/properties-data";
import type { SearchParams } from "@/lib/business/query";

type Props = {
  params: Promise<{ locale: string; propertyId: string }>;
  searchParams: Promise<SearchParams>;
};

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale, propertyId } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.meta" });
  const result = await getProperty(locale, propertyId);
  const title = result.state === "ok" ? result.property.name : t("property");
  return { title, robots: { index: false } };
}

async function UnitPanel({
  locale,
  propertyId,
  unitId,
}: {
  locale: Locale;
  propertyId: string;
  unitId: string;
}) {
  const [found, lookups] = await Promise.all([getUnit(locale, unitId), getUnitLookups(locale)]);
  // A unit of another of the owner's properties is not shown on this page.
  const result: UnitResult =
    found.state === "ok" && found.unit.propertyId !== propertyId ? { state: "not_found" } : found;
  const entryMethod =
    result.state === "ok"
      ? (lookups?.entryMethods.find((o) => o.id === result.unit.entryMethodId)?.name ?? null)
      : null;
  return (
    <UnitDrawerBody
      result={result}
      propertyId={propertyId}
      entryMethod={entryMethod}
      retryHref={propertyHref(propertyId, { unit: unitId })}
    />
  );
}

/**
 * One property: its data, location and units. `?unit=` opens a unit's details in a drawer
 * rendered on the server. Guarded by ../../layout.tsx.
 */
export default async function PropertyPage({ params, searchParams }: Props) {
  const { locale, propertyId } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const result = await getProperty(locale, propertyId);
  if (result.state !== "ok") {
    return <PropertyProblem state={result.state} retryHref={propertyHref(propertyId)} />;
  }
  const selected = parseUnitParam(await searchParams);
  const t = await getTranslations("web.business.properties.unit");

  return (
    <>
      <PropertyView property={result.property} />
      {selected ? (
        <DrawerFrame
          closeHref={propertyHref(propertyId)}
          kind="unit"
          title={t("title")}
          closeLabel={t("close")}
        >
          <Suspense key={selected} fallback={<UnitDrawerSkeleton />}>
            <UnitPanel locale={locale} propertyId={propertyId} unitId={selected} />
          </Suspense>
        </DrawerFrame>
      ) : null}
    </>
  );
}
