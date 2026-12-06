import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ContractForm } from "@/components/business/contracts/contract-form";
import { ContractPageHeader, ContractProblem } from "@/components/business/contracts/page-header";
import { contractFormValues, editContractHref } from "@/lib/business/contracts";
import { getContract } from "@/lib/business/contracts-data";

type Props = { params: Promise<{ locale: string; contractId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.meta" });
  return { title: t("editContract"), robots: { index: false } };
}

/** Edit a contract (POST /business/contract/update/:id through the form's server action). */
export default async function EditContractPage({ params }: Props) {
  const { locale, contractId } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const result = await getContract(locale, contractId);
  if (result.state !== "ok") {
    return <ContractProblem state={result.state} retryHref={editContractHref(contractId)} />;
  }
  const t = await getTranslations("web.business.contracts.form");

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6">
      <ContractPageHeader title={t("editTitle")} current={t("editTitle")} />
      <ContractForm contractId={result.contract.id} initial={contractFormValues(result.contract)} />
    </div>
  );
}
