import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PageHeader } from "@/components/business/purchases/list-parts";
import {
  PRODUCT_SETTINGS_PATH,
  parseLookupDialog,
  parseLookupFilters,
  parseLookupNotice,
  type LookupKind,
} from "@/lib/business/product-settings";
import { getLookup, getLookups } from "@/lib/business/product-settings-data";
import type { SearchParams } from "@/lib/business/query";
import { LookupDeleteDialog, LookupDialog } from "./lookup-dialog";
import { LookupCard, LookupError, LookupNoticeBar, LookupToolbar } from "./lookup-list";

export type LookupRouteProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<SearchParams>;
};

/** `generateMetadata` of a list page: its title, not indexed. */
export const lookupMetadata =
  (kind: LookupKind) =>
  async ({ params }: Pick<LookupRouteProps, "params">): Promise<Metadata> => {
    const { locale } = await params;
    if (!isLocale(locale)) return {};
    const t = await getTranslations({ locale, namespace: "web.business.productSettings" });
    return { title: `${t(`kinds.${kind}.title`)} - ${t("title")}`, robots: { index: false } };
  };

/**
 * A list of the product settings (designs business-product-settings 00-11): the title with the
 * back button and "إعدادات المنتجات • …", search, columns, the table, pages and the add / edit /
 * delete dialogs. Every choice is a URL search param (src/lib/business/product-settings.ts).
 * Guarded by the business layout.
 */
export async function LookupRoutePage({
  kind,
  params,
  searchParams,
}: LookupRouteProps & { kind: LookupKind }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const query = await searchParams;
  const filters = parseLookupFilters(kind, query);
  const notice = parseLookupNotice(query);
  const dialog = parseLookupDialog(query);
  const t = await getTranslations("web.business.productSettings");
  const result = await getLookups(locale, kind, filters);
  const editing = dialog?.type === "edit";
  // The row being edited is usually on the shown page; otherwise it is looked up.
  const edited = editing
    ? ((result.state === "ok" ? result.rows.find((row) => row.id === dialog.id) : undefined) ??
      (await getLookup(locale, kind, dialog.id)))
    : null;

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6" data-page={kind}>
      <PageHeader
        title={t(`kinds.${kind}.title`)}
        parent={{ label: t("crumb"), href: PRODUCT_SETTINGS_PATH }}
      />
      {notice ? <LookupNoticeBar kind={kind} notice={notice} filters={filters} /> : null}
      <LookupToolbar kind={kind} filters={filters} />
      {result.state === "error" ? (
        <LookupError kind={kind} filters={filters} />
      ) : (
        <LookupCard kind={kind} list={result} filters={filters} />
      )}
      {dialog?.type === "add" || editing ? (
        <LookupDialog kind={kind} filters={filters} editing={editing} row={edited} />
      ) : null}
      {dialog?.type === "delete" ? (
        <LookupDeleteDialog kind={kind} id={dialog.id} filters={filters} />
      ) : null}
    </div>
  );
}
