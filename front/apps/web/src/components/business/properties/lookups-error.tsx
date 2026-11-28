import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { primaryLink } from "./parts";

/** The unit form needs its lookups; without them it is not shown (saving would drop amenities). */
export function LookupsError({ retryHref }: { retryHref: string }) {
  const t = useTranslations("web.business.properties.form.lookupsError");
  return (
    <section
      role="alert"
      data-state="error"
      className="flex flex-col items-center gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-6 py-16 text-center"
    >
      <p className="font-bold text-destructive">{t("title")}</p>
      <p className="max-w-md text-sm text-muted-foreground">{t("body")}</p>
      <Link href={retryHref} className={cn(primaryLink, "mt-2")}>
        {t("retry")}
      </Link>
    </section>
  );
}
