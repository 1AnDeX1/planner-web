import { abstainedForecast, analog, okForecast } from '../../../testing/fixtures/forecast';
import { buildChartPoints, chartValue } from './analog-chart';
import { diffForecasts, snapshotOf, snapshotOfPrevious } from './forecast-diff';

describe('[UC-03] "was -> now"', () => {
  const current = snapshotOf(okForecast());

  it('has nothing to compare without a previous revision', () => {
    expect(diffForecasts(null, current)).toBeNull();
  });

  it('sees no change between equal numbers', () => {
    expect(diffForecasts(current, current)?.anyChanged).toBe(false);
  });

  it('marks only the numbers that differ', () => {
    const previous = { ...current, range: { p15Minutes: 240, p50Minutes: 500, p85Minutes: 960 } };

    const diff = diffForecasts(previous, current);

    expect(diff?.p50).toEqual({ from: 500, to: 480, changed: true });
    expect(diff?.p15.changed).toBe(false);
    expect(diff?.anyChanged).toBe(true);
  });

  it('counts a range that appeared or disappeared as a change', () => {
    const diff = diffForecasts(current, snapshotOf(abstainedForecast()));

    expect(diff?.p15).toEqual({ from: 240, to: null, changed: true });
    expect(diff?.confidence.changed).toBe(true);
  });

  it('does not report a change of confidence it does not know', () => {
    const previous = snapshotOfPrevious(
      { revision: 1, range: current.range, riskLevel: 'medium', exceedProbability: 0.35 },
      undefined,
    );

    const diff = diffForecasts(previous, current);

    expect(diff?.confidence.changed).toBe(false);
    expect(diff?.anyChanged).toBe(false);
  });

  it.each([
    [0.354, false],
    [0.36, true],
  ])('compares the risk as the whole percent it shows (%f)', (probability, changed) => {
    const previous = { ...current, exceedProbability: probability };

    expect(diffForecasts(previous, current)?.exceedProbability.changed).toBe(changed);
  });

  it('has no risk in the snapshot of a forecast without an estimate', () => {
    expect(snapshotOf(okForecast({ risk: null }))).toMatchObject({
      riskLevel: null,
      exceedProbability: null,
    });
  });
});

describe('[UC-03] analog chart values', () => {
  it('converts minutes to the unit of the axis', () => {
    expect(chartValue(90, 'hours', 480)).toBe(1.5);
    expect(chartValue(720, 'days', 480)).toBe(1.5);
  });

  it('falls back to hours without a working day', () => {
    expect(chartValue(720, 'days', 0)).toBe(12);
  });

  it('gives one point per analog and keeps the exclusion flag', () => {
    const points = buildChartPoints([analog({ rank: 1, excluded: true })], 'hours', 480);

    expect(points).toEqual([
      expect.objectContaining({ issueId: 'issue-1', value: 8, excluded: true }),
    ]);
    expect(points[0].completedAt).toBe(Date.parse('2026-09-15T10:00:00Z'));
  });
});
