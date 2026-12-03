import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ContractForm } from "@/components/business/contracts/contract-form";
import { ContractPageHeader } from "@/components/business/contracts/page-header";
import { contractFormValues } from "@/lib/business/contracts";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.meta" });
  return { title: t("newContract"), robots: { index: false } };
}

/** Add a contract (POST /business/contract/add through the form's server action). */
export default async function NewContractPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations("web.business.contracts.form");

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6">
      <ContractPageHeader title={t("newTitle")} current={t("newTitle")} />
      <ContractForm initial={contractFormValues(null)} />
    </div>
  );
}
