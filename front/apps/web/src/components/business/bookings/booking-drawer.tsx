import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { CloseIcon } from "@/components/business/icons";
import { Link } from "@/i18n/navigation";
import { DrawerKeys } from "./drawer-keys";

export const DRAWER_CLOSE_ID = "booking-drawer-close";

/**
 * Side panel over the page (at the end side: left in Arabic, right in English). Rendered on the
 * server when the URL has `?unit=` on a property page; the backdrop and the close button are
 * links without it. Title and close label default to the "drawer" texts of the bookings page.
 */
export function DrawerFrame({
  closeHref,
  children,
  kind = "booking",
  title,
  closeLabel,
}: {
  closeHref: string;
  children: ReactNode;
  kind?: string;
  title?: string;
  closeLabel?: string;
}) {
  const t = useTranslations("web.business.bookings.drawer");
  return (
    <div className="fixed inset-0 z-50" data-drawer={kind}>
      <Link
        href={closeHref}
        scroll={false}
        tabIndex={-1}
        aria-hidden="true"
        className="absolute inset-0 bg-scrim/40"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="booking-drawer-title"
        className="absolute inset-y-0 end-0 flex w-full max-w-md flex-col overflow-hidden bg-card text-card-foreground shadow-xl sm:w-[90%]"
      >
        <header className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
          <h2 id="booking-drawer-title" className="text-lg font-bold text-foreground">
            {title ?? t("title")}
          </h2>
          <Link
            id={DRAWER_CLOSE_ID}
            href={closeHref}
            scroll={false}
            aria-label={closeLabel ?? t("close")}
            className="flex size-9 items-center justify-center rounded-md text-muted-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <CloseIcon className="size-5" />
          </Link>
        </header>
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-5">{children}</div>
      </aside>
      <DrawerKeys closeHref={closeHref} focusId={DRAWER_CLOSE_ID} />
    </div>
  );
}

/** A titled block of label/value rows in a drawer. */
export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-sm font-bold text-foreground">{title}</h3>
      <dl className="flex flex-col divide-y divide-border rounded-lg border border-border">
        {children}
      </dl>
    </section>
  );
}

export function Item({
  label,
  children,
  ltr,
  strong,
}: {
  label: string;
  children: ReactNode;
  ltr?: boolean;
  strong?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-4 px-4 py-3 text-sm">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd
        dir={ltr ? "ltr" : undefined}
        className={strong ? "text-end font-bold text-foreground" : "text-end text-foreground"}
      >
        {children ?? "-"}
      </dd>
    </div>
  );
}
