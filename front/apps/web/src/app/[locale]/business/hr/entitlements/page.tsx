import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { BenefitDialog } from "@/components/business/hr-records/hr-dialogs";
import {
  HrCard,
  HrError,
  HrNoticeBanner,
  HrPageHeader,
  HrToolbar,
} from "@/components/business/hr-records/hr-list";
import { BenefitsTable } from "@/components/business/hr-records/hr-tables";
import { exportBody } from "@/lib/business/hr-cells";
import {
  HR_COLUMNS,
  parseHrDialog,
  parseHrFilters,
  parseHrNotice,
  type HrColumn,
} from "@/lib/business/hr-records";
import { getBenefits, getEmployeeOptions } from "@/lib/business/hr-records-data";
import type { SearchParams } from "@/lib/business/query";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.hrPayroll.entitlements" });
  return { title: t("title"), robots: { index: false } };
}

/**
 * End-of-service benefits ("المستحقات", design hr-entitlements): search, columns, the ⋮ export
 * menu, pages and the add dialog. The amount is entered by the owner (the backend has no
 * formula). Guarded by the business layout.
 */
export default async function BusinessEntitlementsPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const query = await searchParams;
  const filters = parseHrFilters("entitlements", query);
  const notice = parseHrNotice(query);
  const dialog = parseHrDialog("entitlements", query);
  const t = await getTranslations("web.business");
  const [result, employees] = await Promise.all([
    getBenefits(locale, filters),
    dialog ? getEmployeeOptions(locale) : Promise.resolve([]),
  ]);
  const columns = (HR_COLUMNS.entitlements as readonly HrColumn[]).filter(
    (c) => !filters.hide.includes(c),
  );
  const exportData =
    result.state === "ok"
      ? {
          head: columns.map((c) => t(`hrPayroll.entitlements.columns.${c}`)),
          body: exportBody("entitlements", result.rows, columns, {
            currency: t("currencyShort"),
            reason: (reason) => t(`hrPayroll.entitlements.reasons.${reason}`),
          }),
          fileName: t("hrPayroll.entitlements.fileName"),
        }
      : undefined;

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6">
      <HrPageHeader kind="entitlements" />
      {notice ? <HrNoticeBanner kind="entitlements" notice={notice} /> : null}
      <HrToolbar
        kind="entitlements"
        filters={filters}
        addLabel={t("hrPayroll.entitlements.add")}
        exportData={exportData}
      />
      {result.state === "error" ? (
        <HrError kind="entitlements" filters={filters} />
      ) : (
        <HrCard
          kind="entitlements"
          list={result}
          filters={filters}
          addLabel={t("hrPayroll.entitlements.add")}
        >
          <BenefitsTable rows={result.rows} filters={filters} />
        </HrCard>
      )}
      {dialog?.type === "add" ? <BenefitDialog filters={filters} employees={employees} /> : null}
    </div>
  );
}
