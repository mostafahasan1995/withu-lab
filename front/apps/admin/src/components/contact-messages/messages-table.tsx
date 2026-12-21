import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import { Panel, tones } from "@/components/dashboard/panel";
import { TrashIcon } from "@/components/settings/settings-icons";
import { Link } from "@/i18n/navigation";
import { pageWindow } from "@/lib/bookings/query";
import { initialOf } from "@/lib/dashboard/format";
import {
  displayPhone,
  messagesHref,
  receivedAt,
  type ContactMessage,
  type MessagesList,
  type MessagesQuery,
} from "@/lib/contact-messages/messages";

type Filters = Pick<MessagesQuery, "q" | "status" | "page">;

/** «مقروءة» / «غير مقروءة», in the pill style of the bookings status. */
export function ReadPill({ read }: { read: boolean }) {
  const t = useTranslations("admin.contactMessages.status");
  return (
    <span
      data-read={read ? "read" : "unread"}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-bold whitespace-nowrap",
        read ? tones.success : tones.attention,
      )}
    >
      {t(read ? "read" : "unread")}
      <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
    </span>
  );
}

function Avatar({ name }: { name: string }) {
  return (
    <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-accent text-sm font-bold text-primary">
      {initialOf(name)}
    </span>
  );
}

function Received({ at }: { at: string | null }) {
  const when = receivedAt(at);
  if (!when) return <>-</>;
  return (
    <span className="flex flex-col" dir="ltr">
      <span className="text-start rtl:text-end">{when.day}</span>
      <span className="text-start text-[0.6875rem] text-muted-foreground rtl:text-end">
        {when.time}
      </span>
    </span>
  );
}

const iconButton =
  "relative z-10 inline-flex size-9 items-center justify-center rounded-md border border-border bg-card hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

/**
 * The messages table from md up (scrolls sideways if needed), a list on phones, like the
 * bookings page. A row opens the message (`?message=`, which marks it read); unread rows are
 * bold. The trash button asks before deleting (`?delete=`).
 */
