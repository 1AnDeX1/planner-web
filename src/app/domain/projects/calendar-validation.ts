import { ProjectCalendar, parseTime } from './calendar';

/** Fields of the calendar form that can carry errors (the names the API uses). */
export type CalendarField = 'timeZone' | 'workDays' | 'workHours' | 'holidays';

/** Field to error codes. The codes are the API's (`contract/docs/error-codes.md`), translated as `fieldErrors.<code>`. */
export type CalendarErrors = Readonly<Partial<Record<CalendarField, readonly string[]>>>;

const HOLIDAY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** `yyyy-MM-dd`, a real calendar date, year 1970 to 2100 (the range the server accepts). */
export function isValidHoliday(value: string): boolean {
  const match = HOLIDAY.exec(value);
  if (match === null) {
    return false;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1970 || year > 2100) {
    return false;
  }
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

/** Client-side check of a calendar; the server repeats it. No errors means nothing is wrong. */
export function validateCalendar(calendar: ProjectCalendar): CalendarErrors {
  const errors: Partial<Record<CalendarField, string[]>> = {};
  const add = (field: CalendarField, code: string): void => {
    (errors[field] ??= []).push(code);
  };

  if (calendar.timeZone.trim() === '') {
    add('timeZone', 'required');
  }
  if (calendar.workDays.length === 0) {
    add('workDays', 'required');
  } else if (calendar.workDays.some((day) => !Number.isInteger(day) || day < 1 || day > 7)) {
    add('workDays', 'invalid_work_days');
  }

  if (calendar.workHours.length === 0) {
    add('workHours', 'required');
  } else {
    const parsed = calendar.workHours.map((item) => ({
      from: parseTime(item.from),
      to: parseTime(item.to),
    }));
    const valid = parsed.filter(
      (item): item is { from: number; to: number } =>
        item.from !== null && item.to !== null && item.from < item.to,
    );
    if (valid.length !== parsed.length) {
      add('workHours', 'invalid_work_hours');
    } else {
      const sorted = [...valid].sort((a, b) => a.from - b.from);
      if (sorted.some((item, index) => index > 0 && item.from < sorted[index - 1].to)) {
        add('workHours', 'overlap');
      }
    }
  }

  if (calendar.holidays.some((day) => !isValidHoliday(day))) {
    add('holidays', 'invalid_holiday');
  }
  if (new Set(calendar.holidays).size !== calendar.holidays.length) {
    add('holidays', 'duplicate');
  }
  return errors;
}

export function hasErrors(errors: CalendarErrors): boolean {
  return Object.values(errors).some((codes) => (codes?.length ?? 0) > 0);
}
