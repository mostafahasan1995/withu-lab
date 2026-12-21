import { useTranslations } from "next-intl";
import { EyeIcon } from "@/components/business/customers/customer-icons";
import { PromoDialogHeader } from "@/components/business/pricing/promo-form";
import { PromoOverlay } from "@/components/business/pricing/promo-list";
import { Link } from "@/i18n/navigation";
import { newCustodyValues } from "@/lib/business/custody-form";
import { custodyHref, ecHref, type EcFilters, type EcPage } from "@/lib/business/entries-custody";
import type { CustodyRow } from "@/lib/business/entries-custody-rows";
import type { EmployeeOption } from "@/lib/business/hr-adjustment-rows";
import { CustodyForm } from "./custody-form";
import type { EcExportTable } from "./export-menu";
import { EcTable, EcToolbar, type EcColumnDef } from "./list-parts";

const dash = (value: string | null) => value ?? "-";
const listDay = (day: string | null) => (day ? day.split("-").reverse().join("/") : "-");
const numberText = (r: CustodyRow) => (r.number ? `#${r.number}` : "-");

/** The custody columns, in the design's order (business-custody 00). */
function custodyColumns(): EcColumnDef<CustodyRow>[] {
  return [
    {
      key: "number",
      cell: (r) => (
        <span dir="ltr" className="font-bold text-primary">
          {numberText(r)}
        </span>
      ),
      text: numberText,
    },
    {
      key: "employee",
      cell: (r) => <span className="font-bold text-foreground">{dash(r.employeeName)}</span>,
      text: (r) => dash(r.employeeName),
      wrap: true,
    },
    { key: "jobTitle", cell: (r) => dash(r.jobTitle), text: (r) => dash(r.jobTitle), wrap: true },
    { key: "place", cell: (r) => dash(r.place), text: (r) => dash(r.place), wrap: true },
    {
      key: "date",
      // The list shows the day as DD/MM/YYYY (design 00); the details page keeps YYYY-MM-DD.
      cell: (r) => <span dir="ltr">{listDay(r.date)}</span>,
      text: (r) => listDay(r.date),
    },
  ];
}

/** Toolbar and list card of the custody list; each row's eye opens its details page. */
export function CustodyList({ list, filters }: { list: EcPage<CustodyRow>; filters: EcFilters }) {
  const t = useTranslations("web.business.entriesCustody");
  const columns = custodyColumns();
  const shown = columns.filter((column) => !filters.hide.includes(column.key));
  const exportTable: EcExportTable = {
    headers: shown.map((column) => t(`custody.columns.${column.key}` as never)),
    rows: list.rows.map((r) => shown.map((column) => column.text(r))),
    fileName: `${t("custody.title")}-${list.page}`,
  };
  return (
    <>
      <EcToolbar kind="custody" filters={filters} exportTable={exportTable} />
      <EcTable
        kind="custody"
        list={list}
        filters={filters}
        columns={columns}
        actions={(r) => (
          <Link
            href={custodyHref(r.id)}
            aria-label={t("custody.viewLabel", { name: r.employeeName ?? r.number ?? "" })}
            data-view={r.id}
            className="inline-flex size-9 items-center justify-center rounded-md text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <EyeIcon className="size-5" />
          </Link>
        )}
      />
    </>
  );
}

/** "إضافة عهدة" over the list (`?add=1`; designs 01 / 02). */
export function CustodyDialog({
  filters,
  employees,
}: {
  filters: EcFilters;
  employees: EmployeeOption[];
}) {
  const t = useTranslations("web.business.entriesCustody.custody.form");
  const closeHref = ecHref("custody", filters);
  return (
    <PromoOverlay closeHref={closeHref} focusId="custody-amount" dialog="custody-form">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="custody-dialog-title"
        className="relative flex max-h-[calc(100dvh-2rem)] w-full max-w-[43rem] flex-col overflow-y-auto rounded-2xl bg-card text-card-foreground shadow-xl"
      >
        <PromoDialogHeader
          titleId="custody-dialog-title"
          title={t("title")}
          subtitle={t("body")}
          editing={false}
          closeHref={closeHref}
        />
        <CustodyForm initial={newCustodyValues()} back={closeHref} employees={employees} />
      </div>
    </PromoOverlay>
  );
}
