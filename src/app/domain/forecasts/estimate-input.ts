export type EstimateParse =
  | { readonly kind: 'empty' }
  | { readonly kind: 'ok'; readonly minutes: number }
  | { readonly kind: 'invalid'; readonly code: 'invalid_format' | 'out_of_range' };

const NON_NEGATIVE_NUMBER = /^(\d+([.,]\d*)?|[.,]\d+)$/;
const NEGATIVE_NUMBER = /^-\s*(\d+([.,]\d*)?|[.,]\d+)$/;

/**
 * "My estimate" is typed in hours (a comma or a point as the separator) and sent in whole minutes.
 * An empty text means there is no estimate. Codes are the contract's field error codes.
 */
export function parseEstimateHours(text: string): EstimateParse {
  const trimmed = text.trim();
  if (trimmed.length === 0) {
    return { kind: 'empty' };
  }
  if (NEGATIVE_NUMBER.test(trimmed)) {
    return { kind: 'invalid', code: 'out_of_range' };
  }
  if (!NON_NEGATIVE_NUMBER.test(trimmed)) {
    return { kind: 'invalid', code: 'invalid_format' };
  }
  const hours = Number(trimmed.replace(',', '.'));
  const minutes = Math.round(hours * 60);
  if (!Number.isFinite(minutes) || minutes < 1) {
    return { kind: 'invalid', code: 'out_of_range' };
  }
  return { kind: 'ok', minutes };
}

/** Minutes as the text of the estimate field: hours with at most two decimals, comma separated. */
export function formatEstimateHours(minutes: number | null): string {
  if (minutes === null) {
    return '';
  }
  return String(Math.round((minutes / 60) * 100) / 100).replace('.', ',');
}
