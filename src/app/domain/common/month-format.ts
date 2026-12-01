const monthFormat = new Intl.DateTimeFormat('uk-UA', { month: 'long', year: 'numeric' });
const utcMonthFormat = new Intl.DateTimeFormat('uk-UA', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

/**
 * A month as its name and the year ("September 2026" in Ukrainian): the one way every chart writes
 * a month. `utc` is for a calendar month given as such, which must not shift with the time zone.
 */
export function formatMonth(date: Date, utc = false): string {
  return (utc ? utcMonthFormat : monthFormat)
    .formatToParts(date)
    .filter((part) => part.type === 'month' || part.type === 'year')
    .map((part) => part.value)
    .join(' ');
}
