import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { SearchBar } from "@/components/search/search-bar";
import type { SearchCity } from "@/lib/catalog/types";

/** Inner width of the hero: 1180px of content at 1920px, as in the designs. */
const heroContainer = "mx-auto w-full max-w-[77.75rem] px-4 sm:px-8";

/**
 * Full-bleed photo with the transparent header on top (SiteHeader switches to its overlay look on
 * the home page), headline, search bar and a scroll hint.
 */
export async function Hero({ cities }: { cities: SearchCity[] }) {
  const t = await getTranslations("web.home.hero");

  return (
    <section className="relative isolate z-10 flex min-h-[45rem] flex-col text-overlay-foreground lg:min-h-[67.5rem]">
      <div aria-hidden="true" className="absolute inset-0 -z-10 overflow-hidden bg-scrim">
        {/* TODO: placeholder photo cut from the design export; replace with the final asset. */}
        <Image
          src="/mock/hero.webp"
          alt=""
          fill
          priority
          sizes="100vw"
          className="absolute inset-0 size-full object-cover object-[35%_center] md:object-center"
        />
        <span className="absolute inset-0 bg-scrim/25" />
        <span className="absolute inset-x-0 bottom-0 h-40 bg-linear-to-t from-scrim/50 to-transparent" />
      </div>

      <div
        className={`${heroContainer} flex flex-1 flex-col pt-[7.5rem] pb-24 lg:pt-[19.375rem] lg:pb-0`}
      >
        <div className="max-w-[48.75rem]">
          <p className="inline-flex h-9 items-center gap-2.5 rounded-full border border-overlay-foreground/25 bg-scrim/30 px-4 text-sm backdrop-blur-sm">
            <span
              aria-hidden="true"
              className="size-2.5 rounded-full bg-highlight ring-3 ring-highlight/30"
            />
            {t("badge")}
          </p>
          <h1 className="mt-5 max-w-[45rem] text-[2.75rem] leading-[1.25] font-extrabold md:text-[4rem] lg:text-[4.25rem] lg:leading-[1.35]">
            {t.rich("title", {
              hl: (chunks) => <span className="text-highlight">{chunks}</span>,
              br: () => <br className="hidden md:block" />,
            })}
          </h1>
          <p className="mt-5 max-w-[31.25rem] text-sm leading-[1.8125rem] font-bold opacity-90">
            {t("subtitle")}
          </p>

          <SearchBar cities={cities} className="mt-9" />

          <div className="mt-8 flex items-center gap-3 text-xs lg:mt-[3.75rem]">
            {/* TODO: placeholder faces cut from the design export. */}
            <Image
              src="/mock/hero-avatars.webp"
              alt=""
              width={77}
              height={37}
              className="h-[2.3125rem] w-[4.8125rem]"
            />
            <p className="opacity-90">
              {t.rich("social", { b: (chunks) => <strong className="font-bold">{chunks}</strong> })}
            </p>
          </div>
        </div>
      </div>

      <div
        aria-hidden="true"
        className="absolute inset-x-0 bottom-3 hidden flex-col items-center gap-2 text-[0.6875rem] tracking-[0.2em] opacity-75 lg:flex"
      >
        {t("scroll")}
        <span className="h-7 w-px bg-overlay-foreground" />
      </div>
    </section>
  );
}
