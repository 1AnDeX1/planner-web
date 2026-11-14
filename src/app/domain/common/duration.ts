import { PluralForms, pluralUk } from './plural-uk';

/** The unit durations are shown in; the API always speaks minutes. */
export type DurationUnit = 'hours' | 'days';

export function isDurationUnit(value: unknown): value is DurationUnit {
  return value === 'hours' || value === 'days';
}

/** Used when the project's working day is unknown; the UI marks such values as approximate. */
export const FALLBACK_WORKDAY_MINUTES = 480;

/** Unit words, supplied by the caller from the translation file (the domain holds no UI text). */
export interface DurationLabels {
  readonly hour: string;
  readonly minute: string;
  /** "day" for 1, 21 ..., for 2-4 and for 5-20. */
  readonly day: PluralForms;
  /** "day" after a fraction ("1,5 days"). */
  readonly dayFraction: string;
}

export interface DurationFormat {
  readonly unit: DurationUnit;
  readonly labels: DurationLabels;
  /** Minutes in a working day; days are not shown without a positive value (hours are shown). */
  readonly workdayMinutes?: number;
}

const wholeNumber = new Intl.NumberFormat('uk-UA', { maximumFractionDigits: 0 });
const dayNumber = new Intl.NumberFormat('uk-UA', { maximumFractionDigits: 1 });

/**
 * Hours: "7 h 30 min", "45 min", "2 h". Working days: rounded to 0.1 ("1.5 days", "5 days").
 * Only formatting and unit conversion; the numbers themselves come from the API.
 */
export function formatDuration(minutes: number, format: DurationFormat): string {
  const total = Math.max(0, minutes);
  const workday = format.workdayMinutes ?? 0;
  if (format.unit === 'days' && workday > 0) {
    return formatDays(total / workday, format.labels);
  }
  return formatHours(Math.round(total), format.labels);
}

function formatHours(totalMinutes: number, labels: DurationLabels): string {
  const hours = Math.floor(totalMinutes / 60);
  const rest = totalMinutes % 60;
  if (hours === 0) {
    return `${rest} ${labels.minute}`;
  }
  if (rest === 0) {
    return `${wholeNumber.format(hours)} ${labels.hour}`;
  }
  return `${wholeNumber.format(hours)} ${labels.hour} ${rest} ${labels.minute}`;
}

function formatDays(days: number, labels: DurationLabels): string {
  const rounded = Math.round(days * 10) / 10;
  if (Number.isInteger(rounded)) {
    return `${wholeNumber.format(rounded)} ${pluralUk(rounded, labels.day)}`;
  }
  return `${dayNumber.format(rounded)} ${labels.dayFraction}`;
}
