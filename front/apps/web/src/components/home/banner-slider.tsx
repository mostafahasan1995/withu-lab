"use client";

import { cn } from "@withu/ui";
import { getImageProps } from "next/image";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { type HomeBanner, slideNumber } from "@/lib/catalog/banners";

/** Time a slide stays before the next one comes. */
export const ROTATE_MS = 6000;
/** Horizontal finger move that turns the slide (shorter moves are taps or scrolls). */
const SWIPE_PX = 40;

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
const subscribeMotion = (onChange: () => void) => {
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};
/** True when the visitor asked for less motion (no auto-rotation, no fade). */
function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeMotion,
    () => window.matchMedia(REDUCED_MOTION).matches,
    () => false,
  );
}

/**
 * The slide's photo (`/media/...`, resized by the Next.js image route) covering the slide. A
 * plain <img> with the props of next/image minus its inline style, which the production CSP
 * blocks (`style-src` has no 'unsafe-inline').
 */
function SlidePhoto({ src, slot, priority }: { src: string; slot: 1 | 2; priority?: boolean }) {
  const { props } = getImageProps({
    src,
    alt: "",
    fill: true,
    priority,
    sizes: slot === 1 ? "(min-width: 1024px) 60vw, 100vw" : "(min-width: 1024px) 40vw, 100vw",
  });
  return (
    // eslint-disable-next-line @next/next/no-img-element -- next/image would add style=""
    <img {...props} alt="" style={undefined} className="absolute inset-0 size-full object-cover" />
  );
}

type Props = {
  /** 1 = the big slider, 2 = the small one («البنر 1» / «البنر 2» of the admin). */
  slot: 1 | 2;
  banners: HomeBanner[];
  /** The first photo of the big slider is the page's largest image: loaded first. */
  priority?: boolean;
  className?: string;
};

/**
 * One home slider (design A06): the photo under a dark purple tint, the title (its orange part
 * from the admin's stars) on one or two lines, the description, the button (its link; another
 * site opens in a new tab) and the «01 / 03» indicator with a bar per slide (active = orange).
 * Slides change on their own every few seconds, except while the pointer is over the slider or
 * the focus is in it, or when the visitor prefers reduced motion; a bar shows its slide, and a
 * finger swipe turns them on touch screens.
 */
