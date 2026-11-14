const ratioFormat = new Intl.NumberFormat('uk-UA', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** A ratio such as actual / estimate with two decimals: `1,12`. */
export function formatRatio(value: number): string {
  return ratioFormat.format(value);
}
