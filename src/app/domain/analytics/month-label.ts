const monthFormat = new Intl.DateTimeFormat('uk-UA', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});
const MONTH_KEY = /^(\d{4})-(0[1-9]|1[0-2])$/;

/**
 * `2026-09` as a month name and the year (`September 2026` in Ukrainian). The key is a calendar month, not a moment, so it is read as UTC
 * and never shifts with the browser's time zone. Anything that is not `yyyy-MM` is shown as it is.
 */
export function formatMonthKey(key: string): string {
  const match = MONTH_KEY.exec(key);
  if (match === null) {
    return key;
  }
  const parts = monthFormat.formatToParts(
    new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 1)),
  );
  return parts
    .filter((part) => part.type === 'month' || part.type === 'year')
    .map((part) => part.value)
    .join(' ');
}
