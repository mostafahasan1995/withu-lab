/**
 * How fast a host (business account) answers guests in chat, for the public unit page
 * ("معدل الاستجابة 95% · يرد خلال ساعة"). Pure: the rows are loaded by `HostResponseService`.
 *
 * A conversation is a chat between the host and a guest (ordinary account) in which the guest
 * wrote during the window (the last 90 days). It starts at the guest's first message of the window
 * (the first one waiting for an answer); the host's first message after it is the reply.
 * - `response_rate`: the percent (0-100, rounded) of conversations replied to within 24 hours;
 * - `response_time`: the median reply delay of the replied conversations, as a bucket.
 * A conversation without a reply that is younger than 24 hours is not counted yet. Both values are
 * null while fewer than `MIN_CONVERSATIONS` conversations count.
 */

export const RESPONSE_WINDOW_DAYS = 90;
export const MIN_CONVERSATIONS = 3;

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

export type ResponseTimeBucket =
  'within_hour' | 'within_few_hours' | 'within_day' | 'more_than_day';

export interface HostResponse {
  /** Percent of conversations replied to within 24 hours (0-100), or null. */
  response_rate: number | null;
  /** Bucket of the median reply delay, or null (also when no conversation was replied to). */
  response_time: ResponseTimeBucket | null;
}

/** One chat of the host: when the guest's conversation started and when the host replied. */
export interface Conversation {
  /** The guest's first message in the window. */
  startedAt: Date;
  /** The host's first message after `startedAt`; null when there is none yet. */
  repliedAt: Date | null;
}

export const NO_RESPONSE: HostResponse = {
  response_rate: null,
  response_time: null,
};

/** Bucket of a reply delay: up to 1 hour, up to 6 hours, up to 24 hours, more. */
export function bucketOf(delayMs: number): ResponseTimeBucket {
  if (delayMs <= HOUR_MS) {
    return 'within_hour';
  }
  if (delayMs <= 6 * HOUR_MS) {
    return 'within_few_hours';
  }
  if (delayMs <= DAY_MS) {
    return 'within_day';
  }
  return 'more_than_day';
}

/** Median of the values (the mean of the two middle ones for an even count). */
export function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
}

/** The host's response rate and time from their conversations of the window. */
export function hostResponseOf(
  conversations: Conversation[],
  now: Date,
): HostResponse {
  const delays: (number | null)[] = [];
  for (const { startedAt, repliedAt } of conversations) {
    if (repliedAt) {
      delays.push(Math.max(0, repliedAt.getTime() - startedAt.getTime()));
    } else if (now.getTime() - startedAt.getTime() >= DAY_MS) {
      delays.push(null);
    }
  }
  if (delays.length < MIN_CONVERSATIONS) {
    return NO_RESPONSE;
  }
  const replied = delays.filter((delay): delay is number => delay !== null);
  const inTime = replied.filter((delay) => delay <= DAY_MS).length;
  return {
    response_rate: Math.round((inTime / delays.length) * 100),
    response_time: replied.length ? bucketOf(median(replied)) : null,
  };
}

/** First day of the window that ends at `now`. */
export const windowStart = (now: Date): Date =>
  new Date(now.getTime() - RESPONSE_WINDOW_DAYS * DAY_MS);
