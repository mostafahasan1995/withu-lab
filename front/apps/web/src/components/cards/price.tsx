import { cn } from "@withu/ui";

const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

/** Latin digits in both languages, as in the designs. */
export function formatNumber(value: number): string {
  return number.format(value);
}

/** "SAR 150 / night": currency and amount in the brand colour, the unit muted. */
export function Price({
  amount,
  currency,
  unit,
  className,
  size = "md",
}: {
  amount: number;
  currency: string;
  unit?: string;
  className?: string;
  size?: "md" | "lg";
}) {
  return (
    <span className={cn("inline-flex items-baseline gap-1 whitespace-nowrap", className)}>
      <span className="inline-flex items-baseline gap-1 font-bold text-primary">
        <span className={size === "lg" ? "text-xs" : "text-[0.6875rem]"}>{currency}</span>
        <span className={size === "lg" ? "text-xl" : "text-[1.0625rem]"}>
          {formatNumber(amount)}
        </span>
      </span>
      {unit ? <span className="text-[0.6875rem] text-muted-foreground">/ {unit}</span> : null}
    </span>
  );
}
