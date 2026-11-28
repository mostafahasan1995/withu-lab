export type WordsLanguage = 'ar' | 'en';

/** Converts a whole number to words; `negative` prefixes are handled by the caller. */
export interface NumberSpeller {
  /** Words for a whole number >= 0. */
  spell(value: bigint): string;
  /** Words for `value` followed by the noun in the right grammatical form. */
  count(value: bigint, noun: CurrencyNoun): string;
  readonly minus: string;
  readonly currency: Record<
    string,
    { major: CurrencyNoun; minor: CurrencyNoun }
  >;
}

/** Forms of a counted noun: 1, 2, 3-10, 11+. */
export interface CurrencyNoun {
  one: string;
  two: string;
  few: string;
  many: string;
}
