const numberFormat = new Intl.NumberFormat('uk-UA', { maximumSignificantDigits: 6 });

/** A number as people read it (`0,7`, `10 000`), without the long tail of a floating-point value. */
export function formatNumber(value: number): string {
  return numberFormat.format(value);
}
