"use client";

import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import { siteContainer } from "@/components/site/container";
import { routes } from "@/components/site/nav";
import { Link } from "@/i18n/navigation";

/**
 * A stay that does not exist or is not public (not accepted, deleted, incomplete).
 * A client component: Next renders this boundary on every request of the segment, and a server
 * `getTranslations` here would read the request locale before the layout sets it.
 */
export default function StayNotFound() {
  const t = useTranslations("web.stay.notFound");
  return (
    <main className={cn(siteContainer, "flex-1 py-20")}>
      <section
        data-state="not-found"
        className="flex flex-col items-center gap-3 rounded-2xl border border-border bg-card px-6 py-16 text-center"
      >
        <h1 className="text-2xl font-bold">{t("title")}</h1>
        <p className="text-sm text-muted-foreground">{t("body")}</p>
        <Link
          href={routes.stays}
          className="mt-3 inline-flex h-11 items-center rounded-lg bg-primary px-5 text-sm font-bold text-primary-foreground hover:bg-primary/90"
        >
          {t("back")}
        </Link>
      </section>
    </main>
  );
}
