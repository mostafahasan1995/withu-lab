import { CurrencyNoun, NumberSpeller } from './words-types';

const SMALL = [
  'zero',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
  'thirteen',
  'fourteen',
  'fifteen',
  'sixteen',
  'seventeen',
  'eighteen',
  'nineteen',
];
const TENS = [
  '',
  '',
  'twenty',
  'thirty',
  'forty',
  'fifty',
  'sixty',
  'seventy',
  'eighty',
  'ninety',
];
const SCALES = ['', 'thousand', 'million', 'billion', 'trillion'];

/** Words for 1..999. */
function hundredsToWords(n: number): string {
  const parts: string[] = [];
  if (n >= 100) {
    parts.push(`${SMALL[Math.floor(n / 100)]} hundred`);
  }
  const rest = n % 100;
  if (rest >= 20) {
    const unit = rest % 10;
    const tens = TENS[Math.floor(rest / 10)];
    parts.push(unit ? `${tens}-${SMALL[unit]}` : tens);
  } else if (rest > 0) {
    parts.push(SMALL[rest]);
  }
  return parts.join(' ');
}

function spell(value: bigint): string {
  if (value === 0n) return SMALL[0];
  const groups: string[] = [];
  let rest = value;
  for (let scale = 0; rest > 0n; scale++) {
    const group = Number(rest % 1000n);
    rest /= 1000n;
    if (group === 0) continue;
    if (scale >= SCALES.length) {
      throw new RangeError('Number is too large');
    }
    groups.unshift(`${hundredsToWords(group)} ${SCALES[scale]}`.trim());
  }
  return groups.join(' ');
}

function count(value: bigint, noun: CurrencyNoun): string {
  return `${spell(value)} ${value === 1n ? noun.one : noun.many}`;
}

export const english: NumberSpeller = {
  spell,
  count,
  minus: 'minus',
  currency: {
    SAR: {
      major: {
        one: 'Saudi riyal',
        two: 'Saudi riyals',
        few: 'Saudi riyals',
        many: 'Saudi riyals',
      },
      minor: { one: 'halala', two: 'halalas', few: 'halalas', many: 'halalas' },
    },
  },
};
