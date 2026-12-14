import { isLocale } from "@withu/i18n";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { MessageDialog } from "@/components/contact-messages/message-dialog";
import { MessagesFilters } from "@/components/contact-messages/messages-filters";
import { MessagesEmpty, MessagesTable } from "@/components/contact-messages/messages-table";
import { ConfirmDeleteDialog } from "@/components/settings/confirm-dialog";
import { LoadError } from "@/components/settings/load-error";
import { SettingsNotice } from "@/components/settings/notice";
import { SettingsPageHeader } from "@/components/settings/page-header";
import { pageMetadata } from "@/components/shell/empty-page";
import { deleteMessageAction } from "@/lib/contact-messages/actions";
import { getMessages, openMessage } from "@/lib/contact-messages/data";
import {
  messagesHref,
  parseMessagesQuery,
  type SearchParams,
} from "@/lib/contact-messages/messages";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<SearchParams> };

export const generateMetadata = pageMetadata("contactMessages");

/**
 * «رسائل تواصل معنا» (no design; the admin's list pages pattern): the messages of the website's
 * contact form, newest first, with the read / unread tabs, the search, pages, the message
 * dialog (opening it marks it read) and the delete question. Everything lives in the URL.
 */
export default async function ContactMessagesPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const query = parseMessagesQuery(await searchParams);
  const { dialog, notice } = query;
  const filters = { q: query.q, status: query.status, page: query.page };
  const t = await getTranslations("admin.contactMessages");
  const ts = await getTranslations("admin.settings.dialog");
  const listHref = messagesHref(filters);
  // Open the message first: reading it marks it read, so the list below already shows it read.
  const opened = dialog?.kind === "view" ? await openMessage(locale, dialog.id) : null;
  const result = await getMessages(locale, filters);
  const filtered = Boolean(query.q || query.status);

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6" data-page="contact-messages">
      <SettingsPageHeader page="contactMessages" />

      {notice ? (
        <SettingsNotice
          text={t(`notice.${notice}`)}
          closeHref={listHref}
          closeLabel={ts("close")}
        />
      ) : null}

      <MessagesFilters query={query} />

      {result.state === "error" ? (
        <LoadError retryHref={listHref} />
      ) : result.rows.length === 0 ? (
        <MessagesEmpty
          filtered={filtered}
          clearHref={messagesHref({ q: "", status: null, page: 1 })}
        />
      ) : (
        <MessagesTable list={result} filters={filters} />
      )}

      {dialog?.kind === "view" && opened ? (
        <MessageDialog
          result={opened}
          closeHref={listHref}
          deleteHref={messagesHref(filters, { delete: dialog.id })}
        />
      ) : null}
      {dialog?.kind === "delete" ? (
        <ConfirmDeleteDialog
          name="message-delete"
          title={t("deleteDialog.title")}
          body={t("deleteDialog.body")}
          closeHref={listHref}
          action={deleteMessageAction}
          fields={{ id: dialog.id, back: listHref }}
        />
      ) : null}
    </div>
  );
}
