import { cn } from "@withu/ui";
import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { CategoryCard } from "@/components/cards/category-card";
import { ExperienceCard } from "@/components/cards/experience-card";
import { siteContainer } from "@/components/site/container";
import {
  ArrowForwardIcon,
  BuildingIcon,
  CalendarIcon,
  CheckCircleIcon,
  HeartIcon,
  HomeIcon,
  ReceiptIcon,
  SearchIcon,
} from "@/components/site/icons";
import { cardRow, cardRowItem } from "@/components/site/card-row";
import { routes } from "@/components/site/nav";
import { SectionHeader } from "@/components/site/section-header";
import { Link } from "@/i18n/navigation";
import type { ExperienceSummary, StayCategory } from "@/lib/catalog/types";
import { AppStoreButtons, PhoneMockup } from "./app-promo";

/** Vertical rhythm between home sections: 100px at 1920px, as in the designs. */
export const sectionSpacing = "pt-16 lg:pt-[6.25rem]";

/** "Search / pick / book" strip under the hero. */
export async function StepsStrip() {
  const t = await getTranslations("web.home.steps");
  const steps = ["search", "choose", "book"] as const;
  return (
    <div className="border-b border-border bg-card">
      <div
        className={cn(
          siteContainer,
          "flex flex-col items-center gap-4 py-5 md:h-[5.3125rem] md:flex-row md:justify-between md:py-0",
        )}
      >
        <p className="text-center text-[0.9375rem] text-muted-foreground">{t("lead")}</p>
        <ol aria-label={t("label")} className="flex items-center gap-6 sm:gap-12">
          {steps.map((key, i) => (
            <li key={key} className="flex items-baseline gap-2">
              <span className="text-2xl font-bold text-primary md:text-[1.75rem]">
                {String(i + 1).padStart(2, "0")}
              </span>
              <span className="text-[0.8125rem] text-muted-foreground">{t(key)}</span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

/** "Stays to suit your taste": one photo card per stay type. */
export async function CategoriesSection({ categories }: { categories: StayCategory[] }) {
  const t = await getTranslations("web.home.categories");
  return (
    <section aria-labelledby="home-categories" className={cn(siteContainer, sectionSpacing)}>
      <SectionHeader
        id="home-categories"
        eyebrow={t("eyebrow")}
        title={t("title")}
        subtitle={t("subtitle")}
        action={{ href: routes.stays, label: t("all") }}
      />
      <ul className={cn(cardRow, "mt-8 md:mt-10")}>
        {categories.map((category) => (
          <li key={category.id || category.title} className={cardRowItem}>
            <CategoryCard
              className="w-full"
              category={category}
              href={
                category.id
                  ? `${routes.stays}?category_id=${encodeURIComponent(category.id)}`
                  : routes.stays
              }
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Provider sign-up promo with the dashboard preview card. */
export async function ProviderPromo() {
  const t = await getTranslations("web.home.provider");
  const rows = [
    { key: "units", Icon: HomeIcon },
    { key: "bookings", Icon: CalendarIcon },
    { key: "invoices", Icon: ReceiptIcon },
  ] as const;

  return (
    <section aria-labelledby="home-provider" className={cn(siteContainer, sectionSpacing)}>
      <div className="relative isolate overflow-hidden rounded-3xl border border-border bg-linear-to-br from-accent via-secondary to-accent-strong/70 lg:h-[23.9375rem]">
        <span
          aria-hidden="true"
          className="absolute start-[38%] top-[-30%] -z-10 size-[32.5rem] rounded-full bg-accent-strong opacity-70 blur-3xl"
        />
        <div className="grid h-full lg:grid-cols-[1fr_1fr]">
          <div className="px-6 py-10 sm:px-10 lg:ps-[3.875rem] lg:pe-0 lg:pt-[4.375rem] lg:pb-0">
            <p className="text-[0.9375rem] font-medium text-primary">{t("eyebrow")}</p>
            <h2
              id="home-provider"
              className="mt-2 text-[1.75rem] leading-[1.3] font-bold md:text-[2.5rem] md:leading-[1.32]"
            >
              {t.rich("title", { br: () => <br /> })}
            </h2>
            <p className="mt-4 max-w-[30rem] text-[0.9375rem] leading-[1.625rem] text-muted-foreground">
              {t("body")}
            </p>
            <Link
              href={routes.becomeProvider}
              className="mt-6 inline-flex h-[3.25rem] items-center gap-3 rounded-xl bg-primary px-7 text-base font-bold text-primary-foreground shadow-lg transition-colors hover:bg-primary/90"
            >
              {t("cta")}
              <ArrowForwardIcon className="size-5" />
            </Link>
          </div>

          <div className="relative min-h-[20.625rem] px-6 sm:px-10 lg:min-h-0 lg:px-0">
            <div className="absolute inset-x-6 top-0 bottom-0 overflow-hidden rounded-ss-[5.5rem] rounded-se-2xl sm:inset-x-10 lg:inset-x-auto lg:end-5 lg:top-9 lg:w-[35.6875rem]">
              {/* TODO: placeholder photo cut from the design export. */}
              <Image
                src="/mock/provider.webp"
                alt=""
                fill
                sizes="(min-width: 1440px) 39.65vw, (min-width: 1024px) 571px, 100vw"
                className="absolute inset-0 size-full object-cover"
              />
            </div>
            <div className="absolute end-10 bottom-5 w-[min(19.3125rem,calc(100%-3rem))] rounded-xl bg-card/95 p-4 shadow-xl backdrop-blur-sm sm:end-14 lg:end-[16.4375rem]">
              <div className="flex items-center justify-between gap-3 border-b border-border pb-3">
                <p className="flex items-center gap-2.5 text-[0.8125rem] font-bold">
                  <span className="flex size-8 items-center justify-center rounded-lg bg-accent-strong text-primary">
                    <BuildingIcon className="size-4" strokeWidth={1.75} />
                  </span>
                  {t("panelTitle")}
                </p>
                <p className="flex items-center gap-1.5 text-xs font-bold text-primary">
                  <span aria-hidden="true" className="size-1.5 rounded-full bg-primary" />
                  {t("panelBadge")}
                </p>
              </div>
              <ul className="divide-y divide-border">
                {rows.map(({ key, Icon }) => (
                  <li
                    key={key}
                    className="flex items-center justify-between gap-3 py-2.5 text-[0.8125rem] text-muted-foreground"
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="size-4 text-primary" strokeWidth={1.75} />
                      {t(key)}
                    </span>
                    <CheckCircleIcon className="size-4 text-primary" strokeWidth={1.75} />
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/** "Experiences to live": experience cards grid. */
export async function ExperiencesSection({ experiences }: { experiences: ExperienceSummary[] }) {
  const t = await getTranslations("web.home.experiences");
  return (
    <section aria-labelledby="home-experiences" className={cn(siteContainer, sectionSpacing)}>
      <SectionHeader
        id="home-experiences"
        eyebrow={t("eyebrow")}
        title={t("title")}
        subtitle={t("subtitle")}
        action={{ href: routes.experiences, label: t("all") }}
      />
      <ul className={cn(cardRow, "mt-8 sm:gap-5 md:mt-10")}>
        {experiences.map((experience) => (
          <li key={experience.id} className={cardRowItem}>
            <ExperienceCard experience={experience} className="w-full" />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** "Your whole trip, in your hands": app download block with a phone mockup. */
export async function AppDownload() {
  const t = await getTranslations("web.home.app");
  const features = [
    { key: "explore", Icon: SearchIcon },
    { key: "save", Icon: HeartIcon },
    { key: "track", Icon: CalendarIcon },
  ] as const;

  return (
    <section
      aria-labelledby="home-app"
      className="mt-16 overflow-hidden bg-linear-to-b from-background via-secondary/50 to-background lg:mt-20"
    >
      <div
        className={cn(
          siteContainer,
          "grid items-center gap-12 py-16 lg:min-h-[39.5625rem] lg:grid-cols-2 lg:py-0",
        )}
      >
        <div className="lg:ps-[6.625rem]">
          <p className="flex items-center gap-2 text-sm font-bold text-primary">
            <span aria-hidden="true" className="h-[0.1875rem] w-6 rounded-full bg-highlight" />
            {t("eyebrow")}
          </p>
          <h2 id="home-app" className="mt-3 text-[2rem] leading-[1.25] font-bold md:text-[2.75rem]">
            {t("title")}
            <br />
            <span className="text-primary">{t("titleHighlight")}</span>
          </h2>
          <p className="mt-5 max-w-[29.375rem] text-base leading-[1.8125rem] text-muted-foreground">
            {t("body")}
          </p>
          <ul className="mt-6 flex flex-wrap gap-x-6 gap-y-3 text-sm font-bold text-muted-foreground">
            {features.map(({ key, Icon }) => (
              <li key={key} className="flex items-center gap-1.5">
                <Icon className="size-[1.125rem] text-primary" strokeWidth={1.75} />
                {t(key)}
              </li>
            ))}
          </ul>
          <AppStoreButtons
            className="mt-8"
            googleTop={t("googleTop")}
            appleTop={t("appleTop")}
            soon={t("soon")}
          />
        </div>
        <PhoneMockup chip={t("chip")} alt={t("phoneAlt")} />
      </div>
    </section>
  );
}

/** Purple Stars Tech banner above the footer. */
export async function StarsBanner() {
  const t = await getTranslations("web.home.stars");
  return (
    <section
      aria-labelledby="home-stars"
      className={cn(siteContainer, "py-16 lg:pt-[7.8125rem] lg:pb-[8.875rem]")}
    >
      <div className="relative isolate overflow-hidden rounded-3xl bg-linear-to-l from-promo to-promo-end px-6 py-10 text-promo-foreground sm:px-10 lg:h-[14.6875rem] lg:ps-[3.375rem] lg:pt-[2.3125rem] lg:pb-0 rtl:bg-linear-to-r">
        {/* TODO: logo cut from the design export; replace with the vector logo. */}
        <Image
          src="/mock/starstech.webp"
          alt={t("logoAlt")}
          width={570}
          height={225}
          className="pointer-events-none absolute end-[1.9375rem] top-[0.4375rem] -z-10 hidden h-[14.0625rem] w-[35.625rem] lg:block"
        />
        <p
          lang="en"
          className="text-[0.6875rem] font-bold tracking-[0.16em] text-highlight uppercase"
        >
          {t("eyebrow")}
        </p>
        <h2 id="home-stars" className="mt-1.5 text-2xl leading-snug font-bold md:text-[1.875rem]">
          {t.rich("title", { hl: (chunks) => <span className="text-highlight">{chunks}</span> })}
        </h2>
        <p className="mt-3 max-w-[56.25rem] text-[0.9375rem] leading-relaxed opacity-85">
          {t("body")}
        </p>
        {/* TODO: Starstech website URL not known yet. */}
        <span className="mt-6 inline-flex h-[2.125rem] items-center gap-2 rounded-lg bg-card px-4 text-xs font-bold text-primary lg:mt-[1.375rem]">
          {t("cta")}
          <ArrowForwardIcon className="size-3" />
        </span>
      </div>
    </section>
  );
}
