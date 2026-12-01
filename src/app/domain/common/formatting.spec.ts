import { formatDate, formatDateTime } from './date-format';
import { startOfLocalDay } from './local-day';
import { formatMonth } from './month-format';
import { formatNumber } from './number-format';
import { formatAboutPercent, formatPercent } from './percent';
import { PluralForms, pluralUk } from './plural-uk';
import { isThemeMode } from './theme-mode';

const NBSP = String.fromCharCode(0xa0);
const plain = (text: string): string => text.replace(/\s/g, ' ');

describe('pluralUk', () => {
  const FORMS: PluralForms = ['задача', 'задачі', 'задач'];

  it.each([1, 21, 101, 1001])('takes the "one" form for %i', (count) => {
    expect(pluralUk(count, FORMS)).toBe('задача');
  });

  it.each([2, 3, 4, 22, 104])('takes the "few" form for %i', (count) => {
    expect(pluralUk(count, FORMS)).toBe('задачі');
  });

  it.each([0, 5, 11, 12, 14, 20, 25, 111, 112])('takes the "many" form for %i', (count) => {
    expect(pluralUk(count, FORMS)).toBe('задач');
  });

  it('ignores the sign and the fraction', () => {
    expect(pluralUk(-1, FORMS)).toBe('задача');
    expect(pluralUk(2.9, FORMS)).toBe('задачі');
  });
});

describe('[UC-02] formatPercent', () => {
  it.each([
    [0, `0${NBSP}%`],
    [0.35, `35${NBSP}%`],
    [0.704, `70${NBSP}%`],
    [0.705, `71${NBSP}%`],
    [1, `100${NBSP}%`],
  ])('shows the share %f as a whole percentage', (share, expected) => {
    expect(formatPercent(share)).toBe(expected);
  });

  it('never shows a chance above zero as 0 %', () => {
    expect(formatPercent(0.004)).toBe(`<1${NBSP}%`);
  });

  it('never shows a chance below one as 100 %', () => {
    expect(formatPercent(0.996)).toBe(`>99${NBSP}%`);
  });

  it('says "about" only where the text is not already a bound', () => {
    expect(formatAboutPercent(0.72)).toBe(`≈${NBSP}72${NBSP}%`);
    expect(formatAboutPercent(0.001)).toBe(`<1${NBSP}%`);
    expect(formatAboutPercent(0.999)).toBe(`>99${NBSP}%`);
  });
});

describe('dates and numbers', () => {
  const moment = new Date(2026, 2, 5, 9, 7);

  it('writes a date as dd.mm.yyyy', () => {
    expect(formatDate(moment)).toBe('05.03.2026');
  });

  it('adds the time of day where it matters', () => {
    expect(formatDateTime(moment)).toContain('05.03.2026');
    expect(formatDateTime(moment)).toContain('09:07');
  });

  it('writes a month by its name and the year', () => {
    expect(formatMonth(moment)).toBe('березень 2026');
  });

  it('does not shift a calendar month with the time zone', () => {
    expect(formatMonth(new Date(Date.UTC(2026, 8, 1)), true)).toBe('вересень 2026');
  });

  it('writes numbers the Ukrainian way without floating-point tails', () => {
    expect(formatNumber(0.1 + 0.2)).toBe('0,3');
    expect(plain(formatNumber(10000))).toBe('10 000');
  });
});

describe('startOfLocalDay', () => {
  it('reads the value of a date field as local midnight', () => {
    expect(startOfLocalDay('2026-03-05')).toEqual(new Date(2026, 2, 5));
  });

  it('adds days across the end of a month', () => {
    expect(startOfLocalDay('2026-01-31', 1)).toEqual(new Date(2026, 1, 1));
  });

  it.each(['', '05.03.2026', '2026-3-5', 'tomorrow'])('rejects "%s"', (value) => {
    expect(startOfLocalDay(value)).toBeNull();
  });
});

describe('isThemeMode', () => {
  it('accepts the three modes only', () => {
    expect(['system', 'light', 'dark'].every(isThemeMode)).toBe(true);
    expect([null, 'auto', 1].some(isThemeMode)).toBe(false);
  });
});
