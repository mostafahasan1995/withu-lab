import { buildRatingDetails, overallRating } from './rating-details';

const review = (rating: string, over: Record<string, string> = {}) => ({
  rating,
  cleanliness: '5',
  accuracy: '4',
  checkIn: '3',
  communication: '2',
  value: '1',
  ...over,
});

describe('buildRatingDetails', () => {
  it('counts the whole stars and the reviewers', () => {
    const details = buildRatingDetails(null, [
      review('4.2'),
      review('4.4'),
      review('2.6'),
      review('5.0'),
    ]);
    expect(details).toMatchObject({
      overall_rating_1: 0,
      overall_rating_2: 0,
      overall_rating_3: 1,
      overall_rating_4: 2,
      overall_rating_5: 1,
      total_reviewers: 4,
    });
  });

  it('averages every score with five decimals', () => {
    const details = buildRatingDetails({ current_badge_code: 7 }, [
      review('4.0', { communication: '5' }),
      review('4.5', { communication: '4' }),
      review('3.0', { communication: '4' }),
    ]);
    expect(details).toMatchObject({
      current_overall_rating: 3.83333,
      communication: 4.33333,
      cleanliness: 5,
      current_badge_code: 7,
    });
  });

  it('keeps the old quirk that `rating` is the communication average', () => {
    const details = buildRatingDetails(null, [review('3.0')]);
    expect(details.rating).toBe(details.communication);
  });

  it('resets everything when no review is left', () => {
    const details = buildRatingDetails({ overall_rating_5: 3 }, []);
    expect(details).toMatchObject({
      overall_rating_5: 0,
      total_reviewers: 0,
      current_overall_rating: 0,
      value: 0,
    });
  });
});

describe('overallRating', () => {
  it('is the mean of the five scores', () => {
    expect(overallRating([5, 4, 4, 4, 4]).toString()).toBe('4.2');
  });
});
