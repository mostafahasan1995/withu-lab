"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { ChevronEndIcon, ChevronStartIcon } from "@/components/site/icons";
import { initialOf } from "@/lib/business/format";
import { formatDate } from "@/lib/stays/format";
import { REVIEWS_PER_PAGE, type StayReview } from "@/lib/stays/stay-details";
import { Stars } from "./stars";

const arrow =
  "flex size-[1.875rem] items-center justify-center rounded-md border border-border bg-card text-foreground transition-colors hover:bg-accent disabled:opacity-40";

/** "تقييمات الضيوف": four reviews per page (newest first), paged with the arrows. */
export function StayReviews({ reviews, titleId }: { reviews: StayReview[]; titleId: string }) {
  const t = useTranslations("web.stay");
  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(reviews.length / REVIEWS_PER_PAGE));
  const shown = reviews.slice(page * REVIEWS_PER_PAGE, (page + 1) * REVIEWS_PER_PAGE);

  return (
    <div>
      <div className="flex items-center justify-between gap-4">
        <h2 id={titleId} className="text-2xl font-bold">
          {t("sections.reviews")}
        </h2>
        {pages > 1 ? (
          <div className="flex gap-2" data-reviews-page={page + 1}>
            <button
              type="button"
              className={arrow}
              aria-label={t("reviews.prev")}
              disabled={page === 0}
              onClick={() => setPage((p) => p - 1)}
            >
              <ChevronStartIcon className="size-4" />
            </button>
            <button
              type="button"
              className={arrow}
              aria-label={t("reviews.next")}
              disabled={page >= pages - 1}
              onClick={() => setPage((p) => p + 1)}
            >
              <ChevronEndIcon className="size-4" />
            </button>
          </div>
        ) : null}
      </div>
      {reviews.length ? (
        <ul className="mt-6 grid gap-3 md:grid-cols-2">
          {shown.map((review) => (
            <li
              key={review.id}
              data-review={review.id}
              className="rounded-2xl border border-border bg-card p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span
                    aria-hidden="true"
                    className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-bold text-primary"
                  >
                    {initialOf(review.name)}
                  </span>
                  <div>
                    <p className="text-sm font-bold" data-review-name>
                      {review.name}
                    </p>
                    <p dir="ltr" className="text-end text-xs text-muted-foreground rtl:text-start">
                      {formatDate(review.date)}
                    </p>
                  </div>
                </div>
                <Stars
                  rating={review.rating}
                  label={t("reviews.stars", { rating: review.rating })}
                />
              </div>
              <p className="mt-3 text-sm leading-6 text-muted-foreground">{review.text}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-sm text-muted-foreground" data-reviews="none">
          {t("reviews.none")}
        </p>
      )}
    </div>
  );
}
