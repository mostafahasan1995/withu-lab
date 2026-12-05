import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { maskedPhone, settingsRoutes } from "@/lib/business/account-settings";
import { settingsCard } from "./settings-parts";

/**
 * "اشعارات" (design business-account 03): which messages the account gets and where. The
 * design is a read-only text (no switches) and the backend has no notification preferences, so
 * this page only describes the channels; the phone is the owner's, masked.
 */

const GROUPS = [
  { key: "account", channels: "email", note: false },
  { key: "property", channels: "emailSms", note: false },
  { key: "reminders", channels: "email", note: true },
  { key: "messages", channels: "email", note: true },
] as const;

export function NotificationsInfo({ phone }: { phone: string | null }) {
  const t = useTranslations("web.business.accountSettings.notifications");
  const masked = maskedPhone(phone);
  return (
    <section
      aria-labelledby="notifications-title"
      className={cn(settingsCard, "flex flex-col gap-5 text-sm leading-relaxed text-foreground")}
    >
      <h2 id="notifications-title" className="sr-only">
        {t("title")}
      </h2>
      <ul className="flex flex-col gap-5">
        {GROUPS.map((group) => (
          <li key={group.key} className="flex flex-col gap-2" data-notification-group={group.key}>
            <h3 className="font-medium">{t(`groups.${group.key}.title`)}</h3>
            {group.note ? (
              <p className="text-muted-foreground">{t(`groups.${group.key}.note`)}</p>
            ) : null}
            {group.key === "messages" ? (
              <p className="font-medium">{t("groups.messages.channelTitle")}</p>
            ) : null}
            <p>
              {t("on")} <strong className="font-bold">{t(`channels.${group.channels}`)}</strong>
            </p>
          </li>
        ))}
      </ul>
      <p className="text-muted-foreground" data-sms-note="true">
        {t.rich("smsNote", {
          phone: () => (
            <span dir="ltr" className="font-medium text-foreground">
              {masked ?? "-"}
            </span>
          ),
          link: (chunks) => (
            <Link href={settingsRoutes.security} className="font-medium text-primary underline">
              {chunks}
            </Link>
          ),
        })}
      </p>
    </section>
  );
}
