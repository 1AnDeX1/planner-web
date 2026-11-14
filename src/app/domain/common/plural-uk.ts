/** Word forms for Ukrainian plurals: "1 day", "2 days", "5 days" (nominative one / few / many). */
export type PluralForms = readonly [one: string, few: string, many: string];

/**
 * Picks the form that follows a whole number: 1, 21 -> one; 2-4, 22-24 -> few; 0, 5-20, 25-30 and
 * 11-14 -> many. The fractional part is ignored: fractions take their own (genitive) form, which
 * the caller chooses.
 */
export function pluralUk(count: number, forms: PluralForms): string {
  const whole = Math.abs(Math.trunc(count));
  const lastDigit = whole % 10;
  const lastTwoDigits = whole % 100;
  if (lastDigit === 1 && lastTwoDigits !== 11) {
    return forms[0];
  }
  if (lastDigit >= 2 && lastDigit <= 4 && (lastTwoDigits < 12 || lastTwoDigits > 14)) {
    return forms[1];
  }
  return forms[2];
}
