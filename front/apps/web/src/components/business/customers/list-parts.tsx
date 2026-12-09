import { cn } from "@withu/ui";
import Form from "next/form";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import {
  CheckIcon,
  ChevronDownIcon,
  ColumnsIcon,
} from "@/components/business/contracts/contract-icons";
import { Dropdown } from "@/components/business/contracts/dropdown";
import { ChevronEndIcon, SearchIcon } from "@/components/business/icons";
import { tones } from "@/components/business/panel";
import { primaryLink } from "@/components/business/properties/parts";
import { Link } from "@/i18n/navigation";
import { pageWindow } from "@/lib/business/query";

/**
 * List chrome shared by the customers and reviews pages (designs business-customers 04 and
 * business-reviews 01): title and breadcrumb, search box, "Columns" menu, the card with its
 * count, the pages, and the empty / error / notice states. Server components: every choice is
 * a link or a form, so they work without JavaScript. Labels come from
 * `web.business.pricing.common` (the same wording as the other lists).
 */

export const menuItem =
  "flex h-9 w-full items-center gap-2 rounded-md px-2.5 text-sm font-medium text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
export const toolButton =
  "h-11 gap-2 rounded-lg border border-border bg-card px-3.5 text-sm font-medium whitespace-nowrap text-foreground hover:bg-accent";

/** Title and breadcrumb ("Reviews • Unit reviews"); a crumb with an href is a link. */
export function ListHeader({
  title,
  crumbs,
  back,
}: {
  title: string;
  crumbs: { label: string; href?: string }[];
  /** The back link after the title (details pages; the design's arrow box). */
  back?: { href: string; label: string };
}) {
  const t = useTranslations("web.business.pricing.common");
  return (
    <header className="flex flex-col gap-2">
      <div className="flex items-center gap-3">
        <h1 className="text-2xl font-extrabold text-foreground lg:text-3xl">{title}</h1>
        {back ? (
          <Link
            href={back.href}
            aria-label={back.label}
            className="inline-flex size-9 shrink-0 items-center justify-center rounded-md border border-border bg-card text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ChevronEndIcon className="size-4 rtl:rotate-180" />
          </Link>
        ) : null}
      </div>
      <nav aria-label={t("breadcrumb")}>
        <ol className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          {crumbs.map((crumb, i) => (
            <li key={crumb.label} className="flex items-center gap-2">
              {i > 0 ? (
                <span aria-hidden="true" className="size-1 rounded-full bg-muted-foreground" />
              ) : null}
              {crumb.href ? (
                <Link href={crumb.href} className="hover:text-foreground">
                  {crumb.label}
                </Link>
              ) : (
                <span aria-current={i === crumbs.length - 1 ? "page" : undefined}>
                  {crumb.label}
                </span>
              )}
            </li>
          ))}
        </ol>
      </nav>
    </header>
  );
}

/** The search box: a GET form to the list (other filters ride along as hidden fields). */
export function ListSearch({
  action,
  id,
  name,
  value,
  label,
  maxLength,
  keep,
}: {
  /** The list URL with the locale. */
  action: string;
  id: string;
  name: string;
  value: string | null;
  label: string;
  maxLength: number;
  keep: Record<string, string>;
}) {
  return (
    <Form action={action} role="search" className="relative w-full sm:w-80">
      {Object.entries(keep).map(([key, v]) => (
        <input key={key} type="hidden" name={key} value={v} />
      ))}
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <SearchIcon
        aria-hidden="true"
        className="pointer-events-none absolute start-3 top-1/2 size-5 -translate-y-1/2 text-muted-foreground"
      />
      <input
        id={id}
        type="search"
        name={name}
        maxLength={maxLength}
        defaultValue={value ?? ""}
        placeholder={label}
        className="h-11 w-full rounded-lg border border-border bg-card ps-10 pe-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />
    </Form>
  );
}

