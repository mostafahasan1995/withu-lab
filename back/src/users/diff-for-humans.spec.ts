import { diffForHumans } from './diff-for-humans';

describe('diffForHumans', () => {
  const now = new Date('2026-06-15T12:00:00Z');
  const ago = (seconds: number) => new Date(now.getTime() - seconds * 1000);

  it.each([
    [1, '1 second ago'],
    [45, '45 seconds ago'],
    [60, '1 minute ago'],
    [3 * 60, '3 minutes ago'],
    [2 * 3600, '2 hours ago'],
    [86_400, '1 day ago'],
    [3 * 86_400, '3 days ago'],
    [14 * 86_400, '2 weeks ago'],
    [60 * 86_400, '2 months ago'],
    [800 * 86_400, '2 years ago'],
  ])('%i seconds -> %s', (seconds, expected) => {
    expect(diffForHumans(ago(seconds), now)).toBe(expected);
  });

  it('counts a missing date as now', () => {
    expect(diffForHumans(null, now)).toBe('1 second ago');
  });
});
