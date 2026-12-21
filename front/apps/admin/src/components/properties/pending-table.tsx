import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import { Panel } from "@/components/dashboard/panel";
import { ArrowEndIcon, BuildingIcon } from "@/components/icons";
import { Link } from "@/i18n/navigation";
import { formatDay } from "@/lib/dashboard/format";
import { propertiesHref, type PendingList, type PendingUnit } from "@/lib/properties/units";

/** Cover of a unit, or a building icon without one. */
export function UnitThumb({ unit, size = "sm" }: { unit: PendingUnit; size?: "sm" | "lg" }) {
  const box = size === "sm" ? "size-10" : "size-14";
  return unit.cover ? (
    // eslint-disable-next-line @next/next/no-img-element -- same-origin /media URL
    <img src={unit.cover} alt="" className={cn(box, "shrink-0 rounded-md object-cover")} />
  ) : (
    <span
      aria-hidden="true"
      className={cn(
        box,
        "flex shrink-0 items-center justify-center rounded-md bg-accent text-primary",
      )}
    >
      <BuildingIcon className="size-5" />
    </span>
  );
}

type Props = { list: PendingList; selected: string | null };

/**
 * Units waiting for approval: a table from md up, a list on phones. "عرض" opens the details
 * dialog (`?unit=`), where the admin approves or refuses.
 */
export function PendingTable({ list, selected }: Props) {
  const t = useTranslations("admin.properties");
  const head = "whitespace-nowrap px-3 py-3 text-start text-xs font-medium text-muted-foreground";
  const cell = "px-3 py-3 text-xs text-muted-foreground";
  const open = (u: PendingUnit) => propertiesHref({ page: list.page, unit: u.id });

  return (
    <Panel
      aria-labelledby="pending-results"
      className="flex flex-col gap-0 px-0 py-0 lg:px-0 lg:py-0"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 lg:px-6">
        <h2 id="pending-results" className="text-sm font-bold text-foreground">
          {t("results", { count: list.total })}
        </h2>
      </div>

      <ul className="flex flex-col border-t border-border md:hidden">
        {list.rows.map((u) => (
          <li
            key={u.id}
            data-unit={u.id}
            className={cn(
              "border-b border-border last:border-b-0",
              selected === u.id && "bg-accent",
            )}
          >
            <Link
              href={open(u)}
              scroll={false}
              aria-label={t("view", { name: u.title })}
              className="flex items-center gap-3 px-5 py-4"
            >
              <UnitThumb unit={u} />
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="truncate text-sm font-bold text-foreground">{u.title}</span>
                <span className="truncate text-xs text-muted-foreground">
                  {[u.property, u.city].filter(Boolean).join(" · ") || "-"}
                </span>
                <span className="truncate text-[0.6875rem] text-muted-foreground">
                  {u.owner ?? "-"} · {formatDay(u.createdAt)}
                </span>
              </span>
              <ArrowEndIcon className="size-4 shrink-0 text-muted-foreground rtl:rotate-180" />
            </Link>
          </li>
        ))}
      </ul>

      <div className="hidden overflow-x-auto md:block">
        <table className="w-full border-collapse">
          <thead className="border-y border-border">
            <tr>
              <th scope="col" className={cn(head, "ps-5 lg:ps-6")}>
                {t("columns.unit")}
              </th>
              <th scope="col" className={head}>
                {t("columns.property")}
              </th>
              <th scope="col" className={head}>
                {t("columns.owner")}
              </th>
              <th scope="col" className={head}>
                {t("columns.city")}
              </th>
              <th scope="col" className={head}>
                {t("columns.createdAt")}
              </th>
              <th scope="col" className={cn(head, "pe-5 lg:pe-6")}>
                <span className="sr-only">{t("columns.actions")}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {list.rows.map((u) => (
              <tr
                key={u.id}
                data-unit={u.id}
                data-selected={selected === u.id ? "true" : undefined}
                className={cn(
                  "relative border-b border-border transition-colors last:border-b-0 hover:bg-muted",
                  selected === u.id && "bg-accent hover:bg-accent",
                )}
              >
                <td className={cn(cell, "ps-5 lg:ps-6")}>
                  <div className="flex items-center gap-3">
                    <UnitThumb unit={u} />
                    <span className="flex min-w-0 flex-col">
                      {/* The link covers the whole row (after:inset-0), so a click anywhere opens it. */}
                      <Link
                        href={open(u)}
                        scroll={false}
                        className="truncate text-sm font-bold text-foreground after:absolute after:inset-0 focus-visible:outline-none"
                      >
                        {u.title}
                      </Link>
                      {u.code ? (
                        <span className="text-[0.6875rem] text-muted-foreground" dir="ltr">
                          #{u.code}
                        </span>
                      ) : null}
                    </span>
                  </div>
                </td>
                <td className={cn(cell, "text-foreground")}>{u.property ?? "-"}</td>
                <td className={cell}>{u.owner ?? "-"}</td>
                <td className={cell}>{u.city ?? "-"}</td>
                <td className={cn(cell, "whitespace-nowrap")}>{formatDay(u.createdAt)}</td>
                <td className={cn(cell, "pe-5 text-end lg:pe-6")}>
                  <Link
                    href={open(u)}
                    scroll={false}
                    aria-label={t("view", { name: u.title })}
                    data-action="view"
                    className="relative z-10 inline-flex h-9 items-center gap-2 rounded-md border border-border bg-card px-3 text-xs font-bold text-foreground hover:bg-accent"
                  >
                    {t("review")}
                    <ArrowEndIcon className="size-4 rtl:rotate-180" />
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <PendingPagination list={list} />
    </Panel>
  );
}

const pageButton =
  "inline-flex h-9 min-w-9 items-center justify-center rounded-md border px-3 text-sm font-medium";

function PendingPagination({ list }: { list: PendingList }) {
  const t = useTranslations("admin.properties.pagination");
  if (list.lastPage <= 1) return null;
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
        href={propertiesHref({ page })}
        className={cn(pageButton, "border-border text-foreground hover:bg-accent")}
      >
        {text}
      </Link>
    );
  return (
    <nav
      aria-label={t("label")}
      className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-5 py-4 lg:px-6"
    >
      {edge(list.page - 1, t("previous"), list.page <= 1)}
      <span className="text-sm text-muted-foreground">
        {t("page", { page: list.page, pages: list.lastPage })}
      </span>
      {edge(list.page + 1, t("next"), list.page >= list.lastPage)}
    </nav>
  );
}

/** No unit is waiting: a short note. */
export function PendingEmpty() {
  const t = useTranslations("admin.properties.empty");
  return (
    <section
      data-state="empty"
      className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border bg-card px-6 py-16 text-center"
    >
      <span className="flex size-12 items-center justify-center rounded-lg bg-accent text-primary">
        <BuildingIcon className="size-6" />
      </span>
      <p className="font-bold text-foreground">{t("title")}</p>
      <p className="text-sm text-muted-foreground">{t("body")}</p>
    </section>
  );
}

/** The backend failed: say so and offer the same page again. */
export function PendingError({ page }: { page: number }) {
  const t = useTranslations("admin.properties.error");
  return (
    <section
      role="alert"
      data-state="error"
      className="flex flex-col items-center gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-6 py-16 text-center"
    >
      <p className="font-bold text-destructive">{t("title")}</p>
      <p className="text-sm text-muted-foreground">{t("body")}</p>
      <Link
        href={propertiesHref({ page })}
        className="mt-2 inline-flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-bold text-primary-foreground hover:bg-primary/90"
      >
        {t("retry")}
      </Link>
    </section>
  );
}
