"use client";

import type { Locale } from "@withu/i18n";
import { Logo } from "@withu/theme/logo";
import { Button, cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Link, usePathname } from "@/i18n/navigation";
import { siteContainer } from "./container";
import { CloseIcon, GlobeIcon, MenuIcon } from "./icons";
import { isActive, mainNav, routes } from "./nav";
import { SignInMenu, signInChoices } from "./sign-in-menu";

type Props = {
  /** Shows "My account" instead of "Sign in". */
  signedIn: boolean;
  /**
   * Transparent header drawn over a photo (the home hero in the designs). The page must start
   * with the photo; the header is placed on top of it. Defaults to on for the home page only.
   */
  overlay?: boolean;
};

/**
 * Public site header: logo, main navigation, provider sign-up, sign-in (a menu with the user and
 * business forms; "My account" once signed in) and language switch.
 */
export function SiteHeader({ signedIn, overlay: overlayProp }: Props) {
  const t = useTranslations("web.nav");
  const tc = useTranslations("common");
  const locale = useLocale() as Locale;
  const other: Locale = locale === "ar" ? "en" : "ar";
  const pathname = usePathname();
  const overlay = overlayProp ?? pathname === routes.home;
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  const navLink = (href: string) =>
    cn(
      "font-bold transition-colors duration-(--duration-fast)",
      overlay
        ? "text-overlay-foreground hover:opacity-80"
        : isActive(pathname, href)
          ? "text-primary"
          : "text-foreground hover:text-primary",
    );

  const providerButton = (className?: string) => (
    <Button
      asChild
      variant="outline"
      className={cn(
        "h-11 rounded-lg px-5 text-sm font-bold text-primary",
        overlay ? "border-card bg-card hover:bg-accent" : "border-border-strong bg-card",
        className,
      )}
    >
      <Link href={routes.becomeProvider} onClick={close}>
        {t("becomeProvider")}
      </Link>
    </Button>
  );

  const languageLink = (
    <Link
      href={pathname}
      locale={other}
      lang={other}
      hrefLang={other}
      aria-label={t("switchLanguage")}
      title={t("switchLanguage")}
      className="flex size-[2.625rem] shrink-0 items-center justify-center rounded-full bg-card text-primary shadow-sm transition-colors hover:bg-accent"
    >
      <GlobeIcon className="size-6" strokeWidth={1.75} />
    </Link>
  );

  return (
    <header
      className={cn(
        "z-40 w-full border-b",
        overlay
          ? "absolute inset-x-0 top-0 border-overlay-foreground/50 bg-transparent"
          : "relative border-border-strong bg-background",
      )}
    >
      <div
        className={cn(
          siteContainer,
          "flex h-[4.5rem] items-center gap-6 lg:grid lg:h-[5.3125rem] lg:grid-cols-[1fr_auto_1fr]",
        )}
      >
        <Link href={routes.home} className="shrink-0 justify-self-start" onClick={close}>
          <Logo title={tc("appName")} className="text-[1.6rem] lg:text-[2rem]" />
        </Link>

        <nav aria-label={t("mainLabel")} className="hidden lg:block">
          <ul className="flex items-center gap-9 text-sm">
            {mainNav.map((item) => (
              <li key={item.key}>
                <Link
                  href={item.href}
                  className={navLink(item.href)}
                  aria-current={isActive(pathname, item.href) ? "page" : undefined}
                >
                  {t(item.key)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="ms-auto flex items-center gap-6 lg:ms-0 lg:justify-self-end">
          <div className="hidden items-center gap-6 lg:flex">
            {providerButton()}
            {signedIn ? (
              <Link href={routes.account} className={cn(navLink(routes.account), "text-sm")}>
                {t("account")}
              </Link>
            ) : (
              <SignInMenu buttonClassName={navLink(routes.login)} />
            )}
          </div>
          {languageLink}
          <button
            type="button"
            className={cn(
              "flex size-[2.625rem] items-center justify-center rounded-full lg:hidden",
              overlay ? "text-overlay-foreground" : "text-foreground hover:bg-accent",
            )}
            aria-expanded={open}
            aria-controls="site-mobile-menu"
            aria-label={open ? t("closeMenu") : t("openMenu")}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <CloseIcon className="size-6" /> : <MenuIcon className="size-6" />}
          </button>
        </div>
      </div>

      {open ? (
        <div
          id="site-mobile-menu"
          className="absolute inset-x-0 top-full border-b border-border-strong bg-background shadow-lg lg:hidden"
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
            {providerButton("mt-2 w-full border-border-strong bg-card")}
          </nav>
        </div>
      ) : null}
    </header>
  );
}
