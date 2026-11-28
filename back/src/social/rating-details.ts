import Decimal from 'decimal.js';

/** The scores of one review, as the `unit_reviews` columns hold them. */
export interface ReviewScores {
  rating: Decimal.Value;
  cleanliness: Decimal.Value;
  accuracy: Decimal.Value;
  checkIn: Decimal.Value;
  communication: Decimal.Value;
  value: Decimal.Value;
}

type Details = Record<string, unknown>;

// MySQL AVG() of a decimal(3,1) column has 5 decimals; the old code cast it to float.
const average = (values: Decimal.Value[]): number =>
  values.length
    ? Decimal.sum(...values)
        .div(values.length)
        .toDecimalPlaces(5, Decimal.ROUND_HALF_UP)
        .toNumber()
    : 0;

/**
 * The `units.rating_details` JSON the old `UnitReviewRepositories::addUnitReview`
 * kept up to date, recomputed from all reviews of the unit: how many reviews gave
 * each whole star (`overall_rating_1..5`), `total_reviewers`, and the averages.
 * Other keys (such as `current_badge_code`) are kept.
 *
 * Old quirk kept on purpose: the `rating` key holds the average of `communication`.
 */
export function buildRatingDetails(
  current: Details | null,
  reviews: ReviewScores[],
): Details {
  const stars: Details = {};
  for (let star = 1; star <= 5; star += 1) {
    stars[`overall_rating_${star}`] = reviews.filter(
      (review) => Decimal.round(new Decimal(review.rating)).toNumber() === star,
    ).length;
  }
  const communication = average(reviews.map((r) => r.communication));
  return {
    ...current,
    ...stars,
    total_reviewers: reviews.length,
    current_overall_rating: average(reviews.map((r) => r.rating)),
    rating: communication,
    communication,
    check_in: average(reviews.map((r) => r.checkIn)),
    accuracy: average(reviews.map((r) => r.accuracy)),
    cleanliness: average(reviews.map((r) => r.cleanliness)),
    value: average(reviews.map((r) => r.value)),
  };
}

/** Average of the five sub-scores, the review's overall `rating` (old `addUnitReview`). */
export function overallRating(scores: Decimal.Value[]): Decimal {
  return Decimal.sum(...scores).div(5);
}
