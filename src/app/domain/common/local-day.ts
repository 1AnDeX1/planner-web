/**
 * The start of a day of the browser's time zone, `plusDays` later, for a value of a date field
 * (`yyyy-mm-dd`); `null` for anything else.
 */
export function startOfLocalDay(value: string, plusDays = 0): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (match === null) {
    return null;
  }
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + plusDays);
  return Number.isNaN(date.getTime()) ? null : date;
}