export function BannerSlider({ slot, banners, priority, className }: Props) {
  const t = useTranslations("web.home.banners");
  const count = banners.length;
  const [index, setIndex] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const reduced = useReducedMotion();
  const swipe = useRef<{ id: number; x: number; y: number } | null>(null);
  const current = count ? index % count : 0;
  const rotating = count > 1 && !hovered && !focused && !reduced;

  // Restarted by every change of slide, so a picked slide also gets its full time.
  useEffect(() => {
    if (!rotating) return;
    const timer = window.setTimeout(() => setIndex((i) => (i + 1) % count), ROTATE_MS);
    return () => window.clearTimeout(timer);
  }, [rotating, current, count]);

  const go = (step: 1 | -1) => setIndex((i) => (i + step + count) % count);

  const onPointerDown = (event: React.PointerEvent<HTMLElement>) => {
    if (event.pointerType === "mouse" || count < 2) return;
    swipe.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
  };
  const onPointerUp = (event: React.PointerEvent<HTMLElement>) => {
    const start = swipe.current;
    swipe.current = null;
    if (!start || start.id !== event.pointerId) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) < SWIPE_PX || Math.abs(dx) <= Math.abs(dy)) return;
    // The next slide comes from the end side: a move towards the start shows it.
    const rtl = getComputedStyle(event.currentTarget).direction === "rtl";
    go((rtl ? dx > 0 : dx < 0) ? 1 : -1);
  };

  if (!count) return null;

  return (
    <section
      aria-roledescription={t("carousel")}
      aria-label={t("slider", { number: slot })}
      data-slider={slot}
      data-slide-index={current}
      data-autoplay={rotating ? "on" : "off"}
      className={cn(
        "relative isolate flex min-h-[16.875rem] touch-pan-y overflow-hidden rounded-xl bg-promo text-overlay-foreground min-[120rem]:min-h-[22.5rem]",
        className,
      )}
      onPointerEnter={(event) => event.pointerType === "mouse" && setHovered(true)}
      onPointerLeave={(event) => event.pointerType === "mouse" && setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false);
      }}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerCancel={() => {
        swipe.current = null;
      }}
    >
      <div className="grid flex-1" aria-live={rotating ? "off" : "polite"}>
        {banners.map((banner, i) => {
          const active = i === current;
          return (
            <div
              key={banner.id}
              role="group"
              aria-roledescription={t("slide")}
              aria-label={t("slideOf", { number: i + 1, count })}
              aria-hidden={!active || undefined}
              inert={!active}
              data-slide={banner.id}
              data-active={active || undefined}
              className={cn(
                "relative isolate col-start-1 row-start-1 flex flex-col justify-end transition-[opacity,visibility] duration-700 ease-(--ease-standard) motion-reduce:transition-none",
                active ? "visible opacity-100" : "invisible opacity-0",
              )}
            >
              <div aria-hidden="true" className="absolute inset-0 -z-10">
                {banner.image ? (
                  <SlidePhoto src={banner.image} slot={slot} priority={priority && i === 0} />
                ) : null}
                <span className="absolute inset-0 bg-primary/25" />
                <span className="absolute inset-0 bg-scrim/45" />
              </div>

              <div className="flex flex-col items-start px-5 pt-8 pb-[3.875rem] sm:ps-[2.125rem] sm:pe-8">
                <h2
                  className="max-w-[23.75rem] text-[1.125rem] leading-[1.5rem] font-bold"
                  data-slide-title
                >
                  {banner.title.map((line, n) => (
                    <span key={n} className="block">
                      {line.map((run, r) =>
                        run.highlight ? (
                          <span key={r} className="text-highlight" data-highlight>
                            {run.text}
                          </span>
                        ) : (
                          run.text
                        ),
                      )}
                    </span>
                  ))}
                </h2>
                {banner.description ? (
                  <p
                    className="mt-[1.125rem] line-clamp-3 max-w-[23.75rem] text-[0.625rem] leading-[1.375rem] font-bold"
                    data-slide-description
                  >
                    {banner.description}
                  </p>
                ) : null}
                {banner.button ? (
                  <a
                    href={banner.button.href}
                    {...(banner.button.external
                      ? { target: "_blank", rel: "noopener noreferrer" }
                      : {})}
                    data-slide-button
                    className="mt-2 inline-flex h-7 items-center justify-center rounded-lg bg-primary px-[1.3125rem] text-[0.5625rem] font-bold whitespace-nowrap text-primary-foreground transition-colors duration-(--duration-fast) hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-overlay-foreground focus-visible:outline-none"
                  >
                    {banner.button.text}
                    {banner.button.external ? (
                      <span className="sr-only"> {t("newTab")}</span>
                    ) : null}
                  </a>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>

      {count > 1 ? (
        <div
          className="absolute start-5 bottom-[1.5625rem] flex items-center gap-[1.0625rem] sm:start-[2.125rem]"
          data-slider-indicator
        >
          <p dir="ltr" className="flex items-baseline gap-1.5 text-xs" data-slider-counter>
            <span className="text-[0.8125rem] font-bold">{slideNumber(current + 1)}</span>
            <span aria-hidden="true">/</span>
            <span className="opacity-90">{slideNumber(count)}</span>
          </p>
          {/* The first slide's bar is the farthest from the counter, as in the design. */}
          <div className="flex flex-row-reverse items-center gap-2.5">
            {banners.map((banner, i) => (
              <button
                key={banner.id}
                type="button"
                aria-label={t("goTo", { number: i + 1, count })}
                aria-current={i === current || undefined}
                onClick={() => setIndex(i)}
                data-slider-bar={i}
                className="group flex h-4 items-center focus-visible:outline-none"
              >
                <span
                  className={cn(
                    "h-[0.1875rem] w-[1.875rem] rounded-full transition-colors duration-(--duration-normal) group-focus-visible:ring-2 group-focus-visible:ring-overlay-foreground",
                    i === current
                      ? "bg-highlight"
                      : "bg-overlay-foreground/30 group-hover:bg-overlay-foreground/60",
                  )}
                />
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}
