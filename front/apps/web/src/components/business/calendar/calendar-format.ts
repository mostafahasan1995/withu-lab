/** Number and date formats of the calendar page (Western digits in both languages, as the design). */

const amount = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

/** `120`, `1,250.5`. */
export const formatAmount = (value: number) => amount.format(value);

/** Gregorian months with Western digits in Arabic ("نوفمبر 2026"). */
export const intlLocale = (locale: string) =>
  locale === "ar" ? "ar-u-ca-gregory-nu-latn" : "en-US";
