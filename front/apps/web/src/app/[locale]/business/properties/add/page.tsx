import { readSession } from "@withu/auth";
import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { LookupsError } from "@/components/business/properties/lookups-error";
import { PropertyWizard } from "@/components/business/wizard/property-wizard";
import { sessionConfig } from "@/lib/auth";
import { addWizardPath } from "@/lib/business/properties";
import { getWizardCities, getWizardLookups } from "@/lib/business/properties-data";
import { isUuid, type SearchParams } from "@/lib/business/query";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.meta" });
  return { title: t("addWizard"), robots: { index: false } };
}

/**
 * The "add property / unit" wizard (full page: the business shell leaves out its sidebar here).
 * `?property=<id>` starts it as "add a unit to this property". The choices come from
 * GET /business/allFeatures; without them the wizard cannot be filled.
 */
export default async function AddWizardPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const query = await searchParams;
  const property =
    typeof query.property === "string" && isUuid(query.property) ? query.property : null;
  const [lookups, cities, session] = await Promise.all([
    getWizardLookups(locale),
    getWizardCities(locale),
    readSession(sessionConfig()),
  ]);

  if (!lookups) {
    return (
      <div className="mx-auto w-full max-w-[720px] px-4 py-16">
        <LookupsError retryHref={addWizardPath} />
      </div>
    );
  }
  return (
    <PropertyWizard
      lookups={lookups}
      cities={cities}
      accountId={session?.accountId ?? "anonymous"}
      propertyId={property}
    />
  );
}
