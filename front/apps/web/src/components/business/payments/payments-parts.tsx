import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import { tones, type Tone } from "@/components/business/panel";
import type { PaymentStatus } from "@/lib/business/payments-rows";

/** `10.00 SAR`; "-" without an amount (the design always shows two decimals). */
export const riyals = (amount: number | null) =>
  amount === null ? "-" : `${amount.toFixed(2)} SAR`;

const statusTone: Record<PaymentStatus, Tone> = {
  paid: "success",
  partiallyPaid: "attention",
  unpaid: "danger",
};

/** The payment status badge: "مدفوعة بالكامل" (green) / "مدفوع جزئياً" (orange) / "غير مدفوعة". */
export function PaymentStatusPill({
  status,
  dot = false,
}: {
  status: PaymentStatus;
  /** A leading dot, as on the details card. */
  dot?: boolean;
}) {
  const t = useTranslations("web.business.payments.statuses");
  return (
    <span
      data-status={status}
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-bold",
        tones[statusTone[status]],
      )}
    >
      {dot ? <span aria-hidden="true" className="size-1.5 rounded-full bg-current" /> : null}
      {t(status)}
    </span>
  );
}

/** The payment-method label ("تحويل بنكي", "نقداً", …); the raw name when it is not a known one. */
export function MethodLabel({ method }: { method: string | null }) {
  const t = useTranslations("web.business.payments.methods");
  if (!method) return <>-</>;
  const key = method.toLowerCase();
  const known: Record<string, string> = {
    cash: "cash",
    bank: "bank",
    network: "network",
    online: "online",
    transfer: "bank",
  };
  const mapped = known[key];
  return <>{mapped ? t(mapped) : method}</>;
}
