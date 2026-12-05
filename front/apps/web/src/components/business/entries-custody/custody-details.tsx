import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { UserIcon } from "@/components/business/bookings/booking-icons";
import { primaryLink } from "@/components/business/properties/parts";
import { CustodyIcon } from "@/components/business/shell/nav-icons";
import { Link } from "@/i18n/navigation";
import { ecRoutes } from "@/lib/business/entries-custody";
import type { CustodyResult } from "@/lib/business/entries-custody-data";
import type { CustodyDetails } from "@/lib/business/entries-custody-rows";
import { EcSubPageHeader } from "./list-parts";

const amountFormat = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const chip =
  "inline-flex min-h-8 items-center rounded-md border border-border bg-muted px-2.5 text-xs font-bold text-foreground";

/** Title with the back button and the breadcrumb "العهدة • تفاصيل العهدة" (design 03). */
function DetailsHeader() {
  const t = useTranslations("web.business.entriesCustody.custody.details");
  return <EcSubPageHeader kind="custody" title={t("title")} />;
}

function Card({
  title,
  icon,
  children,
  className,
  testId,
}: {
  title: string;
  icon: ReactNode;
  children: ReactNode;
  className?: string;
  testId: string;
}) {
  return (
    <section
      data-card={testId}
      className={cn(
        "flex min-w-0 flex-col rounded-xl border border-border bg-card text-card-foreground shadow-sm",
        className,
      )}
    >
      <h2 className="flex items-center gap-2 border-b border-border px-5 py-4 text-base font-bold text-foreground">
        <span className="text-primary">{icon}</span>
        {title}
      </h2>
      {children}
    </section>
  );
}

/** A label above its value chip (the custody information card). */
function Fact({ label, value, name }: { label: string; value: ReactNode; name: string }) {
  return (
    <div className="flex flex-col items-start gap-2 px-5 py-4" data-fact={name}>
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className={chip}>{value}</span>
    </div>
  );
}

/**
 * The page of one custody (design business-custody 03): custody information (receiving place,
 * date, cash?, HR employee?) and employee information (name, job title, mobile, gender). The
 * amount of a cash custody and the items card are shown too (not in the design).
 */
export function CustodyDetailsView({ custody }: { custody: CustodyDetails }) {
  const t = useTranslations("web.business.entriesCustody");
  const yesNo = (value: boolean) => t(value ? "common.yes" : "common.no");
  const dash = (value: string | null) => value ?? "-";
  const gender =
    custody.gender === "male" || custody.gender === "female"
      ? t(`custody.details.genders.${custody.gender}`)
      : dash(custody.gender);

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6" data-custody-details={custody.id}>
      <DetailsHeader />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card
          testId="info"
          title={t("custody.details.info")}
          icon={<CustodyIcon className="size-5" />}
          className="lg:col-span-2"
        >
          <div className="grid grid-cols-1 divide-y divide-border sm:grid-cols-2 sm:divide-y-0">
            <Fact name="place" label={t("custody.details.place")} value={dash(custody.place)} />
            <Fact
              name="date"
              label={t("custody.details.date")}
              value={<span dir="ltr">{dash(custody.date)}</span>}
            />
            <Fact name="cash" label={t("custody.details.cash")} value={yesNo(custody.cash)} />
            <Fact name="isHr" label={t("custody.details.isHr")} value={yesNo(custody.isHr)} />
            {custody.cash ? (
              <Fact
                name="amount"
                label={t("custody.details.amount")}
                value={
                  <span dir="ltr">
                    {custody.amount === null
                      ? "-"
                      : `${amountFormat.format(custody.amount)} ${t("common.currency")}`}
                  </span>
                }
              />
            ) : null}
          </div>
        </Card>

        <Card
          testId="employee"
          title={t("custody.details.employee")}
          icon={<UserIcon className="size-5" />}
        >
          <div className="flex items-center gap-3 border-b border-border px-5 py-4">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-accent text-primary">
              <UserIcon className="size-5" />
            </span>
            <div className="flex min-w-0 flex-col gap-1">
              <p className="truncate text-lg font-bold text-foreground" data-employee-name>
                {dash(custody.employeeName)}
              </p>
              <p className="text-xs text-muted-foreground">
                {t("custody.details.jobTitle")}{" "}
                <span className="font-bold text-foreground">{dash(custody.jobTitle)}</span>
              </p>
            </div>
          </div>
          <dl className="grid grid-cols-2 gap-4 px-5 py-4">
            <div className="flex flex-col gap-1">
              <dt className="text-xs text-muted-foreground">{t("custody.details.phone")}</dt>
              <dd className="text-sm font-bold text-foreground" dir="ltr" data-employee-phone>
                {dash(custody.phone)}
              </dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="text-xs text-muted-foreground">{t("custody.details.gender")}</dt>
              <dd className="text-sm font-bold text-foreground" data-employee-gender>
                {gender}
              </dd>
            </div>
          </dl>
        </Card>
      </div>

      <Card
        testId="items"
        title={t("custody.details.items")}
        icon={<CustodyIcon className="size-5" />}
      >
        {custody.items.length === 0 ? (
          <p className="px-5 py-6 text-sm text-muted-foreground">{t("custody.details.noItems")}</p>
        ) : (
          <ol className="grid grid-cols-1 gap-3 p-5 md:grid-cols-2">
            {custody.items.map((item, index) => (
              <li
                key={index}
                data-item={index + 1}
                className="flex flex-col gap-3 rounded-xl border border-border bg-muted p-4"
              >
                <span className="text-sm font-bold text-foreground">
                  {t("custody.form.item", { n: index + 1 })}
                </span>
                <dl className="grid grid-cols-2 gap-3 text-sm">
                  {(
                    [
                      ["itemTitle", item.title],
                      ["quantity", item.quantity === null ? null : String(item.quantity)],
                      ["description", item.description],
                      ["notes", item.notes],
                    ] as const
                  ).map(([key, value]) => (
                    <div key={key} className="flex min-w-0 flex-col gap-1">
                      <dt className="text-xs text-muted-foreground">{t(`custody.form.${key}`)}</dt>
                      <dd className="break-words font-bold text-foreground">{dash(value)}</dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
          </ol>
        )}
      </Card>
    </div>
  );
}

/** A custody that cannot be shown: not found (or another owner's) or the backend failed. */
export function CustodyMissing({ state }: { state: Exclude<CustodyResult["state"], "ok"> }) {
  const t = useTranslations("web.business.entriesCustody");
  const failed = state === "error";
  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6">
      <DetailsHeader />
      <section
        role={failed ? "alert" : undefined}
        data-state={state}
        className={cn(
          "flex flex-col items-center gap-3 rounded-xl border px-6 py-16 text-center",
          failed ? "border-destructive/30 bg-destructive/5" : "border-border bg-card",
        )}
      >
        <p className={cn("font-bold", failed ? "text-destructive" : "text-foreground")}>
          {t(failed ? "custody.details.error" : "custody.details.notFound")}
        </p>
        {failed ? <p className="text-sm text-muted-foreground">{t("common.error.body")}</p> : null}
        <Link href={ecRoutes.custody} className={cn(primaryLink, "mt-2")}>
          {t("common.back")}
        </Link>
      </section>
    </div>
  );
}
