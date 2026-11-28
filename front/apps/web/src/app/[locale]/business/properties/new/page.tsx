import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PropertyForm } from "@/components/business/properties/property-form";
import { FormPageHeader } from "@/components/business/properties/property-view";
import { noPropertyFilters, propertiesHref } from "@/lib/business/properties";
import { getCityNames } from "@/lib/business/properties-data";
import { propertyFormValues } from "@/lib/business/properties-form";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.meta" });
  return { title: t("newProperty"), robots: { index: false } };
}

/** New property (POST /business/property/add through the form's server action). */
export default async function NewPropertyPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations("web.business.properties.form.property");
  const cities = await getCityNames(locale);
  const back = propertiesHref(noPropertyFilters);

  return (
    <div className="mx-auto flex max-w-[960px] flex-col gap-6">
      <FormPageHeader title={t("newTitle")} subtitle={t("newSubtitle")} />
      <PropertyForm initial={propertyFormValues(null)} cities={cities} cancelHref={back} />
    </div>
  );
}
