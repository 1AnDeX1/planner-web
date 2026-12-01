import { DurationUnit } from '../common/duration';

/** The capacity is typed in hours or working days and sent in whole minutes (int32). */
const MAX_MINUTES = 2_147_483_647;

export type CapacityParse =
  | { readonly kind: 'empty' }
  | { readonly kind: 'ok'; readonly minutes: number }
  | { readonly kind: 'invalid'; readonly code: 'invalid_format' | 'out_of_range' };

const NON_NEGATIVE_NUMBER = /^(\d+([.,]\d*)?|[.,]\d+)$/;
const NEGATIVE_NUMBER = /^-\s*(\d+([.,]\d*)?|[.,]\d+)$/;

/** A non-negative number with a comma or a point; `null` when the text is something else. */
export function parseDecimal(text: string): number | null {
  const trimmed = text.trim().replace(/\s/g, '');
  return NON_NEGATIVE_NUMBER.test(trimmed) ? Number(trimmed.replace(',', '.')) : null;
}

function minutesPerUnit(unit: DurationUnit, workdayMinutes: number): number {
  return unit === 'days' && workdayMinutes > 0 ? workdayMinutes : 60;
}

/** Codes are the contract's field error codes. */
export function parseCapacity(
  text: string,
  unit: DurationUnit,
  workdayMinutes: number,
): CapacityParse {
  const trimmed = text.trim();
  if (trimmed.length === 0) {
    return { kind: 'empty' };
  }
  if (NEGATIVE_NUMBER.test(trimmed)) {
    return { kind: 'invalid', code: 'out_of_range' };
  }
  const value = parseDecimal(trimmed);
  if (value === null) {
    return { kind: 'invalid', code: 'invalid_format' };
  }
  const minutes = Math.round(value * minutesPerUnit(unit, workdayMinutes));
  if (!Number.isFinite(minutes) || minutes < 1 || minutes > MAX_MINUTES) {
    return { kind: 'invalid', code: 'out_of_range' };
  }
  return { kind: 'ok', minutes };
}

/** Minutes as the text of the capacity field: at most two decimals, comma separated. */
export function formatCapacity(
  minutes: number | null,
  unit: DurationUnit,
  workdayMinutes: number,
): string {
  if (minutes === null) {
    return '';
  }
  const value = minutes / minutesPerUnit(unit, workdayMinutes);
  return String(Math.round(value * 100) / 100).replace('.', ',');
}

/** What the helper calculator asks for. */
export interface CapacityFactors {
  readonly people: string;
  readonly days: string;
  /** The share of the working time spent on the tasks, in percent. */
  readonly sharePercent: string;
}

/**
 * People × days × share × the working day, in minutes: only the user's own numbers are multiplied.
 * `null` while a factor is missing, not a number, or the share is above 100 %.
 */
export function capacityFromFactors(
  factors: CapacityFactors,
  workdayMinutes: number,
): number | null {
  const people = parseDecimal(factors.people);
  const days = parseDecimal(factors.days);
  const share = parseDecimal(factors.sharePercent);
  if (people === null || days === null || share === null || share > 100) {
    return null;
  }
  const minutes = Math.round(people * days * (share / 100) * workdayMinutes);
  return minutes >= 1 && minutes <= MAX_MINUTES ? minutes : null;
}