export function MessagesTable({ list, filters }: { list: MessagesList; filters: Filters }) {
  const t = useTranslations("admin.contactMessages");
  const head = "px-3 py-3 text-start text-xs font-medium whitespace-nowrap text-muted-foreground";
  const cell = "px-3 py-3 text-xs whitespace-nowrap text-muted-foreground";
  const open = (m: ContactMessage) => messagesHref(filters, { message: m.id });
  const remove = (m: ContactMessage) => messagesHref(filters, { delete: m.id });
  const first = (list.page - 1) * list.perPage + 1;

  return (
    <Panel aria-labelledby="messages-results" className="flex flex-col gap-0 p-0 lg:p-0">
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 lg:px-6">
        <h2 id="messages-results" className="text-sm font-bold text-foreground">
          {t("results", { from: first, to: first + list.rows.length - 1, total: list.total })}
        </h2>
      </div>

      {/* Phones: one block per message instead of the wide table. */}
      <ul className="flex flex-col border-t border-border md:hidden">
        {list.rows.map((m) => (
          <li
            key={m.id}
            data-message={m.id}
            className="flex items-center gap-3 border-b border-border px-5 py-4 last:border-b-0"
          >
            <Link
              href={open(m)}
              scroll={false}
              aria-label={t("view", { name: m.name })}
              className="flex min-w-0 flex-1 items-center gap-3"
            >
              <Avatar name={m.name} />
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span
                  className={cn(
                    "truncate text-sm text-foreground",
                    m.read ? "font-medium" : "font-bold",
                  )}
                >
                  {m.name}
                </span>
                <span className="truncate text-xs text-muted-foreground" dir="ltr">
                  {m.email ?? displayPhone(m.phone) ?? "-"}
                </span>
              </span>
              <ReadPill read={m.read} />
            </Link>
            <Link
              href={remove(m)}
              scroll={false}
              aria-label={t("delete", { name: m.name })}
              data-action="delete"
              className={cn(iconButton, "text-destructive")}
            >
              <TrashIcon className="size-4" />
            </Link>
          </li>
        ))}
      </ul>

      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[50rem] border-collapse">
          <thead className="border-y border-border">
            <tr>
              <th scope="col" className={cn(head, "ps-5 lg:ps-6")}>
                {t("columns.name")}
              </th>
              <th scope="col" className={head}>
                {t("columns.email")}
              </th>
              <th scope="col" className={head}>
                {t("columns.phone")}
              </th>
              <th scope="col" className={head}>
                {t("columns.date")}
              </th>
              <th scope="col" className={head}>
                {t("columns.status")}
              </th>
              <th scope="col" className={cn(head, "pe-5 text-end lg:pe-6")}>
                <span className="sr-only">{t("columns.actions")}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {list.rows.map((m) => (
              <tr
                key={m.id}
                data-message={m.id}
                data-read={m.read ? "read" : "unread"}
                className="relative border-b border-border transition-colors last:border-b-0 hover:bg-muted"
              >
                <td className={cn(cell, "ps-5 lg:ps-6")}>
                  <div className="flex items-center gap-3">
                    <Avatar name={m.name} />
                    {/* The link covers the whole row (after:inset-0), so a click anywhere opens it. */}
                    <Link
                      href={open(m)}
                      scroll={false}
                      aria-label={t("view", { name: m.name })}
                      className={cn(
                        "max-w-[14rem] truncate text-sm text-foreground after:absolute after:inset-0 focus-visible:outline-none",
                        m.read ? "font-medium" : "font-bold",
                      )}
                    >
                      {m.name}
                    </Link>
                  </div>
                </td>
                <td className={cell}>
                  <span dir="ltr">{m.email ?? "-"}</span>
                </td>
                <td className={cell}>
                  <span dir="ltr">{displayPhone(m.phone) ?? "-"}</span>
                </td>
                <td className={cn(cell, "text-foreground")}>
                  <Received at={m.createdAt} />
                </td>
                <td className={cell}>
                  <ReadPill read={m.read} />
                </td>
                <td className={cn(cell, "pe-5 text-end lg:pe-6")}>
                  <Link
                    href={remove(m)}
                    scroll={false}
                    aria-label={t("delete", { name: m.name })}
                    data-action="delete"
                    className={cn(iconButton, "text-destructive")}
                  >
                    <TrashIcon className="size-4" />
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Pagination list={list} filters={filters} />
    </Panel>
  );
}

const pageButton =
  "inline-flex h-9 min-w-9 items-center justify-center rounded-md border px-3 text-sm font-medium";

/** Pages of the list, like the bookings page. */
function Pagination({ list, filters }: { list: MessagesList; filters: Filters }) {
  const t = useTranslations("admin.contactMessages.pagination");
  if (list.lastPage <= 1) return null;
  const go = (page: number) => messagesHref({ ...filters, page });
  const edge = (page: number, text: string, disabled: boolean) =>
    disabled ? (
      <span
        aria-disabled="true"
        className={cn(pageButton, "border-border text-muted-foreground opacity-60")}
      >
        {text}
      </span>
    ) : (
      <Link
        href={go(page)}
        className={cn(pageButton, "border-border text-foreground hover:bg-accent")}
      >
        {text}
      </Link>
    );

  return (
    <nav
      aria-label={t("label")}
      className="flex flex-wrap items-center justify-center gap-2 border-t border-border px-5 py-4 sm:justify-between lg:px-6"
    >
      {edge(list.page - 1, t("previous"), list.page <= 1)}
      <ol className="flex flex-wrap items-center gap-1">
        {pageWindow(list.page, list.lastPage).map((page, i) =>
          page === null ? (
            <li key={`gap-${i}`} aria-hidden="true" className="px-1 text-sm text-muted-foreground">
              …
            </li>
          ) : (
            <li key={page}>
              <Link
                href={go(page)}
                aria-label={t("page", { page })}
                aria-current={page === list.page ? "page" : undefined}
                className={cn(
                  pageButton,
                  page === list.page
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border text-foreground hover:bg-accent",
                )}
              >
                {page}
              </Link>
            </li>
          ),
        )}
      </ol>
      {edge(list.page + 1, t("next"), list.page >= list.lastPage)}
    </nav>
  );
}

/** Nothing to list: a first-time note, or a hint to change the search or the filter. */
export function MessagesEmpty({ filtered, clearHref }: { filtered: boolean; clearHref: string }) {
  const t = useTranslations("admin.contactMessages");
  return (
    <section
      data-state="empty"
      className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border bg-card px-6 py-16 text-center"
    >
      <p className="font-bold text-foreground">
        {filtered ? t("empty.filteredTitle") : t("empty.title")}
      </p>
      <p className="text-sm text-muted-foreground">
        {filtered ? t("empty.filteredBody") : t("empty.body")}
      </p>
      {filtered ? (
        <Link
          href={clearHref}
          className="mt-2 inline-flex h-10 items-center rounded-lg border border-border px-4 text-sm font-medium text-foreground hover:bg-accent"
        >
          {t("filters.clear")}
        </Link>
      ) : null}
    </section>
  );
}
