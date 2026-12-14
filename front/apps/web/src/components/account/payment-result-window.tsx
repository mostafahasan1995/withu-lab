"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { useRouter } from "@/i18n/navigation";

/**
 * The payment result as a window over My Bookings (designs "حجوزاتي" 03-05: confirming,
 * confirmed, failed), where the provider sends the guest back after "ادفع الآن". It opens by
 * itself; closing it (Escape, a click beside it, "عرض حجوزاتي") leaves the list without the
 * payment in its URL.
 */
export function PaymentResultWindow({
  closeHref,
  labelledBy,
  children,
}: {
  /** My Bookings without the payment (its filters kept). */
  closeHref: string;
  labelledBy: string;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) el.showModal();
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-labelledby={labelledBy}
      data-dialog="payment-result"
      onClose={() => router.replace(closeHref, { scroll: false })}
      // A click on the backdrop (the dialog itself, outside the card) closes it.
      onClick={(event) => {
        if (event.target === dialog.current) dialog.current?.close();
      }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-[51.5rem] overflow-y-auto rounded-3xl bg-transparent p-0 backdrop:bg-scrim/40"
    >
      {children}
    </dialog>
  );
}
