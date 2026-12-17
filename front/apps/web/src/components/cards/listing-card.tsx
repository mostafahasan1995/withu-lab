import { cn } from "@withu/ui";
import Image from "next/image";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { LocationIcon, StarIcon } from "@/components/site/icons";
import { routes } from "@/components/site/nav";
import { Link } from "@/i18n/navigation";
import type { StaySummary } from "@/lib/catalog/types";
import { ShareButton } from "./card-actions";
import { FavouriteHeart } from "./favourite-heart";
import { formatNumber, Price } from "./price";

type Props = {
  stay: StaySummary;
  className?: string;
  priority?: boolean;
  /** Replaces the heart (the red «remove from this list» heart of a favourite list). */
  heart?: ReactNode;
  /** Under the prices (the note line of a favourite list). */
  footer?: ReactNode;
};

/**
 * Stay card of the home, stays and favourites pages: photo with share and the heart («إضافة الى»
 * of the user's lists), title, place, prices, rating.
 */
export function ListingCard({ stay, className, priority, heart, footer }: Props) {
  const t = useTranslations("web.cards");
  const href = `${routes.stays}/${encodeURIComponent(stay.id)}`;

  return (
    <article
      className={cn(
        "group relative flex flex-col overflow-hidden rounded-xl border border-border bg-card text-card-foreground transition-shadow duration-(--duration-normal) hover:shadow-lg",
        className,
      )}
    >
      <div className="relative aspect-[416/280] overflow-hidden bg-muted">
        <Image
          src={stay.image}
          alt=""
          fill
          priority={priority}
          sizes="(min-width: 1440px) 28.89vw, (min-width: 1280px) 416px, (min-width: 640px) 50vw, 100vw"
          className="absolute inset-0 size-full object-cover transition-transform duration-(--duration-slow) group-hover:scale-[1.03]"
        />
        {/* The heart's popover covers this box (the photo less its margin). */}
        <div className="pointer-events-none absolute inset-3 flex items-start justify-end gap-2">
          <ShareButton path={href} title={stay.title} />
          {heart ?? <FavouriteHeart unitId={stay.id} title={stay.title} />}
        </div>
      </div>

      <div className="flex flex-1 flex-col px-4 pt-4 pb-3">
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <LocationIcon className="size-3" strokeWidth={1.75} />
          {t("viaWithU")}
        </p>
        <h3 className="mt-2 line-clamp-1 text-base font-bold">
          <Link href={href} className="after:absolute after:inset-0 focus-visible:outline-none">
            {stay.title}
          </Link>
        </h3>
        <p className="mt-2.5 line-clamp-1 text-[0.8125rem] text-muted-foreground">
          {stay.location}
        </p>

        <div className="mt-auto flex items-center justify-between gap-3 border-t border-border pt-3.5">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Price amount={stay.pricePerNight} currency={stay.currency} unit={t("perNight")} />
            <span aria-hidden="true" className="size-1.5 rounded-full bg-primary" />
            <Price amount={stay.totalPrice} currency={stay.currency} unit={t("total")} />
          </div>
          <p
            dir="ltr"
            className="flex shrink-0 items-center gap-1 text-[0.8125rem] font-medium"
            aria-label={t("rating", { rating: stay.rating })}
          >
            <StarIcon className="size-3.5 text-highlight" />
            {formatNumber(stay.rating)}
          </p>
        </div>
        {footer}
      </div>
    </article>
  );
}
