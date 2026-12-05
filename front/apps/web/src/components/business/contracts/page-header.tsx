import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import { ChevronEndIcon } from "@/components/business/icons";
import { primaryLink } from "@/components/business/properties/parts";
import { Link } from "@/i18n/navigation";
import { contractsHref, noContractFilters } from "@/lib/business/contracts";

/**
 * Title of a contracts page with its breadcrumb under it ("Contracts • Add contract"). The
 * form pages also get a back button before the title.
 */
export function ContractPageHeader({ title, current }: { title: string; current?: string }) {
  const t = useTranslations("web.business.contracts");
  const listHref = contractsHref(noContractFilters);
  return (
    <header className="flex flex-col gap-2">
      <div className="flex items-center gap-3">
        {current ? (
          <Link
            href={listHref}
            aria-label={t("back")}
            className="flex size-9 shrink-0 items-center justify-center rounded-md border border-border bg-card text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ChevronEndIcon className="size-4 rotate-180 rtl:rotate-0" />
          </Link>
        ) : null}
        <h1 className="text-2xl font-extrabold text-foreground lg:text-3xl">{title}</h1>
      </div>
      <nav aria-label={t("breadcrumb")}>
        <ol className="flex items-center gap-2 text-sm text-muted-foreground">
          {current ? (
            <>
              <li>
                <Link href={listHref} className="hover:text-foreground">
                  {t("title")}
                </Link>
              </li>
              <li aria-hidden="true" className="size-1 rounded-full bg-muted-foreground" />
              <li aria-current="page">{current}</li>
            </>
          ) : (
            <li aria-current="page">{t("title")}</li>
          )}
        </ol>
      </nav>
    </header>
  );
}

/** The contract to edit cannot be shown: not the owner's (or gone), or the backend failed. */
export function ContractProblem({
  state,
  retryHref,
}: {
  state: "not_found" | "error";
  retryHref: string;
}) {
  const t = useTranslations("web.business.contracts.problem");
  return (
    <section
      role="alert"
      data-state={state}
      className="mx-auto flex max-w-xl flex-col items-center gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-6 py-16 text-center"
    >
      <p className="font-bold text-destructive">{t(`${state}.title`)}</p>
      <p className="text-sm text-muted-foreground">{t(`${state}.body`)}</p>
      <Link
        href={state === "error" ? retryHref : contractsHref(noContractFilters)}
        className={cn(primaryLink, "mt-2")}
      >
        {t(`${state}.action`)}
      </Link>
    </section>
  );
}
