import { useTranslations } from "next-intl";
import type { StatementFilters, StatementResult } from "@/lib/business/account-statement";
import { StatementCard, StatementError } from "./statement-list";
import { StatementTiles } from "./statement-tiles";
import { StatementToolbar } from "./statement-toolbar";

const NS = "web.business.accountStatement";

const ZERO_SUMS = { commissionTax: 0, receivedForOwner: 0, net: 0, totalBookings: 0 };

/** Body of the account statement page (design A15): title, four tiles, filters + export, table. */
export function StatementView({
  result,
  filters,
}: {
  result: StatementResult;
  filters: StatementFilters;
}) {
  const t = useTranslations(NS);
  const ok = result.state === "ok";
  const sums = ok ? result.sums : ZERO_SUMS;
  const rows = ok ? result.rows : [];
  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-extrabold text-foreground lg:text-3xl">{t("title")}</h1>
        <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
      </header>
      <StatementTiles sums={sums} />
      <StatementToolbar filters={filters} rows={rows} sums={sums} />
      {ok ? (
        <StatementCard rows={rows} sums={sums} filters={filters} />
      ) : (
        <StatementError filters={filters} />
      )}
    </div>
  );
}
