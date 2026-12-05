import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PropertyForm } from "@/components/business/properties/property-form";
import { FormPageHeader, PropertyProblem } from "@/components/business/properties/property-view";
import { editPropertyHref, propertyHref } from "@/lib/business/properties";
import { getCityNames, getProperty } from "@/lib/business/properties-data";
import { propertyFormValues } from "@/lib/business/properties-form";

type Props = { params: Promise<{ locale: string; propertyId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.meta" });
  return { title: t("editProperty"), robots: { index: false } };
}

/** Edit a property (PUT /business/property/update/:id through the form's server action). */
export default async function EditPropertyPage({ params }: Props) {
  const { locale, propertyId } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const [result, cities] = await Promise.all([
    getProperty(locale, propertyId),
    getCityNames(locale),
  ]);
  if (result.state !== "ok") {
    return <PropertyProblem state={result.state} retryHref={editPropertyHref(propertyId)} />;
  }
  const t = await getTranslations("web.business.properties.form.property");
  const property = result.property;

  return (
    <div className="mx-auto flex max-w-[60rem] flex-col gap-6">
      <FormPageHeader
        title={t("editTitle")}
        subtitle={t("editSubtitle", { name: property.name })}
        backHref={propertyHref(property.id)}
        backLabel={property.name}
      />
      <PropertyForm
        propertyId={property.id}
        initial={propertyFormValues(property)}
        cities={cities}
        cancelHref={propertyHref(property.id)}
      />
    </div>
  );
}
