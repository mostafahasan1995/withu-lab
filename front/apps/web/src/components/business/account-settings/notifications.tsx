import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import { maskedPhone } from "@/lib/business/account-settings";
import { settingsCard } from "./settings-parts";

/**
 * "اشعارات" (design business-account 03): which messages the account gets and where, as the
 * design's read-only text (no switches; the backend has no notification preferences). The
 * design's "Airbnb" reads "With U" (owner's choice); the phone is the owner's, masked.
 */

const GROUPS = [
  { key: "account", channels: "email", note: false, channelTitle: false },
  { key: "property", channels: "emailSms", note: false, channelTitle: false },
  { key: "reminders", channels: "email", note: true, channelTitle: true },
  { key: "messages", channels: "email", note: true, channelTitle: true },
] as const;

export function NotificationsInfo({ phone }: { phone: string | null }) {
  const t = useTranslations("web.business.accountSettings.notifications");
  const masked = maskedPhone(phone);
  return (
    <section
      aria-labelledby="notifications-title"
      className={cn(settingsCard, "flex flex-col gap-4 text-sm leading-relaxed text-foreground")}
    >
      <h2 id="notifications-title" className="sr-only">
        {t("title")}
      </h2>
      <ul className="flex flex-col gap-4">
        {GROUPS.map((group) => (
          <li key={group.key} className="flex flex-col gap-4" data-notification-group={group.key}>
            <h3>{t(`groups.${group.key}.title`)}</h3>
            {group.note ? <p>{t(`groups.${group.key}.note`)}</p> : null}
            {group.channelTitle ? <p>{t(`groups.${group.key}.channelTitle`)}</p> : null}
            <p>
              {t("on")} <strong className="font-bold">{t(`channels.${group.channels}`)}</strong>
            </p>
          </li>
        ))}
      </ul>
      <p data-sms-note="true">
        {t.rich("smsNote", {
          phone: () => (
            <span dir="ltr" className="whitespace-nowrap">
              {masked ?? "-"}
            </span>
          ),
        })}
      </p>
    </section>
  );
}
