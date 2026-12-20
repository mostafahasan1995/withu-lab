import { useTranslations } from "next-intl";
import { DialogFrame, DialogHeader } from "@/components/settings/dialog-frame";
import { TrashIcon } from "@/components/settings/settings-icons";
import { Link } from "@/i18n/navigation";
import type { MessageResult } from "@/lib/contact-messages/data";
import { displayPhone, receivedAt } from "@/lib/contact-messages/messages";

/** Envelope icon of the dialog header. */
function MailIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m3.5 6 8.5 7 8.5-7" />
    </svg>
  );
}

/**
 * The full message (`?message=<id>`): who sent it, when, the e-mail and mobile, the text, and
 * «حذف الرسالة» (the delete question). Opening it marked it read on the backend.
 */
export function MessageDialog({
  result,
  closeHref,
  deleteHref,
}: {
  result: MessageResult;
  closeHref: string;
  deleteHref: string;
}) {
  const t = useTranslations("admin.contactMessages.dialog");

  if (result.state !== "ok") {
    return (
      <DialogFrame
        closeHref={closeHref}
        labelledBy="message-missing"
        size="confirm"
        name="message-missing"
      >
        <div className="flex flex-col items-center gap-4 px-5 py-6 text-center">
          <p id="message-missing" role="alert" className="text-sm font-bold text-foreground">
            {result.state === "not_found" ? t("notFound") : t("error")}
          </p>
          <Link
            href={closeHref}
            scroll={false}
            data-action="close"
            className="inline-flex h-9 items-center rounded-lg border border-border px-4 text-sm font-bold text-foreground hover:bg-accent"
          >
            {t("close")}
          </Link>
        </div>
      </DialogFrame>
    );
  }

  const { message } = result;
  const when = receivedAt(message.createdAt);
  const phone = displayPhone(message.phone);
  const row = "flex flex-col gap-1 sm:flex-row sm:items-baseline sm:gap-3";
  const label = "w-32 shrink-0 text-xs text-muted-foreground";

  return (
    <DialogFrame
      closeHref={closeHref}
      labelledBy="message-title"
      describedBy="message-text"
      size="form"
      name="message"
    >
      <DialogHeader
        titleId="message-title"
        title={t("title", { name: message.name })}
        subtitle={when ? t("received", { date: `${when.day} ${when.time}` }) : ""}
        icon={<MailIcon className="size-5" />}
        closeHref={closeHref}
      />
      <div className="flex flex-col gap-4 px-5 py-5 sm:px-6" data-message-body={message.id}>
        <dl className="flex flex-col gap-3 text-sm">
          <div className={row}>
            <dt className={label}>{t("email")}</dt>
            <dd className="font-bold text-foreground" dir="ltr">
              {message.email ? (
                <a href={`mailto:${message.email}`} className="hover:text-primary">
                  {message.email}
                </a>
              ) : (
                "-"
              )}
            </dd>
          </div>
          <div className={row}>
            <dt className={label}>{t("phone")}</dt>
            <dd className="font-bold text-foreground" dir="ltr">
              {phone ?? "-"}
            </dd>
          </div>
        </dl>
        <section aria-labelledby="message-text-title" className="flex flex-col gap-2">
          <h3 id="message-text-title" className="text-xs text-muted-foreground">
            {t("message")}
          </h3>
          <p
            id="message-text"
            dir="auto"
            className="rounded-lg border border-border bg-muted/40 px-4 py-3 text-sm leading-7 break-words whitespace-pre-wrap text-foreground"
          >
            {message.message}
          </p>
        </section>
      </div>
      <div className="flex flex-col gap-2 border-t border-border px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
        <Link
          href={deleteHref}
          scroll={false}
          data-action="delete"
          className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-destructive/30 px-4 text-sm font-bold text-destructive hover:bg-destructive/10"
        >
          <TrashIcon className="size-4" />
          {t("delete")}
        </Link>
        <Link
          href={closeHref}
          scroll={false}
          data-action="cancel"
          className="inline-flex h-9 items-center justify-center rounded-lg border border-border bg-card px-4 text-sm font-bold text-foreground hover:bg-accent"
        >
          {t("close")}
        </Link>
      </div>
    </DialogFrame>
  );
}
