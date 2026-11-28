import Decimal from 'decimal.js';
import { MoneyInput, money, round2 } from '../money/money';
import { arabic } from './arabic';
import { english } from './english';
import { NumberSpeller, WordsLanguage } from './words-types';

const SPELLERS: Record<WordsLanguage, NumberSpeller> = {
  ar: arabic,
  en: english,
};

function wholeAndSign(value: Decimal): { negative: boolean; whole: bigint } {
  return {
    negative: value.isNegative() && !value.isZero(),
    whole: BigInt(value.abs().trunc().toFixed(0)),
  };
}

/**
 * Whole-number words. A fraction is dropped, as the old `toWords()` call did.
 * Default language is Arabic, like the old code.
 */
export function numberToWords(
  value: MoneyInput,
  language: WordsLanguage = 'ar',
): string {
  const speller = SPELLERS[language];
  const { negative, whole } = wholeAndSign(money(value));
  const words = speller.spell(whole);
  return negative ? `${speller.minus} ${words}` : words;
}

/** Amount with currency, e.g. "one hundred twenty-five Saudi riyals and fifty halalas". */
export function amountToWords(
  value: MoneyInput,
  language: WordsLanguage = 'ar',
  currency = 'SAR',
): string {
  const speller = SPELLERS[language];
  const names = speller.currency[currency];
  if (!names) {
    throw new RangeError(`Unsupported currency: ${currency}`);
  }
  const amount = round2(value);
  const { negative, whole } = wholeAndSign(amount);
  const minorUnits = BigInt(
    amount.abs().minus(amount.abs().trunc()).times(100).toFixed(0),
  );

  const parts: string[] = [];
  if (whole > 0n || minorUnits === 0n) {
    parts.push(speller.count(whole, names.major));
  }
  if (minorUnits > 0n) {
    parts.push(speller.count(minorUnits, names.minor));
  }
  const text = parts.join(language === 'ar' ? ' و' : ' and ');
  return negative ? `${speller.minus} ${text}` : text;
}
