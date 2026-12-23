import { Logo } from "@withu/theme/logo";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { ArrowForwardIcon, HomeIcon } from "@/components/site/icons";
import { routes } from "@/components/site/nav";
import { Link } from "@/i18n/navigation";

/**
 * The business flow's page (design B03/B04): the form side (logo, the step, © line) and the
 * photo side (left in Arabic) with «العودة إلى الموقع», a home button and the tagline. The one
 * photo of the three screens is cut from the design export (public/auth/business.webp). Below
 * `lg` the photo is left out and the way back sits next to the logo.
 */
export async function BusinessSplitShell({
  form,
  children,
}: {
  /** `data-auth-form` of the page, for tests. */
  form: string;
  children: ReactNode;
}) {
  const t = await getTranslations("web.businessAuth");
  const tc = await getTranslations("common");

  return (
    <main className="grid min-h-dvh flex-1 bg-card lg:grid-cols-2" data-auth-form={form}>
      <div className="flex min-w-0 flex-col px-5 pt-6 pb-5 sm:px-10 lg:px-[6.5rem] lg:pt-[1.6875rem]">
        <div className="flex items-center justify-between gap-4">
          <Link href={routes.home} aria-label={tc("appName")} data-auth-logo>
            <Logo title={tc("appName")} className="text-[1.6rem] lg:text-[2.0625rem]" />
          </Link>
          <Link
            href={routes.home}
            className="flex items-center gap-2 text-sm font-bold text-muted-foreground transition-colors hover:text-primary lg:hidden"
          >
            {t("backToSite")}
            <ArrowForwardIcon className="size-4" />
          </Link>
        </div>
        <div className="flex flex-1 items-center justify-center py-12">{children}</div>
        <p className="text-center text-xs text-muted-foreground" dir="auto">
          {t("copyright", { year: new Date().getFullYear() })}
        </p>
      </div>

      <aside
        aria-label={t("tagline")}
        className="relative isolate hidden overflow-hidden bg-scrim text-overlay-foreground lg:block"
      >
        {/* A CSS background, not next/image: its inline style would be refused by the CSP. */}
        <span
          aria-hidden="true"
          className="absolute inset-0 -z-10 bg-[url(/auth/business.webp)] bg-cover bg-center"
        />
        <span
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 -z-10 h-64 bg-linear-to-t from-scrim/60 to-transparent"
        />
        <Link
          href={routes.home}
          data-auth-back
          className="absolute end-[6.25rem] top-5 flex h-11 items-center gap-2.5 rounded-xl bg-card/85 px-5 text-sm font-bold text-foreground shadow-sm backdrop-blur-sm transition-colors hover:bg-card"
        >
          {t("backToSite")}
          <ArrowForwardIcon className="size-4" />
        </Link>
        <Link
          href={routes.home}
          aria-label={t("home")}
          title={t("home")}
          className="absolute end-[2.6875rem] bottom-[2.9375rem] flex size-[3.3125rem] items-center justify-center rounded-xl border border-overlay-foreground/60 bg-overlay-foreground/10 backdrop-blur-sm transition-colors hover:bg-overlay-foreground/20"
        >
          <HomeIcon className="size-6" strokeWidth={1.5} />
        </Link>
        <div className="absolute start-6 bottom-[3.1875rem] text-start">
          <p className="text-xs tracking-[0.2em]" dir="ltr">
            {t("tagline")}
          </p>
          <p className="mt-2 text-2xl font-bold">{t("taglineTitle")}</p>
        </div>
      </aside>
    </main>
  );
}

/** «مرحباً بك في نظام WithU السحابي» with the brand in its colours. */
export async function BusinessAuthHeading() {
  const t = await getTranslations("web.businessAuth");
  return (
    <div className="text-start">
      <h1 className="text-[1.875rem] leading-tight font-extrabold text-foreground sm:text-[2.5rem]">
        {t.rich("title", {
          brand: () => (
            <span className="text-primary" dir="ltr">
              With<span className="text-highlight">U</span>
            </span>
          ),
        })}
      </h1>
      <p className="mt-4 text-sm text-muted-foreground sm:text-[0.9375rem]">{t("subtitle")}</p>
    </div>
  );
}
