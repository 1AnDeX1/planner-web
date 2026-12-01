import { DurationFormat, DurationLabels, formatDuration, isDurationUnit } from './duration';

const LABELS: DurationLabels = {
  hour: 'год',
  minute: 'хв',
  day: ['день', 'дні', 'днів'],
  dayFraction: 'дня',
};
const HOURS: DurationFormat = { unit: 'hours', labels: LABELS };
const DAYS: DurationFormat = { unit: 'days', labels: LABELS, workdayMinutes: 480 };

/** Intl groups thousands with a narrow no-break space; the tests compare with plain spaces. */
const plain = (text: string): string => text.replace(/\s/g, ' ');

describe('[UC-02] formatDuration: hours', () => {
  it.each([
    [0, '0 хв'],
    [45, '45 хв'],
    [59, '59 хв'],
    [60, '1 год'],
    [450, '7 год 30 хв'],
    [1200, '20 год'],
  ])('shows %i minutes as "%s"', (minutes, expected) => {
    expect(formatDuration(minutes, HOURS)).toBe(expected);
  });

  it('rounds fractions of a minute', () => {
    expect(formatDuration(89.6, HOURS)).toBe('1 год 30 хв');
  });

  it('never shows a negative duration', () => {
    expect(formatDuration(-30, HOURS)).toBe('0 хв');
  });

  it('groups thousands of hours', () => {
    expect(plain(formatDuration(60 * 1500, HOURS))).toBe('1 500 год');
  });
});

describe('[UC-02] formatDuration: working days', () => {
  it.each([
    [480, '1 день'],
    [960, '2 дні'],
    [2400, '5 днів'],
    [480 * 11, '11 днів'],
    [480 * 21, '21 день'],
    [480 * 22, '22 дні'],
  ])('shows %i minutes as "%s"', (minutes, expected) => {
    expect(formatDuration(minutes, DAYS)).toBe(expected);
  });

  it('shows a fraction with one decimal and the genitive word', () => {
    expect(formatDuration(720, DAYS)).toBe('1,5 дня');
  });

  it('rounds to a tenth of a day, which may make a whole number', () => {
    expect(formatDuration(959, DAYS)).toBe('2 дні');
  });

  it('uses the working day of the project', () => {
    expect(formatDuration(720, { ...DAYS, workdayMinutes: 360 })).toBe('2 дні');
  });

  it.each([undefined, 0])('falls back to hours when the working day is %s', (workdayMinutes) => {
    expect(formatDuration(720, { ...DAYS, workdayMinutes })).toBe('12 год');
  });
});

describe('isDurationUnit', () => {
  it('accepts the two units only', () => {
    expect(['hours', 'days'].every(isDurationUnit)).toBe(true);
    expect([null, '', 'weeks', 8].some(isDurationUnit)).toBe(false);
  });
});
