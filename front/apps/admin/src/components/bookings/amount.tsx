import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import type { HTMLAttributes } from "react";
import { amountText } from "@/lib/bookings/format";

/** `200 SAR` as the design draws it: the number in bold, the currency smaller after it. */
export function Amount({
  value,
  className,
  ...props
}: { value: number | null } & HTMLAttributes<HTMLSpanElement>) {
  const currency = useTranslations("admin.bookings")("currency");
  if (value === null) return <span className={className}>-</span>;
  return (
    <span
      dir="ltr"
      className={cn("inline-flex items-baseline gap-1 font-extrabold text-foreground", className)}
      {...props}
    >
      {amountText(value)}
      <span className="text-[0.7em] font-bold">{currency}</span>
    </span>
  );
}
