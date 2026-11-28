import { CurrencyNoun, NumberSpeller } from './words-types';

const ONES = [
  '',
  'واحد',
  'اثنان',
  'ثلاثة',
  'أربعة',
  'خمسة',
  'ستة',
  'سبعة',
  'ثمانية',
  'تسعة',
];
const TEENS = [
  'عشرة',
  'أحد عشر',
  'اثنا عشر',
  'ثلاثة عشر',
  'أربعة عشر',
  'خمسة عشر',
  'ستة عشر',
  'سبعة عشر',
  'ثمانية عشر',
  'تسعة عشر',
];
const TENS = [
  '',
  '',
  'عشرون',
  'ثلاثون',
  'أربعون',
  'خمسون',
  'ستون',
  'سبعون',
  'ثمانون',
  'تسعون',
];
const HUNDREDS = [
  '',
  'مائة',
  'مئتان',
  'ثلاثمائة',
  'أربعمائة',
  'خمسمائة',
  'ستمائة',
  'سبعمائة',
  'ثمانمائة',
  'تسعمائة',
];
const SCALES: CurrencyNoun[] = [
  { one: '', two: '', few: '', many: '' },
  { one: 'ألف', two: 'ألفان', few: 'آلاف', many: 'ألفاً' },
  { one: 'مليون', two: 'مليونان', few: 'ملايين', many: 'مليوناً' },
  { one: 'مليار', two: 'ملياران', few: 'مليارات', many: 'ملياراً' },
  { one: 'تريليون', two: 'تريليونان', few: 'تريليونات', many: 'تريليوناً' },
];

/** Words for 1..999. */
function hundredsToWords(n: number): string {
  const parts: string[] = [];
  if (n >= 100) {
    parts.push(HUNDREDS[Math.floor(n / 100)]);
  }
  const rest = n % 100;
  if (rest >= 10 && rest < 20) {
    parts.push(TEENS[rest - 10]);
  } else if (rest > 0) {
    if (rest % 10) {
      parts.push(ONES[rest % 10]);
    }
    if (rest >= 20) {
      parts.push(TENS[Math.floor(rest / 10)]);
    }
  }
  return parts.join(' و');
}

/** The noun form for a group count, e.g. 3 -> few, 15 -> many. */
function nounFor(count: bigint, noun: CurrencyNoun): string {
  const last = Number(count % 100n);
  if (count === 1n) return noun.one;
  if (count === 2n) return noun.two;
  if (last >= 3 && last <= 10) return noun.few;
  if (last >= 11) return noun.many;
  // 100, 200, 101, 102...: the counted noun stays in its base form.
  return noun.one;
}

function spell(value: bigint): string {
  if (value === 0n) return 'صفر';
  const groups: string[] = [];
  let rest = value;
  for (let scale = 0; rest > 0n; scale++) {
    const group = Number(rest % 1000n);
    rest /= 1000n;
    if (group === 0) continue;
    const scaleNoun = SCALES[scale];
    if (!scaleNoun) {
      throw new RangeError('Number is too large');
    }
    if (scale === 0) {
      groups.unshift(hundredsToWords(group));
    } else if (group <= 2) {
      groups.unshift(group === 1 ? scaleNoun.one : scaleNoun.two);
    } else {
      groups.unshift(
        `${hundredsToWords(group)} ${nounFor(BigInt(group), scaleNoun)}`,
      );
    }
  }
  return groups.join(' و');
}

function count(value: bigint, noun: CurrencyNoun): string {
  if (value === 1n) return `${noun.one} واحد`;
  if (value === 2n) return noun.two;
  return `${spell(value)} ${nounFor(value, noun)}`;
}

export const arabic: NumberSpeller = {
  spell,
  count,
  minus: 'سالب',
  currency: {
    SAR: {
      major: { one: 'ريال', two: 'ريالان', few: 'ريالات', many: 'ريالاً' },
      minor: { one: 'هللة', two: 'هللتان', few: 'هللات', many: 'هللة' },
    },
  },
};
