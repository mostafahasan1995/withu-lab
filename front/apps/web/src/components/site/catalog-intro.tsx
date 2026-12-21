import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { ChevronEndIcon, StarFourIcon } from "@/components/site/icons";
import { routes } from "@/components/site/nav";
import { Link } from "@/i18n/navigation";

/**
 * Top of a catalogue page (stays, experiences): breadcrumb, headline, subtitle, the side badge and
 * the search bar. Texts come from `namespace` (breadcrumb.*, title, subtitle, badgeTitle, badgeBody).
 */
export async function CatalogIntro({
  namespace,
  search,
}: {
  namespace: "web.stays" | "web.experiences";
  search: ReactNode;
}) {
  const t = await getTranslations(namespace);

  return (
    <div className="pt-8 md:pt-[3.25rem]">
      <nav aria-label={t("breadcrumb.label")}>
        <ol className="flex items-center gap-2.5 text-sm font-bold text-muted-foreground">
          <li>
            <Link href={routes.home} className="transition-colors hover:text-primary">
              {t("breadcrumb.home")}
            </Link>
          </li>
          <li aria-hidden="true">
            <ChevronEndIcon className="size-3.5" strokeWidth={2} />
          </li>
          <li aria-current="page">{t("breadcrumb.all")}</li>
        </ol>
      </nav>

      <div className="mt-4 flex flex-col gap-6 lg:mt-5 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h1 className="text-[2rem] leading-tight font-extrabold text-foreground md:text-[2.75rem] md:leading-[1.3]">
            {t.rich("title", { hl: (chunks) => <span className="text-primary">{chunks}</span> })}
          </h1>
          <p className="mt-3 text-sm leading-7 text-muted-foreground md:text-[1.0625rem]">
            {t("subtitle")}
          </p>
        </div>
        <div className="hidden shrink-0 items-center gap-4 rounded-[1.125rem] border border-border bg-card py-4 ps-5 pe-7 lg:mt-6 lg:flex">
          <StarFourIcon className="size-6 text-highlight" strokeWidth={1.75} />
          <div>
            <p className="text-sm font-bold">{t("badgeTitle")}</p>
            <p className="mt-1 text-xs text-muted-foreground">{t("badgeBody")}</p>
          </div>
        </div>
      </div>

      <div className="mt-6 max-w-[63.4375rem] md:mt-[1.875rem]">{search}</div>
    </div>
  );
}
