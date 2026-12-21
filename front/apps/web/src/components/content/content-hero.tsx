import { cn } from "@withu/ui";
import type { ReactNode } from "react";
import { heroTitleParts } from "@/lib/content/site-content";

/** Width of the content pages (design A-04): 1290px of content at 1440px, inside the gutters. */
export const contentContainer = "mx-auto w-full max-w-[84.625rem] px-4 sm:px-8";

/** A title saved by the admin, with its highlighted part (see `heroTitleParts`). */
export function SavedTitle({ title }: { title: string }) {
  const { lead, accent } = heroTitleParts(title);
  return (
    <>
      {lead}
      {accent ? <span className="text-highlight">{accent}</span> : null}
    </>
  );
}

const GRADIENT_ID = "content-hero-gradient";

/**
 * Hero of the content pages: the admin's gradient (two `#RRGGBB` colours drawn as SVG stops,
 * so no inline style is needed; when unset, the theme's scrim to primary, close to the design's
 * default), two faint rings, the badge at the far end and the title (its highlighted part in
 * orange) with the description.
 */
export function ContentHero({
  badge,
  title,
  description,
  colorFrom,
  colorTo,
}: {
  badge: string;
  title: ReactNode;
  description: string;
  colorFrom: string | null;
  colorTo: string | null;
}) {
  return (
    <section
      data-content-hero
      data-gradient={colorFrom && colorTo ? `${colorFrom} ${colorTo}` : undefined}
      className="relative isolate overflow-hidden bg-promo text-promo-foreground"
    >
      <div aria-hidden="true" className="absolute inset-0 -z-10">
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          focusable="false"
          className="absolute inset-0 size-full ltr:-scale-x-100"
        >
          <defs>
            <linearGradient id={GRADIENT_ID} x1="0" y1="0" x2="1" y2="0.7">
              <stop
                offset="0"
                stopColor={colorFrom ?? undefined}
                className={colorFrom ? undefined : "[stop-color:var(--scrim)]"}
              />
              <stop
                offset="1"
                stopColor={colorTo ?? undefined}
                className={colorTo ? undefined : "[stop-color:var(--primary)]"}
              />
            </linearGradient>
          </defs>
          <rect width="100" height="100" fill={`url(#${GRADIENT_ID})`} />
        </svg>
        <span className="absolute start-[30%] -bottom-24 size-72 rounded-full bg-promo-foreground/10 blur-3xl" />
        <span className="absolute -end-20 -top-52 size-[22.5rem] rounded-full border border-promo-foreground/15" />
        <span className="absolute start-[36%] -bottom-[10.5rem] size-[14rem] rounded-full border border-promo-foreground/15" />
      </div>

      <div
        className={cn(
          contentContainer,
          "flex flex-col gap-5 pt-8 pb-16 lg:flex-row lg:items-start lg:justify-between lg:pt-14 lg:pb-[4.75rem]",
        )}
      >
        {/* dir="auto": the admin's texts keep their own direction on the other language's page. */}
        <div className="order-2 max-w-[44rem] lg:order-1 lg:pt-9">
          <h1 dir="auto" className="text-[2rem] leading-[1.3] font-extrabold md:text-[2.75rem]">
            {title}
          </h1>
          <p
            dir="auto"
            className="mt-4 max-w-[25.5rem] text-sm leading-[1.625rem] opacity-85 md:text-[0.9375rem]"
          >
            {description}
          </p>
        </div>
        <p className="order-1 inline-flex h-8 shrink-0 items-center gap-2 self-start rounded-full border border-promo-foreground/25 bg-scrim/30 px-3 text-xs font-bold lg:order-2">
          <span
            aria-hidden="true"
            className="size-2 rounded-full bg-highlight ring-3 ring-highlight/30"
          />
          {badge}
        </p>
      </div>
    </section>
  );
}
