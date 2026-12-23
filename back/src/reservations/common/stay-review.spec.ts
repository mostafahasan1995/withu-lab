import { hasStayEnded, reviewFlags } from './stay-review';

const NOW = new Date('2026-12-16T09:00:00Z');
const before = new Date('2026-12-16T08:59:59Z');
const after = new Date('2026-12-16T09:00:01Z');

describe('stay review rules', () => {
  it('a confirmed booking is finished once its check-out time has passed', () => {
    expect(hasStayEnded({ status: 'accept', to: before }, NOW)).toBe(true);
    expect(hasStayEnded({ status: 'accept', to: NOW }, NOW)).toBe(true);
    expect(hasStayEnded({ status: 'accept', to: after }, NOW)).toBe(false);
  });

  it('other statuses and bookings without a check-out are never finished', () => {
    for (const status of ['pending', 'payment_pending', 'cancel']) {
      expect(hasStayEnded({ status, to: before }, NOW)).toBe(false);
    }
    expect(hasStayEnded({ status: 'accept', to: null }, NOW)).toBe(false);
  });

  it('can be reviewed when finished, not reviewed, with a host and a unit', () => {
    const booking = { status: 'accept', to: before, userId: 'host' };
    expect(reviewFlags(booking, false, true, NOW)).toEqual({
      reviewed: false,
      can_review: true,
    });
    expect(reviewFlags(booking, true, true, NOW)).toEqual({
      reviewed: true,
      can_review: false,
    });
    expect(reviewFlags(booking, false, false, NOW).can_review).toBe(false);
    expect(
      reviewFlags({ ...booking, userId: null }, false, true, NOW).can_review,
    ).toBe(false);
    expect(
      reviewFlags({ ...booking, to: after }, false, true, NOW).can_review,
    ).toBe(false);
  });
});
