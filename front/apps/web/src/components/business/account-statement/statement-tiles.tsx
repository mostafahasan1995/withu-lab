import { useTranslations } from "next-intl";
import { WalletIcon, type IconComponent } from "@/components/business/icons";
import { IconTile, type Tone } from "@/components/business/panel";
import { BankIcon, ChartIcon, ReceiptIcon } from "@/components/business/shell/nav-icons";
import { formatAmount, type StatementSums } from "@/lib/business/account-statement";

const NS = "web.business.accountStatement";

/** The four summary tiles, in the design's order (right→left in RTL). Each key is a sum. */
const tiles: { key: keyof StatementSums; icon: IconComponent; tone: Tone }[] = [
  { key: "commissionTax", icon: ReceiptIcon, tone: "info" },
  { key: "receivedForOwner", icon: BankIcon, tone: "success" },
  { key: "net", icon: WalletIcon, tone: "primary" },
  { key: "totalBookings", icon: ChartIcon, tone: "attention" },
];

/** The four big-amount tiles across the top of the account statement (design A15). */
export function StatementTiles({ sums }: { sums: StatementSums }) {
  const t = useTranslations(NS);
  const currency = useTranslations("web.business")("currency");
  return (
    <section
      aria-label={t("tiles.label")}
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
    >
      {tiles.map(({ key, icon, tone }) => (
        <article
          key={key}
          data-tile={key}
          className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5 shadow-sm"
        >
          <div className="flex items-start justify-between gap-3">
            <h3 className="text-sm font-medium text-foreground">{t(`tiles.${key}`)}</h3>
            <IconTile icon={icon} tone={tone} />
          </div>
          <p className="flex items-baseline gap-2">
            <span
              dir="ltr"
              className="text-2xl font-extrabold tracking-tight text-foreground lg:text-3xl"
            >
              {formatAmount(sums[key])}
            </span>
            <span className="text-xs font-medium text-muted-foreground">{currency}</span>
          </p>
        </article>
      ))}
    </section>
  );
}
