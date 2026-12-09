import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";

/** The backend could not be read: a short note and a retry link. */
export function LoadError({ retryHref }: { retryHref: string }) {
  const t = useTranslations("admin.settings");
  return (
    <section
      role="alert"
      data-load-error="true"
      className="flex flex-col items-center gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-6 py-12 text-center"
    >
      <p className="font-bold text-destructive">{t("loadError")}</p>
      <Link
        href={retryHref}
        className="inline-flex h-10 items-center rounded-lg border border-border bg-card px-4 text-sm font-bold text-foreground hover:bg-accent"
      >
        {t("retry")}
      </Link>
    </section>
  );
}
