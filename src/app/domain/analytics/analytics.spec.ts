import { biasOf, bucketLabel, idealBoundary, logBounds } from './calibration-chart';
import { isTypeAccuracyEmpty, TypeAccuracyReport } from './calibration-report';
import { DataCoverageReport, isDataCoverageEmpty } from './data-coverage-report';
import { isEstimationEmpty } from './estimation-report';
import { HiddenGroup, resolveHidden } from './group-stat';
import { formatMonthKey } from './month-label';
import { formatRatio } from './ratio';
import { isTrustEmpty, TrustReport } from './trust-report';
import { hiddenGroups, visibleGroups } from './visible';

describe('[UC-06] hidden groups', () => {
  it('hides a group the API marks as hidden, whatever it sends', () => {
    expect(resolveHidden(true, [1, 2])).toBe(true);
  });

  it('hides a group with no figure at all', () => {
    expect(resolveHidden(false, [null, null])).toBe(true);
    expect(resolveHidden(undefined, [])).toBe(true);
  });

  it('shows a group with at least one figure, even a zero', () => {
    expect(resolveHidden(false, [null, 0])).toBe(false);
  });

  it('separates shown and hidden groups in the order of the API', () => {
    const groups: ({ key: string; hidden: false } | HiddenGroup)[] = [
      { key: 'a', hidden: false },
      { key: 'b', hidden: true },
      { key: 'c', hidden: false },
    ];

    expect(visibleGroups(groups).map((group) => group.key)).toEqual(['a', 'c']);
    expect(hiddenGroups(groups).map((group) => group.key)).toEqual(['b']);
  });
});

describe('[UC-07] calibration chart', () => {
  it.each([
    [{ from: null, to: 0.25, count: 1 }, '< 0,25'],
    [{ from: 0.71, to: 1, count: 1 }, '0,71–1,00'],
    [{ from: 4, to: null, count: 1 }, '≥ 4,00'],
    [{ from: null, to: null, count: 1 }, ''],
  ])('labels the bucket %j', (bucket, label) => {
    expect(bucketLabel(bucket)).toBe(label);
  });

  it('finds where "actual equals P50" lies', () => {
    const buckets = [
      { from: null, to: 1, count: 1 },
      { from: 1, to: 2, count: 1 },
    ];

    expect(idealBoundary(buckets)).toBe(1);
    expect(idealBoundary([buckets[0]])).toBeNull();
  });

  it.each([
    [1.006, 'longer'],
    [1.004, 'none'],
    [1, 'none'],
    [0.994, 'shorter'],
  ] as const)('reads the median %f as "%s", in step with the shown number', (median, bias) => {
    expect(biasOf(median)).toBe(bias);
  });

  it('uses one range for both logarithmic axes', () => {
    const bounds = logBounds([
      { p15Minutes: 120, p50Minutes: 200, p85Minutes: 600, actualMinutes: 0 },
    ]);

    expect(bounds?.min).toBeCloseTo(100);
    expect(bounds?.max).toBeCloseTo(720);
  });

  it('has no axis without a positive value', () => {
    expect(logBounds([])).toBeNull();
    expect(
      logBounds([{ p15Minutes: 0, p50Minutes: 0, p85Minutes: 0, actualMinutes: 0 }]),
    ).toBeNull();
  });
});

describe('[UC-07] empty reports', () => {
  it('is empty only when there are no months and nothing is hidden', () => {
    const report = (groups: number, hidden: number) =>
      ({ groups: Array(groups).fill({}), hiddenGroupCount: hidden }) as unknown as TrustReport;

    expect(isTrustEmpty(report(0, 0))).toBe(true);
    expect(isTrustEmpty(report(0, 2))).toBe(false);
    expect(isTrustEmpty(report(1, 0))).toBe(false);
  });

  it.each([
    ['noData', 1, true],
    ['ok', 0, true],
    ['ok', 1, false],
    ['hidden', 0, false],
  ] as const)('reads a report "%s" with %i rows as empty: %s', (status, rows, empty) => {
    const types = Array(rows).fill({});

    expect(isTypeAccuracyEmpty({ status, types } as unknown as TypeAccuracyReport)).toBe(empty);
    expect(isDataCoverageEmpty({ status, types } as unknown as DataCoverageReport)).toBe(empty);
  });

  it('is empty without estimation groups', () => {
    expect(
      isEstimationEmpty({
        groupBy: 'type',
        factor: 1.5,
        groups: [],
        systematicUnderestimation: null,
      }),
    ).toBe(true);
  });
});

describe('[UC-06] labels', () => {
  it('writes a month key as a month and a year', () => {
    expect(formatMonthKey('2026-09')).toBe('вересень 2026');
  });

  it.each(['2026-13', 'Story', ''])('shows "%s" as it is', (key) => {
    expect(formatMonthKey(key)).toBe(key);
  });

  it('writes a ratio with two decimals', () => {
    expect(formatRatio(1.125)).toBe('1,13');
    expect(formatRatio(1)).toBe('1,00');
  });
});
