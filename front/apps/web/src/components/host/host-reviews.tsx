"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { UserIcon } from "@/components/site/icons";
import { Stars } from "@/components/stay/stars";
import { HOST_REVIEWS_STEP, type HostReview } from "@/lib/hosts/host-profile";
import { formatRating } from "@/lib/stays/format";

/**
 * Side card «تقييمات الضيوف»: the host's average and count (the same numbers as the host card),
 * then the reviews newest first, 5 at a time with «عرض المزيد».
 */
export function HostReviews({
  rating,
  count,
  reviews,
}: {
  rating: number;
  count: number;
  reviews: HostReview[];
}) {
  const t = useTranslations("web.host");
  const [shown, setShown] = useState(HOST_REVIEWS_STEP);
  const visible = reviews.slice(0, shown);

  return (
    <section
      aria-labelledby="host-reviews"
      data-host-reviews
      className="rounded-2xl border border-border bg-card p-6 sm:p-8"
    >
      <h2 id="host-reviews" className="text-2xl font-bold">
        {t("reviews.title")}
      </h2>
      {count > 0 ? (
        <div className="mt-6 flex items-center gap-4">
          <p className="text-6xl font-bold text-primary" data-reviews-average>
            {formatRating(rating)}
          </p>
          <div>
            <p className="text-sm font-bold" data-reviews-count>
              {t("reviewCount", { count })}
            </p>
            <Stars
              rating={rating}
              label={t("ratingOutOf", { rating: formatRating(rating) })}
              className="mt-2"
            />
          </div>
        </div>
      ) : (
        <p className="mt-4 text-sm text-muted-foreground" data-reviews="none">
          {t("reviews.none")}
        </p>
      )}
      {visible.length ? (
        <ul className="mt-6 divide-y divide-border">
          {visible.map((review) => (
            <li key={review.id} data-review={review.id} className="py-5 first:pt-0 last:pb-0">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span
                    aria-hidden="true"
                    className="flex size-11 shrink-0 items-center justify-center rounded-full bg-accent text-primary"
                  >
                    <UserIcon className="size-5" strokeWidth={1.75} />
                  </span>
                  <div>
                    <p className="text-base font-bold" data-review-name>
                      {review.name}
                    </p>
                    <p dir="ltr" className="text-end text-xs text-muted-foreground rtl:text-start">
                      {review.date ?? ""}
                    </p>
                  </div>
                </div>
                <Stars
                  rating={review.rating}
                  label={t("reviews.stars", { rating: formatRating(review.rating) })}
                />
              </div>
              {review.text ? (
                <p className="mt-3 text-sm leading-6 text-muted-foreground" data-review-text>
                  {review.text}
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {reviews.length > shown ? (
        <button
          type="button"
          data-reviews-more
          onClick={() => setShown((n) => n + HOST_REVIEWS_STEP)}
          className="mt-6 h-11 w-full rounded-xl border border-border bg-card text-sm font-bold text-primary transition-colors hover:bg-accent"
        >
          {t("reviews.more")}
        </button>
      ) : null}
    </section>
  );
}
