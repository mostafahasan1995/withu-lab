import { cn } from "@withu/ui";
import { getTranslations } from "next-intl/server";
import { siteContainer } from "@/components/site/container";
import type { HomeSliders } from "@/lib/catalog/banners";
import { BannerSlider } from "./banner-slider";

/**
 * Top of the home page when the admin has banners (design A06): the big slider («البنر 1»,
 * about 60% of the width, at the start side) and the small one («البنر 2») side by side under
 * the categories row; one above the other below `lg`, the big one first. A slider without
 * banners is left out (the other then takes the whole width).
 */
export async function HomeBanners({ sliders }: { sliders: HomeSliders }) {
  const t = await getTranslations("web.home.banners");
  const { big, small } = sliders;
  return (
    <section className={cn(siteContainer, "pt-5 lg:pt-[2.1875rem]")} data-home-banners>
      {/* The hero's heading is not shown with the sliders; the page keeps a main heading. */}
      <h1 className="sr-only">{t("heading")}</h1>
      <div
        className={cn(
          "grid gap-4 lg:gap-[1.125rem]",
          big.length && small.length && "lg:grid-cols-[750fr_522fr]",
        )}
      >
        {big.length ? <BannerSlider slot={1} banners={big} priority /> : null}
        {small.length ? <BannerSlider slot={2} banners={small} priority={!big.length} /> : null}
      </div>
    </section>
  );
}
