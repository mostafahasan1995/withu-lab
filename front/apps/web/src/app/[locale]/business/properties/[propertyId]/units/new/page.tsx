import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { LookupsError } from "@/components/business/properties/lookups-error";
import { FormPageHeader, PropertyProblem } from "@/components/business/properties/property-view";
import { UnitForm } from "@/components/business/properties/unit-form";
import { newUnitHref, propertyHref } from "@/lib/business/properties";
import { getProperty, getUnitLookups } from "@/lib/business/properties-data";
import { unitFormValues } from "@/lib/business/properties-form";

type Props = { params: Promise<{ locale: string; propertyId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.meta" });
  return { title: t("newUnit"), robots: { index: false } };
}

/** New unit of a property (POST /business/property/add with `property_id`). */
export default async function NewUnitPage({ params }: Props) {
  const { locale, propertyId } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const [result, lookups] = await Promise.all([
    getProperty(locale, propertyId),
    getUnitLookups(locale),
  ]);
  if (result.state !== "ok") {
    return <PropertyProblem state={result.state} retryHref={newUnitHref(propertyId)} />;
  }
  const t = await getTranslations("web.business.properties.form.unit");
  const property = result.property;

  return (
    <div className="mx-auto flex max-w-[960px] flex-col gap-6">
      <FormPageHeader
        title={t("newTitle")}
        subtitle={t("newSubtitle", { property: property.name })}
        backHref={propertyHref(property.id)}
        backLabel={property.name}
      />
      {lookups ? (
        <UnitForm
          propertyId={property.id}
          initial={unitFormValues(null)}
          lookups={lookups}
          cancelHref={propertyHref(property.id)}
        />
      ) : (
        <LookupsError retryHref={newUnitHref(property.id)} />
      )}
    </div>
  );
}
