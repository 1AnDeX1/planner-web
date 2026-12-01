import { batchOutcome, BacklogBatchItem } from './backlog';
import { capacityFromFactors, formatCapacity, parseCapacity, parseDecimal } from './capacity-input';
import { capacityAxis, toAxisValue } from './sprint-chart';
import {
  EMPTY_DRAFT,
  SprintDraft,
  appendTasks,
  calculationKey,
  calculationOf,
  freeSlots,
  moveShownTask,
  sameDraft,
} from './sprint-draft';
import {
  MAX_PLAN_TASKS,
  SprintResult,
  asSprintConfidence,
  asSprintExcluded,
  hasEstimatesForMost,
  recommendedPrefix,
} from './sprint-plan';

describe('[UC-11] capacity of a sprint', () => {
  it.each([
    ['80', 'hours', 4800],
    ['7,5', 'hours', 450],
    ['10', 'days', 4800],
    ['1.5', 'days', 720],
  ] as const)('reads "%s" in %s as %i minutes', (text, unit, minutes) => {
    expect(parseCapacity(text, unit, 480)).toEqual({ kind: 'ok', minutes });
  });

  it('reads days as hours without a working day', () => {
    expect(parseCapacity('2', 'days', 0)).toEqual({ kind: 'ok', minutes: 120 });
  });

  it('treats an empty field as no capacity', () => {
    expect(parseCapacity(' ', 'hours', 480)).toEqual({ kind: 'empty' });
  });

  it.each([
    ['-5', 'out_of_range'],
    ['0', 'out_of_range'],
    ['99999999999', 'out_of_range'],
    ['eight', 'invalid_format'],
  ] as const)('rejects "%s" as %s', (text, code) => {
    expect(parseCapacity(text, 'hours', 480)).toEqual({ kind: 'invalid', code });
  });

  it('allows spaces between thousands', () => {
    expect(parseDecimal('1 200,5')).toBe(1200.5);
  });

  it('writes minutes back in the chosen unit', () => {
    expect(formatCapacity(450, 'hours', 480)).toBe('7,5');
    expect(formatCapacity(720, 'days', 480)).toBe('1,5');
    expect(formatCapacity(null, 'hours', 480)).toBe('');
  });

  it('multiplies people, days, the share and the working day', () => {
    const factors = { people: '3', days: '10', sharePercent: '70' };

    expect(capacityFromFactors(factors, 480)).toBe(3 * 10 * 0.7 * 480);
  });

  it.each([
    { people: '', days: '10', sharePercent: '70' },
    { people: '3', days: 'ten', sharePercent: '70' },
    { people: '3', days: '10', sharePercent: '101' },
    { people: '0', days: '10', sharePercent: '70' },
  ])('gives no capacity for %j', (factors) => {
    expect(capacityFromFactors(factors, 480)).toBeNull();
  });
});

describe('[UC-11] draft of a plan', () => {
  const draft = (overrides: Partial<SprintDraft> = {}): SprintDraft => ({
    ...EMPTY_DRAFT,
    name: 'Sprint 1',
    capacityMinutes: 4800,
    forecastIds: ['a', 'b'],
    ...overrides,
  });

  it('starts empty with the confidence of 0.85', () => {
    expect(EMPTY_DRAFT).toMatchObject({ confidence: 0.85, capacityMinutes: null });
  });

  it('sees the order of the tasks as a change', () => {
    expect(sameDraft(draft(), draft())).toBe(true);
    expect(sameDraft(draft(), draft({ forecastIds: ['b', 'a'] }))).toBe(false);
    expect(sameDraft(draft(), draft({ name: 'Other' }))).toBe(false);
  });

  it('can be calculated only with a capacity and a task', () => {
    expect(calculationOf(draft({ capacityMinutes: null }), null)).toBeNull();
    expect(calculationOf(draft({ forecastIds: [] }), null)).toBeNull();
    expect(calculationOf(draft(), 5000)).toEqual({
      capacityMinutes: 4800,
      confidence: 0.85,
      iterations: 5000,
      forecastIds: ['a', 'b'],
    });
  });

  it('gives equal keys to equal numbers and ignores the name', () => {
    const key = (value: SprintDraft) => {
      const calculation = calculationOf(value, null);
      return calculation === null ? '' : calculationKey(calculation);
    };

    expect(key(draft())).toBe(key(draft({ name: 'Renamed' })));
    expect(key(draft())).not.toBe(key(draft({ confidence: 0.5 })));
    expect(key(draft())).not.toBe(key(draft({ forecastIds: ['b', 'a'] })));
  });

  it('adds tasks at the end without duplicates', () => {
    expect(appendTasks(['a'], ['b', 'a', 'c'])).toEqual(['a', 'b', 'c']);
  });

  it(`holds at most ${MAX_PLAN_TASKS} tasks`, () => {
    const full = Array.from({ length: MAX_PLAN_TASKS - 1 }, (_, index) => `t${index}`);

    expect(appendTasks(full, ['x', 'y'])).toHaveLength(MAX_PLAN_TASKS);
    expect(freeSlots(full)).toBe(1);
    expect(freeSlots([...full, 'x', 'y'])).toBe(0);
  });

  it('moves a shown task and leaves the hidden ones in their places', () => {
    const shown = (id: string) => id !== 'hidden';

    expect(moveShownTask(['a', 'hidden', 'b', 'c'], shown, 2, 0)).toEqual([
      'c',
      'hidden',
      'a',
      'b',
    ]);
  });

  it.each([
    [0, 0],
    [-1, 0],
    [0, 5],
    [5, 0],
  ])('ignores the move from %i to %i', (from, to) => {
    const ids = ['a', 'b'];

    expect(moveShownTask(ids, () => true, from, to)).toBe(ids);
  });
});

