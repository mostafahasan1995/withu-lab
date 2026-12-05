import { cn } from "@withu/ui";
import Form from "next/form";
import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import {
  CheckIcon,
  ChevronDownIcon,
  ColumnsIcon,
} from "@/components/business/contracts/contract-icons";
import { Dropdown } from "@/components/business/contracts/dropdown";
import { ChevronEndIcon, CloseIcon, SearchIcon } from "@/components/business/icons";
import { tones } from "@/components/business/panel";
import { primaryLink } from "@/components/business/properties/parts";
import { Link } from "@/i18n/navigation";
import { pageWindow } from "@/lib/business/query";

/**
 * Pieces shared by the purchases and suppliers lists (designs business-purchases 00-01,
 * business-suppliers 00): page title with breadcrumb, search, columns menu, pages, notices and
 * the error card. Server components: every choice is a link or a form.
 */

const NS = "web.business.purchases.common";

export const menuItem =
  "flex h-9 w-full items-center gap-2 rounded-md px-2.5 text-sm font-medium text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
export const toolButton =
  "h-11 gap-2 rounded-lg border border-border bg-card px-3.5 text-sm font-medium whitespace-nowrap text-foreground hover:bg-accent";
export const toolLink =
  "inline-flex h-11 items-center gap-2 rounded-lg border border-border bg-card px-3.5 text-sm font-bold whitespace-nowrap text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
export const headCell =
  "whitespace-nowrap px-4 py-3.5 text-start text-xs font-medium text-muted-foreground";
export const bodyCell = "whitespace-nowrap px-4 py-4 text-sm text-foreground";

/** Title with its breadcrumb under it; sub pages get a back button and "parent • page". */
export function PageHeader({
  title,
  parent,
}: {
  title: string;
  /** The page above this one (back button and first crumb). */
  parent?: { label: string; href: string };
}) {
  const t = useTranslations(NS);
  return (
    <header className="flex flex-col gap-2">
      <div className="flex items-center gap-3">
        {parent ? (
          <Link
            href={parent.href}
            aria-label={t("back")}
            data-back="true"
            className="flex size-9 shrink-0 items-center justify-center rounded-md border border-border bg-card text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ChevronEndIcon className="size-4 rotate-180 rtl:rotate-0" />
          </Link>
        ) : null}
        <h1 className="text-2xl font-extrabold text-foreground lg:text-3xl">{title}</h1>
      </div>
      <nav aria-label={t("breadcrumb")}>
        <ol className="flex items-center gap-2 text-sm text-muted-foreground">
          {parent ? (
            <>
              <li>
                <Link href={parent.href} className="hover:text-foreground">
                  {parent.label}
                </Link>
              </li>
              <li aria-hidden="true" className="size-1 rounded-full bg-muted-foreground" />
            </>
          ) : null}
          <li aria-current="page">{title}</li>
        </ol>
      </nav>
    </header>
  );
}

/** The list search (GET form back to the list, keeping the hidden columns). */
export function SearchBox({
  id,
  action,
  value,
  hide,
}: {
  id: string;
  /** The list path without locale. */
  action: string;
  value: string | null;
  hide: string[];
}) {
  const t = useTranslations(NS);
  const locale = useLocale();
  return (
    <Form action={`/${locale}${action}`} role="search" className="relative w-full sm:w-80">
      {hide.length ? <input type="hidden" name="hide" value={hide.join(",")} /> : null}
      <label htmlFor={id} className="sr-only">
        {t("search")}
      </label>
      <SearchIcon
        aria-hidden="true"
        className="pointer-events-none absolute start-3 top-1/2 size-5 -translate-y-1/2 text-muted-foreground"
      />
      <input
        id={id}
        type="search"
        name="search"
        maxLength={50}
        defaultValue={value ?? ""}
        placeholder={t("search")}
        className="h-11 w-full rounded-lg border border-border bg-card ps-10 pe-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />
    </Form>
  );
}

/** "الأعمدة": a link per column that shows or hides it. */
export function ColumnsMenu<C extends string>({
  columns,
  hidden,
  label,
  hrefOf,
}: {
  columns: readonly C[];
  hidden: readonly C[];
  label: (column: C) => string;
  /** The list href with this column toggled. */
  hrefOf: (column: C) => string;
}) {
  const t = useTranslations(NS);
  return (
    <Dropdown
      testId="columns"
      summaryClassName={toolButton}
      panelClassName="end-0"
      summary={
        <>
          <ColumnsIcon className="size-5 text-muted-foreground" />
          {t("columns.label")}
          <ChevronDownIcon className="size-4 text-muted-foreground" />
        </>
      }
    >
      <ul className="flex flex-col">
        {columns.map((column) => {
          const shown = !hidden.includes(column);
          return (
            <li key={column}>
              <Link
                href={hrefOf(column)}
                data-column={column}
                data-shown={shown ? "true" : "false"}
                className={menuItem}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "flex size-4 items-center justify-center rounded border",
                    shown ? "border-primary bg-primary text-primary-foreground" : "border-border",
                  )}
                >
                  {shown ? <CheckIcon className="size-3" /> : null}
                </span>
                <span className="whitespace-nowrap">{label(column)}</span>
                <span className="sr-only">{shown ? t("columns.shown") : t("columns.hidden")}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </Dropdown>
  );
}

const pageButton =
  "inline-flex size-8 items-center justify-center rounded-md border text-sm font-medium";

/** "Showing 4 of 4 …" and the page links (always shown, like the design). */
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
  const t = useTranslations(NS);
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
      <p className="text-xs text-muted-foreground" data-shown-count>
        {shown}
      </p>
      <nav aria-label={t("pagination.label")} className="flex items-center gap-1">
        {edge(page - 1, t("pagination.previous"), page <= 1, true)}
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
                  aria-label={t("pagination.page", { page: n })}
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
        {edge(page + 1, t("pagination.next"), page >= lastPage, false)}
      </nav>
    </div>
  );
}

/** Note after a write (`?notice=`), with a link that hides it. */
export function NoticeBar({
  notice,
  text,
  failed,
  closeHref,
}: {
  notice: string;
  text: string;
  failed: boolean;
  closeHref: string;
}) {
  const t = useTranslations(NS);
  return (
    <div
      role={failed ? "alert" : "status"}
      data-notice={notice}
      className={cn(
        "flex items-center justify-between gap-3 rounded-xl px-4 py-3 text-sm font-medium",
        failed ? tones.danger : tones.success,
      )}
    >
      <p>{text}</p>
      <Link
        href={closeHref}
        scroll={false}
        aria-label={t("closeNotice")}
        className="flex size-7 shrink-0 items-center justify-center rounded-md hover:bg-card/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <CloseIcon className="size-4" />
      </Link>
    </div>
  );
}

/** The backend failed: say so and offer the same URL again. */
export function ErrorCard({ title, retryHref }: { title: string; retryHref: string }) {
  const t = useTranslations(NS);
  return (
    <section
      role="alert"
      data-state="error"
      className="flex flex-col items-center gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-6 py-16 text-center"
    >
      <p className="font-bold text-destructive">{title}</p>
      <p className="text-sm text-muted-foreground">{t("error.body")}</p>
      <Link href={retryHref} className={cn(primaryLink, "mt-2")}>
        {t("error.retry")}
      </Link>
    </section>
  );
}

/** An empty list: an icon, a title, a line and one action. */
export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon: ReactNode;
  title: string;
  body: string;
  action: ReactNode;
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
