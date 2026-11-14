const dateFormat = new Intl.DateTimeFormat('uk-UA', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

const dateTimeFormat = new Intl.DateTimeFormat('uk-UA', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

/** `dd.mm.yyyy` in the browser's time zone (the API sends UTC). */
export function formatDate(date: Date): string {
  return dateFormat.format(date);
}

/** `dd.mm.yyyy, hh:mm`: only where the time of day matters. */
export function formatDateTime(date: Date): string {
  return dateTimeFormat.format(date);
}
