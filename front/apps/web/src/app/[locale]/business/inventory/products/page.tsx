import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ProductSettingsHub } from "@/components/business/product-settings/product-settings-hub";
import { PageHeader } from "@/components/business/purchases/list-parts";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.productSettings" });
  return { title: t("title"), robots: { index: false } };
}

/**
 * "اعدادات المنتجات" (design business-product-settings 12): cards to the units, categories and
 * brands lists. Guarded by the business layout.
 */
export default async function ProductSettingsPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations("web.business.productSettings");
  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6" data-page="product-settings">
      <PageHeader title={t("title")} />
      <ProductSettingsHub />
    </div>
  );
}
