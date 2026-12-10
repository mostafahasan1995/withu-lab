import { isLocale } from "@withu/i18n";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ConfirmDeleteDialog } from "@/components/settings/confirm-dialog";
import { FooterInfoCard } from "@/components/settings/footer-info";
import { LoadError } from "@/components/settings/load-error";
import { SettingsNotice } from "@/components/settings/notice";
import { SettingsPageHeader } from "@/components/settings/page-header";
import { SocialDialog } from "@/components/settings/social-dialog";
import { SocialList } from "@/components/settings/social-list";
import { pageMetadata } from "@/components/shell/empty-page";
import { deleteLogoAction, deleteSocialAction } from "@/lib/settings/footer-actions";
import { getFooter } from "@/lib/settings/footer-data";
import { footerHref, parseFooterQuery } from "@/lib/settings/footer";
import type { SearchParams } from "@/lib/settings/banners";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<SearchParams> };

export const generateMetadata = pageMetadata("footer");

/**
 * Admin footer (design admin-footer): the site footer's description and logo, and its social
 * links (add, edit, delete). Dialogs live in the URL, so the page renders on the server.
 */
export default async function FooterPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const { dialog, notice } = parseFooterQuery(await searchParams);
  const t = await getTranslations("admin.footer");
  const ts = await getTranslations("admin.settings.dialog");
  const result = await getFooter(locale);
  const pageHref = footerHref();

  if (result.state === "error") {
    return (
      <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6">
        <SettingsPageHeader page="footer" />
        <LoadError retryHref={pageHref} />
      </div>
    );
  }

  const { footer } = result;
  const socialOf = (id: string) => footer.socials.find((social) => social.id === id) ?? null;
  const editing = dialog?.kind === "editSocial" ? socialOf(dialog.id) : null;
  const deleting = dialog?.kind === "deleteSocial" ? socialOf(dialog.id) : null;
  const footerId = footer.id ?? "";

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6">
      <SettingsPageHeader page="footer" />

      {notice ? (
        <SettingsNotice
          text={t(`notice.${notice}`)}
          closeHref={pageHref}
          closeLabel={ts("close")}
        />
      ) : null}

      <FooterInfoCard footer={footer} />
      <SocialList socials={footer.socials} />

      {dialog?.kind === "addSocial" ? (
        <SocialDialog key="add" social={null} footerId={footer.id} closeHref={pageHref} />
      ) : null}
      {editing ? (
        <SocialDialog key={editing.id} social={editing} footerId={footer.id} closeHref={pageHref} />
      ) : null}
      {deleting ? (
        <ConfirmDeleteDialog
          name="social-delete"
          title={t("deleteSocial.title")}
          body={t("deleteSocial.body", { name: deleting.name })}
          closeHref={pageHref}
          action={deleteSocialAction}
          fields={{ id: deleting.id, footerId }}
        />
      ) : null}
      {dialog?.kind === "deleteLogo" && footer.logo ? (
        <ConfirmDeleteDialog
          name="logo-delete"
          title={t("deleteLogo.title")}
          body={t("deleteLogo.body")}
          closeHref={pageHref}
          action={deleteLogoAction}
          fields={{ footerId }}
        />
      ) : null}
    </div>
  );
}