/** "Columns": each column is a link that shows or hides it. */
export function ColumnsMenu({
  columns,
}: {
  columns: { key: string; label: string; shown: boolean; href: string }[];
}) {
  const t = useTranslations("web.business.pricing.common.columns");
  return (
    <Dropdown
      testId="columns"
      summaryClassName={toolButton}
      panelClassName="end-0"
      summary={
        <>
          <ColumnsIcon className="size-5 text-muted-foreground" />
          {t("label")}
          <ChevronDownIcon className="size-4 text-muted-foreground" />
        </>
      }
    >
      <ul className="flex flex-col">
        {columns.map((column) => (
          <li key={column.key}>
            <Link
              href={column.href}
              data-column={column.key}
              data-shown={column.shown ? "true" : "false"}
              className={menuItem}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "flex size-4 items-center justify-center rounded border",
                  column.shown
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border",
                )}
              >
                {column.shown ? <CheckIcon className="size-3" /> : null}
              </span>
              {column.label}
              <span className="sr-only">{column.shown ? t("shown") : t("hidden")}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Dropdown>
  );
}

/** The list card: title and count, the body, and an optional footer. */
export function ListCard({
  id,
  title,
  count,
  children,
  footer,
}: {
  id: string;
  title: string;
  count: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <section
      aria-labelledby={`${id}-title`}
      data-list={id}
      className="rounded-xl border border-border bg-card text-card-foreground shadow-sm"
    >
      <header className="flex items-center justify-between gap-3 border-b border-border px-5 py-4 lg:px-6">
        <h2 id={`${id}-title`} className="text-base font-bold text-foreground">
          {title}
        </h2>
        <span className="text-xs text-muted-foreground" data-list-total>
          {count}
        </span>
      </header>
      {children}
      {footer}
    </section>
  );
}

const pageButton =
  "inline-flex size-8 items-center justify-center rounded-md border text-sm font-medium";

/** "Showing 4 of 4 customers" and the page links (always shown, like the designs). */
export function Pager({
  page,
  lastPage,
  shown,
  hrefOf,
}: {
  page: number;
  lastPage: number;
  shown: string;
  hrefOf: (page: number) => string;
}) {
  const t = useTranslations("web.business.pricing.common.pagination");
  const edge = (target: number, label: string, disabled: boolean, flip: boolean) => {
    const icon = (
      <ChevronEndIcon
        className={cn("size-4", flip ? "rotate-180 rtl:rotate-0" : "rtl:rotate-180")}
      />
    );
    return disabled ? (
      <span
        aria-disabled="true"
        aria-label={label}
        className={cn(pageButton, "border-border text-muted-foreground opacity-50")}
      >
        {icon}
      </span>
    ) : (
      <Link
        href={hrefOf(target)}
        aria-label={label}
        className={cn(pageButton, "border-border text-foreground hover:bg-accent")}
      >
        {icon}
      </Link>
    );
  };
  return (
    <div className="flex flex-col items-center gap-3 border-t border-border px-5 py-4 sm:flex-row sm:justify-between lg:px-6">
      <p className="text-xs text-muted-foreground" data-list-shown>
        {shown}
      </p>
      <nav aria-label={t("label")} className="flex items-center gap-1">
        {edge(page - 1, t("previous"), page <= 1, true)}
        <ol className="flex items-center gap-1">
          {pageWindow(page, lastPage).map((n, i) =>
            n === null ? (
              <li
                key={`gap-${i}`}
                aria-hidden="true"
                className="px-1 text-sm text-muted-foreground"
              >
                …
              </li>
            ) : (
              <li key={n}>
                <Link
                  href={hrefOf(n)}
                  aria-label={t("page", { page: n })}
                  aria-current={n === page ? "page" : undefined}
                  className={cn(
                    pageButton,
                    n === page
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border text-foreground hover:bg-accent",
                  )}
                >
                  {n}
                </Link>
              </li>
            ),
          )}
        </ol>
        {edge(page + 1, t("next"), page >= lastPage, false)}
      </nav>
    </div>
  );
}

/** No row to list: a note, and a clear-search link or the add button. */
export function ListEmpty({
  icon,
  title,
  body,
  action,
}: {
  icon: ReactNode;
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div data-state="empty" className="flex flex-col items-center gap-3 px-6 py-14 text-center">
      <span className="flex size-12 items-center justify-center rounded-lg bg-accent text-primary">
        {icon}
      </span>
      <p className="font-bold text-foreground">{title}</p>
      <p className="max-w-md text-sm text-muted-foreground">{body}</p>
      {action}
    </div>
  );
}

/** The backend failed: say so and offer the same URL again. */
export function ListError({ title, retryHref }: { title: string; retryHref: string }) {
  const t = useTranslations("web.business.pricing.common.error");
  return (
    <section
      role="alert"
      data-state="error"
      className="flex flex-col items-center gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-6 py-16 text-center"
    >
      <p className="font-bold text-destructive">{title}</p>
      <p className="text-sm text-muted-foreground">{t("body")}</p>
      <Link href={retryHref} className={cn(primaryLink, "mt-2")}>
        {t("retry")}
      </Link>
    </section>
  );
}

/** Note after a write (`?notice=`). */
export function NoticeBanner({
  notice,
  failed,
  text,
}: {
  notice: string;
  failed: boolean;
  text: string;
}) {
  return (
    <p
      role={failed ? "alert" : "status"}
      data-notice={notice}
      className={cn(
        "rounded-xl px-4 py-3 text-sm font-medium",
        failed ? tones.danger : tones.success,
      )}
    >
      {text}
    </p>
  );
}

/** Head and body cells of the list tables. */
export const headCell =
  "whitespace-nowrap px-4 py-3.5 text-start text-xs font-medium text-muted-foreground";
export const bodyCell = "whitespace-nowrap px-4 py-4 text-sm text-muted-foreground";

/** `#12`, or "-" without a number. */
export function NumberCell({ number }: { number: string | null }) {
  return (
    <span dir="ltr" className="font-bold text-primary">
      {number ? `#${number}` : "-"}
    </span>
  );
}
