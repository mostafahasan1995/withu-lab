import { Logo } from "@withu/theme/logo";
import { cn } from "@withu/ui";
import { getTranslations } from "next-intl/server";
import type { ComponentType, SVGProps } from "react";
import { Link } from "@/i18n/navigation";
import { siteContainer } from "./container";
import { FacebookIcon, InstagramIcon, ThreadsIcon, XIcon } from "./icons";
import { footerColumns, socialLinks } from "./nav";

const socialIcons: Record<
  (typeof socialLinks)[number]["key"],
  ComponentType<SVGProps<SVGSVGElement>>
> = {
  facebook: FacebookIcon,
  instagram: InstagramIcon,
  x: XIcon,
  threads: ThreadsIcon,
};

/** Public site footer: brand block, three link columns, then tagline, copyright and social icons. */
export async function SiteFooter() {
  const t = await getTranslations("web.footer");
  const tc = await getTranslations("common");
  const linkClass =
    "transition-colors duration-(--duration-fast) hover:text-footer-foreground focus-visible:text-footer-foreground";

  return (
    <footer className="bg-footer text-xs text-footer-muted">
      <div className={cn(siteContainer, "pt-16 lg:pt-[4.5rem]")}>
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[570fr_458fr_456fr_236fr] lg:gap-0">
          <div className="sm:col-span-2 lg:col-span-1">
            <Logo title={tc("appName")} />
            <p className="mt-4 max-w-[15.3125rem] leading-[1.375rem]">{t("description")}</p>
          </div>
          {footerColumns.map((column) => (
            <nav key={column.title} aria-labelledby={`footer-${column.title}`}>
              <h2
                id={`footer-${column.title}`}
                className="text-sm font-bold text-footer-foreground"
              >
                {t(column.title)}
              </h2>
              <ul className="mt-3 flex flex-col gap-1.5 leading-[1.1875rem]">
                {column.links.map((link) => (
                  <li key={link.key}>
                    <Link href={link.href} className={linkClass}>
                      {t(link.key)}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>

        <div className="mt-12 flex flex-col items-center gap-4 border-t border-footer-border py-5 text-[0.625rem] md:grid md:grid-cols-3 md:gap-6">
          <p className="md:justify-self-start">{t("tagline")}</p>
          <p className="text-center">
            {t.rich("copyright", {
              year: new Date().getFullYear(),
              ltr: (chunks) => <bdi dir="ltr">{chunks}</bdi>,
            })}
          </p>
          <ul aria-label={t("social")} className="flex items-center gap-2.5 md:justify-self-end">
            {socialLinks.map(({ key, href }) => {
              const Icon = socialIcons[key];
              const icon = <Icon className="size-4" />;
              return (
                <li key={key} className="flex">
                  {href ? (
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={t(key)}
                      className={linkClass}
                    >
                      {icon}
                    </a>
                  ) : (
                    <span role="img" aria-label={t(key)}>
                      {icon}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </footer>
  );
}
