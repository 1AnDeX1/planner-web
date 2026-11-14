const NON_BREAKING_SPACE = ' ';

/**
 * A share (0..1) as a percentage with a non-breaking space before the sign. A value that is
 * strictly between 0 and 1 never shows as "0 %" or "100 %": it becomes "<1 %" or ">99 %".
 */
export function formatPercent(share: number): string {
  const rounded = Math.round(share * 100);
  if (share > 0 && rounded < 1) {
    return `<1${NON_BREAKING_SPACE}%`;
  }
  if (share < 1 && rounded > 99) {
    return `>99${NON_BREAKING_SPACE}%`;
  }
  return `${rounded}${NON_BREAKING_SPACE}%`;
}
