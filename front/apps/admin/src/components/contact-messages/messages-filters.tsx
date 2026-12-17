import { cn } from "@withu/ui";
import Form from "next/form";
import { useLocale, useTranslations } from "next-intl";
import { SearchIcon } from "@/components/icons";
import { settingsRoutes } from "@/components/shell/nav";
import { Link } from "@/i18n/navigation";
import {
  MESSAGE_STATUSES,
  messagesHref,
  type MessageStatus,
  type MessagesQuery,
} from "@/lib/contact-messages/messages";

/**
 * Status tabs (links: all, unread, read) and a GET search form (name, e-mail or mobile), like
 * the bookings and banners pages. Everything lives in the URL, so the list renders on the server.
 */
export function MessagesFilters({ query }: { query: Pick<MessagesQuery, "q" | "status"> }) {
  const t = useTranslations("admin.contactMessages");
  const locale = useLocale();
  const tabs: (MessageStatus | null)[] = [null, ...MESSAGE_STATUSES];

  return (
    <section
      aria-label={t("filters.label")}
      className="flex flex-col gap-3 sm:flex-row sm:items-center"
    >
      <nav aria-label={t("filters.label")} className="-mx-1 overflow-x-auto px-1">
        <ul className="flex w-max gap-2">
          {tabs.map((status) => {
            const active = query.status === status;
            return (
              <li key={status ?? "all"}>
                <Link
                  href={messagesHref({ q: query.q, status, page: 1 })}
                  aria-current={active ? "page" : undefined}
                  data-status-tab={status ?? "all"}
                  className={cn(
                    "inline-flex h-9 items-center rounded-lg border px-3 text-sm font-medium whitespace-nowrap transition-colors",
                    active
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-card text-foreground hover:bg-accent",
                  )}
                >
                  {status ? t(`filters.${status}`) : t("filters.all")}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <Form
        action={`/${locale}${settingsRoutes.contactMessages}`}
        role="search"
        className="relative flex w-full items-center sm:ms-auto sm:w-[18rem]"
      >
        {query.status ? <input type="hidden" name="status" value={query.status} /> : null}
        <label htmlFor="messages-q" className="sr-only">
          {t("search.label")}
        </label>
        <SearchIcon className="pointer-events-none absolute start-3 size-4 text-muted-foreground" />
        <input
          id="messages-q"
          type="search"
          name="q"
          defaultValue={query.q}
          maxLength={100}
          placeholder={t("search.placeholder")}
          className="h-9 w-full rounded-lg border border-border bg-card ps-9 pe-3 text-xs text-foreground placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        />
        <button type="submit" className="sr-only">
          {t("search.submit")}
        </button>
      </Form>
    </section>
  );
}
