import { ValidationFailedException } from '../../common/validation/validation-failed.exception';
import {
  assertCompleteTimes,
  assertLetters,
  hasLetter,
  locationTexts,
  unitNumberOf,
} from './unit-rules';

const issuesOf = (run: () => void) => {
  try {
    run();
  } catch (error) {
    if (error instanceof ValidationFailedException) {
      return error.issues.map(({ path, rule }) => `${path}:${rule}`);
    }
    throw error;
  }
  return [];
};

describe('hasLetter', () => {
  it.each(['شقة', 'Villa', 'برج 2', 'St. 15', 'الرياض', 'Élan'])(
    'accepts %p',
    (text) => expect(hasLetter(text)).toBe(true),
  );

  it.each(['..', '...', '12', '٣٤', '- _ !', ' '])('refuses %p', (text) =>
    expect(hasLetter(text)).toBe(false),
  );
});

describe('assertLetters', () => {
  it('refuses each filled field without a letter, and skips empty or missing ones', () => {
    expect(
      issuesOf(() =>
        assertLetters([
          ['nameProperty', '..'],
          ['nameUnit', 'شاليه 1'],
          ['location.city', ''],
          ['location.street', 12],
          ['title', undefined],
        ]),
      ),
    ).toEqual(['nameProperty:needs_letter', 'location.street:needs_letter']);
  });

  it('passes names with a letter', () => {
    expect(issuesOf(() => assertLetters([['title', 'A1']]))).toEqual([]);
  });
});

describe('locationTexts', () => {
  it('picks the city and the street of a sent location', () => {
    expect(locationTexts({ city: 'جدة', street: 'King Rd', lat: 1 })).toEqual([
      ['location.city', 'جدة'],
      ['location.street', 'King Rd'],
    ]);
    expect(locationTexts(undefined)).toEqual([]);
    expect(locationTexts('x')).toEqual([]);
  });
});

describe('unitNumberOf', () => {
  it('trims, and is null for nothing', () => {
    expect(unitNumberOf(' 101 ')).toBe('101');
    expect(unitNumberOf(7)).toBe('7');
    expect(unitNumberOf('  ')).toBeNull();
    expect(unitNumberOf(undefined)).toBeNull();
  });
});

describe('assertCompleteTimes', () => {
  const saved = {
    accessTime: new Date('1970-01-01T15:00:00Z'),
    leavingTime: new Date('1970-01-01T12:00:00Z'),
  };

  it('needs both times when the unit becomes complete', () => {
    expect(
      issuesOf(() => assertCompleteTimes({ is_complete_unit: 1 })),
    ).toEqual(['access_time:required', 'leaving_time:required']);
    expect(
      issuesOf(() =>
        assertCompleteTimes({
          is_complete_unit: '1',
          access_time: '15:00',
          leaving_time: '',
        }),
      ),
    ).toEqual(['leaving_time:required']);
  });

  it('takes the saved times, and ignores units that stay drafts', () => {
    expect(
      issuesOf(() => assertCompleteTimes({ is_complete_unit: 1 }, saved)),
    ).toEqual([]);
    expect(
      issuesOf(() =>
        assertCompleteTimes({
          is_complete_unit: 1,
          access_time: '14:00',
          leaving_time: '11:30',
        }),
      ),
    ).toEqual([]);
    expect(
      issuesOf(() => assertCompleteTimes({ is_complete_unit: 0 })),
    ).toEqual([]);
    expect(issuesOf(() => assertCompleteTimes({}))).toEqual([]);
  });
});
