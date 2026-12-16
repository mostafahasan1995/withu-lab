import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { accountRoutes } from "@/lib/account/routes";

/** The result pages' "not found" (another user's or an unknown booking) and error states. */
export function ResultMissing({ state }: { state: "not_found" | "error" }) {
  const t = useTranslations("web.bookingResult");
  const key = state === "error" ? "error" : "notFound";
  return (
    <section
      role="alert"
      data-state={state}
      className="mx-auto flex w-full max-w-[51.5rem] flex-col items-center gap-3 rounded-2xl border border-destructive/30 bg-destructive/5 px-6 py-16 text-center"
    >
      <h1 className="text-xl font-bold text-destructive">{t(`${key}.title`)}</h1>
      <p className="text-sm text-muted-foreground">{t(`${key}.body`)}</p>
      <Link
        href={accountRoutes.bookings}
        className="mt-3 inline-flex h-11 items-center rounded-lg bg-primary px-5 text-sm font-bold text-primary-foreground hover:bg-primary/90"
      >
        {state === "error" ? t("myBookings") : t("notFound.back")}
      </Link>
    </section>
  );
}
