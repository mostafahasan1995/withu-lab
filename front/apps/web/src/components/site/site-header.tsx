"use client";

import type { Locale } from "@withu/i18n";
import { Logo } from "@withu/theme/logo";
import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Link, usePathname } from "@/i18n/navigation";
import type { SearchCity } from "@/lib/catalog/types";
import { siteContainer } from "./container";
import { HeaderSearch } from "./header-search";
import { CloseIcon, GlobeIcon, MenuIcon } from "./icons";
import { isActive, mainNav, routes } from "./nav";
import { SignInMenu, signInChoices } from "./sign-in-menu";

type Props = {
  /** Shows "My account" instead of "Sign in". */
  signedIn: boolean;
  /** Destinations of the search pill (GET /translatedConfig cities). */
  cities?: SearchCity[];
};

/**
 * Public site header (design B01): logo, the search pill in the middle («أي مكان | أي اسبوع |
 * الضيوف»), then «اشترك كمزود خدمة» (the business flow), «تسجيل الدخول» (a menu with the user
 * and business forms; "My account" once signed in) and the language switch. Below `lg` the pill
 * gets its own row and the links move into the menu.
 */
export function SiteHeader({ signedIn, cities = [] }: Props) {
  const t = useTranslations("web.nav");
  const tc = useTranslations("common");
  const locale = useLocale() as Locale;
  const other: Locale = locale === "ar" ? "en" : "ar";
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  const providerLink = (className?: string) => (
    <Link
      href={routes.becomeProvider}
      onClick={close}
      data-header-provider
      className={cn(
        "flex h-[2.625rem] items-center justify-center rounded-[0.625rem] bg-primary px-5 text-sm font-bold whitespace-nowrap text-primary-foreground transition-colors duration-(--duration-fast) hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none",
        className,
      )}
    >
      {t("becomeProvider")}
    </Link>
  );

  const languageLink = (
    <Link
      href={pathname}
      locale={other}
      lang={other}
      hrefLang={other}
      aria-label={t("switchLanguage")}
      title={t("switchLanguage")}
      data-header-language
      className="flex size-[2.5625rem] shrink-0 items-center justify-center rounded-full border border-border bg-card text-primary transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <GlobeIcon className="size-[1.375rem]" strokeWidth={1.75} />
    </Link>
  );

  return (
    <header className="relative z-40 w-full bg-card" data-site-header>
      <div
        className={cn(
          siteContainer,
          "flex h-[4.5rem] items-center gap-4 lg:grid lg:h-[7.375rem] lg:grid-cols-[1fr_auto_1fr] lg:gap-6",
        )}
      >
        <Link
          href={routes.home}
          className="shrink-0 justify-self-start"
          onClick={close}
          data-header-logo
        >
          <Logo title={tc("appName")} className="text-[1.6rem] lg:text-[2.0625rem]" />
        </Link>

        <HeaderSearch cities={cities} className="hidden w-[23.6875rem] lg:block" />

        <div className="ms-auto flex items-center gap-3 lg:ms-0 lg:gap-7 lg:justify-self-end">
          <div className="hidden items-center gap-7 lg:flex">
            {providerLink()}
            {signedIn ? (
              <Link
                href={routes.account}
                className="text-sm font-bold text-foreground transition-colors hover:text-primary"
              >
                {t("account")}
              </Link>
            ) : (
              <SignInMenu buttonClassName="text-foreground hover:text-primary" />
            )}
          </div>
          {languageLink}
          <button
            type="button"
            className="flex size-[2.5625rem] items-center justify-center rounded-full text-foreground hover:bg-accent lg:hidden"
            aria-expanded={open}
            aria-controls="site-mobile-menu"
            aria-label={open ? t("closeMenu") : t("openMenu")}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <CloseIcon className="size-6" /> : <MenuIcon className="size-6" />}
          </button>
        </div>
      </div>

      <div className={cn(siteContainer, "pb-3 lg:hidden")}>
        <HeaderSearch cities={cities} />
      </div>

      {open ? (
        <div
          id="site-mobile-menu"
          className="absolute inset-x-0 top-full border-b border-border bg-card shadow-lg lg:hidden"
        >
          <nav
            aria-label={t("mainLabel")}
            className={cn(siteContainer, "flex flex-col gap-2 py-4")}
          >
            {mainNav.map((item) => (
              <Link
                key={item.key}
                href={item.href}
                onClick={close}
                aria-current={isActive(pathname, item.href) ? "page" : undefined}
                className={cn(
                  "rounded-md px-3 py-2.5 text-base font-semibold hover:bg-accent",
                  isActive(pathname, item.href) ? "text-primary" : "text-foreground",
                )}
              >
                {t(item.key)}
              </Link>
            ))}
            {signedIn ? (
              <Link
                href={routes.account}
                onClick={close}
                className="rounded-md px-3 py-2.5 text-base font-semibold text-foreground hover:bg-accent"
              >
                {t("account")}
              </Link>
            ) : (
              <div role="group" aria-labelledby="site-mobile-sign-in" data-mobile-sign-in>
                <p
                  id="site-mobile-sign-in"
                  className="px-3 pt-2.5 pb-1 text-sm font-medium text-muted-foreground"
                >
                  {tc("auth.signIn")}
                </p>
                {signInChoices.map(({ key, href, Icon, kind }) => (
                  <Link
                    key={key}
                    href={href}
                    onClick={close}
                    data-sign-in={kind}
                    className="flex items-center gap-3 rounded-md px-3 py-2.5 text-base font-semibold text-foreground hover:bg-accent"
                  >
                    <Icon className="size-5 text-primary" />
                    {t(key)}
                  </Link>
                ))}
              </div>
            )}
            {providerLink("mt-2 h-11 w-full")}
          </nav>
        </div>
      ) : null}
    </header>
  );
}
