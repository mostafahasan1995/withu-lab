import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { LookupsError } from "@/components/business/properties/lookups-error";
import { FormPageHeader, PropertyProblem } from "@/components/business/properties/property-view";
import { UnitForm } from "@/components/business/properties/unit-form";
import { editUnitHref, propertyHref } from "@/lib/business/properties";
import { getUnit, getUnitLookups } from "@/lib/business/properties-data";
import { unitFormValues } from "@/lib/business/properties-form";
import type { SearchParams } from "@/lib/business/query";

type Props = {
  params: Promise<{ locale: string; propertyId: string; unitId: string }>;
  searchParams: Promise<SearchParams>;
};

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.meta" });
  return { title: t("editUnit"), robots: { index: false } };
}

/**
 * Edit a unit (PUT /business/property/updatePropertyUnit and, for its photos,
 * PUT /business/unit/updateImages/:id through the form's server action). `?photos=failed`: the
 * unit was just added, its photos were not saved.
 */
export default async function EditUnitPage({ params, searchParams }: Props) {
  const { locale, propertyId, unitId } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const [result, lookups] = await Promise.all([getUnit(locale, unitId), getUnitLookups(locale)]);
  if (result.state !== "ok" || result.unit.propertyId !== propertyId) {
    return (
      <PropertyProblem
        kind="unit"
        state={result.state === "error" ? "error" : "not_found"}
        retryHref={editUnitHref(propertyId, unitId)}
      />
    );
  }
  const t = await getTranslations("web.business.properties.form.unit");
  const unit = result.unit;
  const back = propertyHref(propertyId, { unit: unit.id });

  return (
    <div className="mx-auto flex max-w-[960px] flex-col gap-6">
      <FormPageHeader
        title={t("editTitle")}
        subtitle={t("editSubtitle", { name: unit.title, property: unit.propertyName ?? "-" })}
        backHref={back}
        backLabel={unit.propertyName ?? undefined}
      />
      {lookups ? (
        <UnitForm
          propertyId={propertyId}
          unitId={unit.id}
          initial={unitFormValues(unit)}
          lookups={lookups}
          cancelHref={back}
          cover={unit.cover}
          photos={unit.photos}
          photosFailed={(await searchParams).photos === "failed"}
        />
      ) : (
        <LookupsError retryHref={editUnitHref(propertyId, unit.id)} />
      )}
    </div>
  );
}
