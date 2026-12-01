import { completedLink, forecastLink, listItem } from '../../../testing/fixtures/forecast';
import { isFinal } from './forecast-link';
import { applyListFilter } from './forecast-list-item';
import { NO_LIST_QUERY, localDay, selectRows, sortRows } from './list-view';
import { outcomeIcon, outcomeLabelKey, resolveOutcome, resultKindOf } from './outcome';
import { SEEN_RESULTS_MAX, updateSeenResults } from './seen-results';

const RANGE = { p15Minutes: 100, p50Minutes: 200, p85Minutes: 400 };

describe('[UC-04] outcome of a forecast', () => {
  const fact = (actualMinutes: number | null, withinRange: boolean | null = null) => ({
    actualMinutes,
    withinRange,
  });

  it('waits while there is no actual time', () => {
    expect(resolveOutcome(fact(null), RANGE)).toBe('pending');
  });

  it('believes the verdict "inside" of the API', () => {
    expect(resolveOutcome(fact(999, true), RANGE)).toBe('within');
  });

  it.each([
    [99, 'below'],
    [100, 'within'],
    [400, 'within'],
    [401, 'above'],
  ] as const)('reads %i minutes as "%s" when there is no verdict', (actual, expected) => {
    expect(resolveOutcome(fact(actual), RANGE)).toBe(expected);
  });

  it('never contradicts the verdict "outside"', () => {
    expect(resolveOutcome(fact(200, false), RANGE)).toBe('above');
    expect(resolveOutcome(fact(10, false), RANGE)).toBe('below');
  });

  it('says nothing about the direction without a range', () => {
    expect(resolveOutcome(fact(200, false), null)).toBe('pending');
  });

  it('names the states that have no outcome', () => {
    expect(resultKindOf('abstained', completedLink(1, true), null)).toBe('noForecast');
    expect(resultKindOf('ok', null, RANGE)).toBe('unlinked');
    expect(resultKindOf('ok', forecastLink({ actualStatus: 'unavailable' }), RANGE)).toBe('noFact');
    expect(resultKindOf('ok', completedLink(200, true), RANGE)).toBe('within');
  });

  it.each(['pending', 'within', 'below', 'above', 'noForecast', 'noFact', 'unlinked'] as const)(
    'gives "%s" a text and an icon, so colour is never alone',
    (kind) => {
      expect(outcomeLabelKey(kind)).toBe(`outcome.${kind}`);
      expect(outcomeIcon(kind)).not.toBe('');
    },
  );

  it('is final only once the issue is completed', () => {
    expect(isFinal(null)).toBe(false);
    expect(isFinal(forecastLink())).toBe(false);
    expect(isFinal(completedLink(1, true))).toBe(true);
  });
});

describe('[UC-04] "My forecasts": which rows and in what order', () => {
  const unlinked = listItem({ id: 'unlinked', title: 'Payment page' });
  const open = listItem({ id: 'open', link: forecastLink({ issueKey: 'DEMO-7' }) });
  const done = listItem({ id: 'done', link: completedLink(500, true) });
  const refused = listItem({ id: 'refused', status: 'abstained', range: null });
  const rows = [unlinked, open, done, refused];
  const ids = (items: readonly { id: string }[]) => items.map((item) => item.id);

  it.each([
    ['all', ['unlinked', 'open', 'done', 'refused']],
    ['withFact', ['done']],
    ['unlinked', ['unlinked', 'refused']],
    ['abstained', ['refused']],
  ] as const)('filter "%s"', (filter, expected) => {
    expect(ids(applyListFilter(rows, filter))).toEqual(expected);
  });

  it('searches the title without regard to case', () => {
    expect(ids(selectRows(rows, { ...NO_LIST_QUERY, search: '  PAYMENT ' }))).toEqual(['unlinked']);
  });

  it('searches the key of the linked issue', () => {
    expect(ids(selectRows(rows, { ...NO_LIST_QUERY, search: 'demo-7' }))).toEqual(['open', 'done']);
  });

  it('joins the filter and the search', () => {
    const query = { ...NO_LIST_QUERY, filter: 'withFact' as const, search: 'demo-701' };

    expect(ids(selectRows(rows, query))).toEqual(['done']);
  });

  it('takes both days of the period, in local time', () => {
    const early = listItem({ id: 'early', createdAt: new Date(2026, 9, 31, 23, 59) });
    const first = listItem({ id: 'first', createdAt: new Date(2026, 10, 1, 0, 0) });
    const last = listItem({ id: 'last', createdAt: new Date(2026, 10, 2, 23, 59) });
    const late = listItem({ id: 'late', createdAt: new Date(2026, 10, 3, 0, 0) });
    const query = { ...NO_LIST_QUERY, fromDay: '2026-11-01', toDay: '2026-11-02' };

    expect(ids(selectRows([early, first, last, late], query))).toEqual(['first', 'last']);
  });

  it('writes a local day as a date field does', () => {
    expect(localDay(new Date(2026, 0, 5, 23, 0))).toBe('2026-01-05');
  });

  it('orders by the date of creation in both directions', () => {
    const older = listItem({ id: 'older', createdAt: new Date(2026, 0, 1) });
    const newer = listItem({ id: 'newer', createdAt: new Date(2026, 1, 1) });

    expect(ids(sortRows([older, newer], { column: 'date', direction: 'desc' }))).toEqual([
      'newer',
      'older',
    ]);
    expect(ids(sortRows([newer, older], { column: 'date', direction: 'asc' }))).toEqual([
      'older',
      'newer',
    ]);
  });

  it.each(['asc', 'desc'] as const)(
    'keeps rows without a range at the end when sorting by range (%s)',
    (direction) => {
      const small = listItem({ id: 'small', range: { ...RANGE, p50Minutes: 10 } });
      const big = listItem({ id: 'big', range: { ...RANGE, p50Minutes: 90 } });

      const sorted = ids(sortRows([refused, big, small], { column: 'range', direction }));

      expect(sorted).toEqual(
        direction === 'asc' ? ['small', 'big', 'refused'] : ['big', 'small', 'refused'],
      );
    },
  );

  it('orders by result: facts first, then waiting, unlinked and refusals', () => {
    const sorted = sortRows(rows, { column: 'result', direction: 'asc' });

    expect(ids(sorted)).toEqual(['done', 'open', 'unlinked', 'refused']);
  });

  it('does not reorder the list it was given', () => {
    const given = [refused, unlinked];

    sortRows(given, { column: 'result', direction: 'asc' });

    expect(ids(given)).toEqual(['refused', 'unlinked']);
  });
});

describe('[UC-04] new results since the last visit', () => {
  const done = (id: string) => listItem({ id, link: completedLink(100, true) });

  it('marks nothing as new on the first look', () => {
    const update = updateSeenResults([done('a')], null);

    expect(update.fresh.size).toBe(0);
    expect(update.seen).toEqual(['a']);
  });

  it('marks the facts that appeared since the last visit', () => {
    const update = updateSeenResults([done('a'), done('b'), listItem({ id: 'c' })], ['a']);

    expect([...update.fresh]).toEqual(['b']);
    expect(update.seen).toEqual(['a', 'b']);
  });

  it('keeps no more ids than the limit', () => {
    const seen = Array.from({ length: SEEN_RESULTS_MAX }, (_, index) => `old-${index}`);

    expect(updateSeenResults([done('new')], seen).seen).toHaveLength(SEEN_RESULTS_MAX);
  });
});
