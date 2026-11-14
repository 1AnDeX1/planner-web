/** A working interval of a day, `HH:mm`. */
export interface WorkHours {
  readonly from: string;
  readonly to: string;
}

/**
 * The working calendar of a project (contract: `WorkCalendarDto`): ISO weekdays 1 (Monday) to
 * 7 (Sunday), working intervals, holidays as `yyyy-MM-dd` strings (never `Date`: a date without a
 * time must not move with the time zone) and an IANA time zone.
 */
export interface ProjectCalendar {
  readonly timeZone: string;
  readonly workDays: readonly number[];
  readonly workHours: readonly WorkHours[];
  readonly holidays: readonly string[];
}

/** The calendar and the length of a working day the server derived from it. */
export interface CalendarSnapshot {
  readonly calendar: ProjectCalendar;
  readonly workDayMinutes: number;
}

/** Monday to Sunday in the order the form shows them. */
export const WEEK_DAYS: readonly number[] = [1, 2, 3, 4, 5, 6, 7];

const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** Minutes since midnight for `HH:mm`; `null` when the text is not a time. */
export function parseTime(value: string): number | null {
  const match = TIME.exec(value);
  return match === null ? null : Number(match[1]) * 60 + Number(match[2]);
}

/**
 * Minutes of the intervals, for the caption under the form. Only presentation arithmetic: the
 * length of a working day that forecasts use is the one the server returns.
 */
export function totalMinutes(workHours: readonly WorkHours[]): number {
  return workHours.reduce((sum, item) => {
    const from = parseTime(item.from);
    const to = parseTime(item.to);
    return from !== null && to !== null && to > from ? sum + (to - from) : sum;
  }, 0);
}

export function sameCalendar(a: ProjectCalendar, b: ProjectCalendar): boolean {
  return (
    a.timeZone === b.timeZone &&
    a.workDays.length === b.workDays.length &&
    a.workDays.every((day, index) => day === b.workDays[index]) &&
    a.workHours.length === b.workHours.length &&
    a.workHours.every(
      (item, index) => item.from === b.workHours[index].from && item.to === b.workHours[index].to,
    ) &&
    a.holidays.length === b.holidays.length &&
    a.holidays.every((day, index) => day === b.holidays[index])
  );
}

export function toggleWorkDay(calendar: ProjectCalendar, day: number): ProjectCalendar {
  const workDays = calendar.workDays.includes(day)
    ? calendar.workDays.filter((item) => item !== day)
    : [...calendar.workDays, day].sort((a, b) => a - b);
  return { ...calendar, workDays };
}

export function setWorkHours(
  calendar: ProjectCalendar,
  index: number,
  part: Partial<WorkHours>,
): ProjectCalendar {
  return {
    ...calendar,
    workHours: calendar.workHours.map((item, position) =>
      position === index ? { ...item, ...part } : item,
    ),
  };
}

export function addWorkHours(calendar: ProjectCalendar): ProjectCalendar {
  return { ...calendar, workHours: [...calendar.workHours, { from: '09:00', to: '18:00' }] };
}

export function removeWorkHours(calendar: ProjectCalendar, index: number): ProjectCalendar {
  return { ...calendar, workHours: calendar.workHours.filter((_, position) => position !== index) };
}

/** Adds a holiday and keeps the list sorted; the same date is not added twice. */
export function addHoliday(calendar: ProjectCalendar, date: string): ProjectCalendar {
  if (calendar.holidays.includes(date)) {
    return calendar;
  }
  return { ...calendar, holidays: [...calendar.holidays, date].sort() };
}

export function removeHoliday(calendar: ProjectCalendar, date: string): ProjectCalendar {
  return { ...calendar, holidays: calendar.holidays.filter((item) => item !== date) };
}
