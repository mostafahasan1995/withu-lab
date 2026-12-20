import { cn } from "@withu/ui";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { ArrowUpOutIcon, StarIcon } from "@/components/site/icons";
import { routes } from "@/components/site/nav";
import { Link } from "@/i18n/navigation";
import type { ExperienceSummary } from "@/lib/catalog/types";
import { ShareButton } from "./card-actions";
import { Countdown } from "./countdown";
import { formatNumber, Price } from "./price";

type Props = { experience: ExperienceSummary; className?: string };

/** Experience card: photo with countdown and share, duration, rating, title, price per person. */
export function ExperienceCard({ experience, className }: Props) {
  const t = useTranslations("web.cards");
  const href = `${routes.experiences}/${encodeURIComponent(experience.id)}`;

  return (
    <article
      className={cn(
        "group relative flex flex-col overflow-hidden rounded-xl border border-border bg-card text-card-foreground transition-shadow duration-(--duration-normal) hover:shadow-lg",
        className,
      )}
    >
      <div className="relative aspect-[416/240] overflow-hidden bg-muted">
        <Image
          src={experience.image}
          alt=""
          fill
          sizes="(min-width: 1440px) 28.89vw, (min-width: 1280px) 416px, (min-width: 640px) 50vw, 100vw"
          className="absolute inset-0 size-full object-cover transition-transform duration-(--duration-slow) group-hover:scale-[1.03]"
        />
        <div className="absolute start-2 top-2">
          <Countdown startsAt={experience.startsAt} />
        </div>
        <div className="absolute end-2.5 top-2">
          <ShareButton path={href} title={experience.title} />
        </div>
      </div>

      <div className="flex flex-1 flex-col px-4 pt-4 pb-4">
        <div className="flex items-center justify-between gap-3 text-[0.8125rem] text-muted-foreground">
          <span>{t("hours", { count: experience.durationHours })}</span>
          <span
            dir="ltr"
            className="flex items-center gap-1 text-foreground"
            aria-label={t("rating", { rating: experience.rating })}
          >
            <StarIcon className="size-3.5 text-highlight" />
            {formatNumber(experience.rating)}{" "}
            {t("reviews", { count: formatNumber(experience.reviewCount) })}
          </span>
        </div>
        <h3 className="mt-5 line-clamp-1 text-lg font-bold">
          <Link href={href} className="after:absolute after:inset-0 focus-visible:outline-none">
            {experience.title}
          </Link>
        </h3>
        <div className="mt-auto flex items-center justify-between gap-3 border-t border-border pt-4">
          <Price
            amount={experience.pricePerPerson}
            currency={experience.currency}
            unit={t("perPerson")}
            size="lg"
          />
          <span
            aria-hidden="true"
            className="flex size-10 items-center justify-center rounded-full bg-accent text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground"
          >
            <ArrowUpOutIcon className="size-[1.125rem]" />
          </span>
        </div>
      </div>
    </article>
  );
}
