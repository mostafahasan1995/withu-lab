import { isLocale } from "@withu/i18n";
import Form from "next/form";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PlusIcon, SearchIcon } from "@/components/icons";
import { BannerDialog } from "@/components/settings/banner-dialog";
import { BannersList } from "@/components/settings/banners-list";
import { ConfirmDeleteDialog } from "@/components/settings/confirm-dialog";
import { SettingsNotice } from "@/components/settings/notice";
import { SettingsPageHeader } from "@/components/settings/page-header";
import { LoadError } from "@/components/settings/load-error";
import { pageMetadata } from "@/components/shell/empty-page";
import { settingsRoutes } from "@/components/shell/nav";
import { Link } from "@/i18n/navigation";
import { deleteBannerAction } from "@/lib/settings/banners-actions";
import { getBanners } from "@/lib/settings/banners-data";
import { bannersHref, parseBannersQuery, type SearchParams } from "@/lib/settings/banners";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<SearchParams> };

export const generateMetadata = pageMetadata("banners");

/**
 * Admin banners (design admin-banners): search by title, add, edit and delete dialogs, and the
 * drag and drop display order of the site's and the app's sliders. Dialogs and the search live
 * in the URL, so the page renders on the server.
 */
export default async function BannersPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const query = parseBannersQuery(await searchParams);
  const { q, dialog, notice } = query;
  const t = await getTranslations("admin.banners");
  const ts = await getTranslations("admin.settings.dialog");
  const result = await getBanners(locale, q);
  const listHref = bannersHref(q);
  const editing =
    dialog?.kind === "edit" && result.state === "ok"
      ? (result.rows.find((row) => row.id === dialog.id) ?? null)
      : null;

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6">
      <SettingsPageHeader page="banners" />

      {notice ? (
        <SettingsNotice
          text={t(`notice.${notice}`)}
          closeHref={listHref}
          closeLabel={ts("close")}
        />
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <Form
          action={`/${locale}${settingsRoutes.banners}`}
          role="search"
          className="relative flex w-full items-center sm:w-[15.875rem]"
        >
          <label htmlFor="banners-q" className="sr-only">
            {t("search.label")}
          </label>
          <SearchIcon className="pointer-events-none absolute start-3 size-4 text-muted-foreground" />
          <input
            id="banners-q"
            type="search"
            name="q"
            defaultValue={q}
            maxLength={100}
            placeholder={t("search.placeholder")}
            className="h-8 w-full rounded-lg border border-border bg-card pe-3 ps-9 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </Form>
        <Link
          href={bannersHref(q, { add: true })}
          scroll={false}
          data-action="add"
          className="ms-auto inline-flex h-8 items-center gap-2 rounded-lg bg-primary px-6 text-xs font-bold text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <PlusIcon className="size-4" />
          {t("add")}
        </Link>
      </div>

      {result.state === "error" ? (
        <LoadError retryHref={listHref} />
      ) : (
        <BannersList rows={result.rows} total={result.total} q={q} />
      )}

      {dialog?.kind === "add" ? (
        <BannerDialog key="add" banner={null} closeHref={listHref} />
      ) : null}
      {editing ? <BannerDialog key={editing.id} banner={editing} closeHref={listHref} /> : null}
      {dialog?.kind === "delete" ? (
        <ConfirmDeleteDialog
          name="banner-delete"
          title={t("delete.title")}
          body={t("delete.body")}
          closeHref={listHref}
          action={deleteBannerAction}
          fields={{ id: dialog.id, back: listHref }}
        />
      ) : null}
    </div>
  );
}
