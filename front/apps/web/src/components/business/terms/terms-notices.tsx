import { useTranslations } from "next-intl";
import { Panel } from "@/components/business/panel";
import { Link } from "@/i18n/navigation";
import { businessRoutes } from "@/lib/business/routes";

export function TermsSaved() {
  const t = useTranslations("web.business.terms");
  return (
    <p
      role="status"
      data-saved="terms"
      className="rounded-xl border border-success/30 bg-success/10 px-4 py-3 text-sm font-medium text-success"
    >
      {t("saved")}
    </p>
  );
}

/** The terms could not be read: no form (saving would overwrite unknown values). */
export function TermsError() {
  const t = useTranslations("web.business.terms");
  return (
    <Panel role="alert" data-terms-error="true" className="flex flex-col items-start gap-3">
      <p className="text-sm text-foreground">{t("error")}</p>
      <Link
        href={businessRoutes.terms}
        className="inline-flex h-10 items-center rounded-lg border border-border bg-card px-4 text-sm font-medium text-foreground hover:bg-accent"
      >
        {t("retry")}
      </Link>
    </Panel>
  );
}
