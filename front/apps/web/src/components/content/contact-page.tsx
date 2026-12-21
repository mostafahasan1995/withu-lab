import { Logo } from "@withu/theme/logo";
import { cn } from "@withu/ui";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { telHref, type SitePage } from "@/lib/content/site-content";
import { ContactForm } from "./contact-form";
import { ContentHero, contentContainer, SavedTitle } from "./content-hero";
import { ClockIcon, MailIcon, PhoneIcon } from "./icons";
import { ContentCard } from "./policy-page";

function InfoRow({
  icon,
  label,
  children,
  name,
}: {
  icon: ReactNode;
  label: string;
  children: ReactNode;
  name: string;
}) {
  return (
    <li className="flex items-center gap-3" data-contact-info={name}>
      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-card text-primary shadow-sm">
        {icon}
      </span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-xs text-muted-foreground">{label}</span>
        <span className="text-sm font-bold break-words text-foreground">{children}</span>
      </span>
    </li>
  );
}

/** «خلّينا نسمع منك»: the e-mail, phone and working hours the admin saved, and the logo. */
async function ContactSide({ page }: { page: SitePage }) {
  const t = await getTranslations("web.content.contact.side");
  const tc = await getTranslations("common");
  const tel = page.phone ? telHref(page.phone) : null;
  return (
    <aside
      aria-labelledby="contact-side-title"
      data-contact-side
      className="flex flex-col gap-5 rounded-xl border border-border bg-muted/60 p-5"
    >
      <div>
        <h3 id="contact-side-title" className="text-lg font-extrabold text-foreground">
          {t("title")}
        </h3>
        <p className="mt-2 text-sm leading-7 text-muted-foreground">{t("body")}</p>
      </div>
      {page.email || page.phone || page.workingHours ? (
        <ul className="flex flex-col gap-4">
          {page.email ? (
            <InfoRow name="email" icon={<MailIcon className="size-5" />} label={t("email")}>
              <a href={`mailto:${page.email}`} dir="ltr" className="hover:text-primary">
                {page.email}
              </a>
            </InfoRow>
          ) : null}
          {page.phone ? (
            <InfoRow name="phone" icon={<PhoneIcon className="size-5" />} label={t("phone")}>
              {tel ? (
                <a href={tel} dir="ltr" className="hover:text-primary">
                  {page.phone}
                </a>
              ) : (
                <bdi dir="ltr">{page.phone}</bdi>
              )}
            </InfoRow>
          ) : null}
          {page.workingHours ? (
            <InfoRow name="hours" icon={<ClockIcon className="size-5" />} label={t("hours")}>
              <span dir="auto">{page.workingHours}</span>
            </InfoRow>
          ) : null}
        </ul>
      ) : null}
      <div className="mt-auto flex justify-center pt-6">
        <Logo title={tc("appName")} className="h-12 max-w-full lg:h-[3.25rem]" />
      </div>
    </aside>
  );
}

/**
 * Contact us (design A-04 «تواصل معنا»): the hero, then one card with the title, the
 * «فريق WithU» chip, the message form and the side box with the saved contact details.
 */
export async function ContactPage({ page, locale }: { page: SitePage; locale: string }) {
  const t = await getTranslations("web.content");
  const tp = await getTranslations("web.content.contact");
  const hl = (chunks: ReactNode) => <span className="text-highlight">{chunks}</span>;

  return (
    <main className="flex-1 pb-16 lg:pb-[3.75rem]" data-content-page="contact">
      <ContentHero
        badge={page.heroBadge || t("badge")}
        title={
          page.heroTitle ? <SavedTitle title={page.heroTitle} /> : tp.rich("heroTitle", { hl })
        }
        description={page.heroDescription || tp("heroDescription")}
        colorFrom={page.colorFrom}
        colorTo={page.colorTo}
      />
      <div className={cn(contentContainer, "relative -mt-9")}>
        <ContentCard
          title={tp("title")}
          subtitle={tp("subtitle")}
          className="mx-auto max-w-[49.25rem] shadow-lg"
          aside={
            <p className="inline-flex shrink-0 items-center rounded-md bg-muted px-3 py-1.5 text-[0.6875rem] text-muted-foreground">
              {tp("team")}
            </p>
          }
        >
          <div className="mt-5 grid gap-4 md:grid-cols-[minmax(0,1fr)_15.5rem]">
            <ContactForm locale={locale} />
            <ContactSide page={page} />
          </div>
        </ContentCard>
      </div>
    </main>
  );
}