describe('[UC-11] result of a plan', () => {
  const result = (overrides: Partial<SprintResult> = {}): SprintResult => ({
    p15Minutes: 100,
    p50Minutes: 200,
    p85Minutes: 300,
    pFit: 0.8,
    recommendedCount: 1,
    humanEstimateSumMinutes: 150,
    itemsWithHumanEstimate: 2,
    prefixes: [
      { forecastId: 'a', count: 1, pFit: 0.95 },
      { forecastId: 'b', count: 2, pFit: 0.8 },
    ],
    items: [],
    excluded: [],
    distribution: [],
    ...overrides,
  });

  it('accepts only the confidence levels of the contract', () => {
    expect(asSprintConfidence(0.7)).toBe(0.7);
    expect(asSprintConfidence(0.8)).toBeNull();
  });

  it('reads an excluded task of a problem answer', () => {
    expect(
      asSprintExcluded({
        forecastId: 'a',
        position: 2,
        reason: 'refused',
        abstainReason: 'noSimilar',
      }),
    ).toEqual({ forecastId: 'a', position: 2, reason: 'refused', abstainReason: 'noSimilar' });
  });

  it('keeps no unknown reason of a refusal', () => {
    const entry = { forecastId: 'a', position: 1, reason: 'sampleUnavailable', abstainReason: 'x' };

    expect(asSprintExcluded(entry)?.abstainReason).toBeNull();
  });

  it.each([
    null,
    'text',
    { position: 1, reason: 'refused' },
    { forecastId: 'a', position: '1', reason: 'refused' },
    { forecastId: 'a', position: 1, reason: 'unknown' },
  ])('drops the entry %j', (value) => {
    expect(asSprintExcluded(value)).toBeNull();
  });

  it('compares the estimates only when most tasks have one', () => {
    const items = (count: number) => Array(count).fill({}) as SprintResult['items'];

    expect(hasEstimatesForMost(result({ items: items(3), itemsWithHumanEstimate: 2 }))).toBe(true);
    expect(hasEstimatesForMost(result({ items: items(4), itemsWithHumanEstimate: 2 }))).toBe(false);
  });

  it('finds the point of the recommended tasks', () => {
    expect(recommendedPrefix(result())?.pFit).toBe(0.95);
    expect(recommendedPrefix(result({ recommendedCount: 0 }))).toBeNull();
  });
});

describe('[UC-11] axes of the charts of a plan', () => {
  it('draws minutes in hours or working days', () => {
    expect(toAxisValue(960, 'hours', 480)).toBe(16);
    expect(toAxisValue(960, 'days', 480)).toBe(2);
    expect(toAxisValue(960, 'days', 0)).toBe(16);
  });

  it('holds the distribution and the capacity', () => {
    const points = [
      { minutes: 100, probability: 0 },
      { minutes: 200, probability: 1 },
    ];

    expect(capacityAxis(points, 600)).toEqual({ min: 80, max: 620 });
  });

  it('has no axis without points', () => {
    expect(capacityAxis([], 600)).toBeNull();
  });
});

describe('[UC-12] outcome of one key of a backlog batch', () => {
  const item = (overrides: Partial<BacklogBatchItem>): BacklogBatchItem => ({
    key: 'DEMO-1',
    forecastId: 'f',
    forecastStatus: 'ok',
    reused: false,
    error: null,
    ...overrides,
  });

  it.each([
    [{}, 'success'],
    [{ forecastStatus: 'abstained' as const }, 'refused'],
    [{ forecastId: null, forecastStatus: null }, 'failed'],
  ])('is %j → %s', (overrides, outcome) => {
    expect(batchOutcome(item(overrides))).toBe(outcome);
  });
});
