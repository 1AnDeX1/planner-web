import { abstainedForecast, analog, okForecast } from '../../../testing/fixtures/forecast';
import {
  activeAnalogs,
  applyRecalcState,
  excludedAnalogs,
  excludedOutsideList,
  safeTrackerUrl,
} from './analog';
import {
  EMPTY_RECALC_STATE,
  RecalcState,
  addForced,
  excludeAnalog,
  fromForecast,
  recalcStateEquals,
  restoreAllAnalogs,
  restoreAnalog,
  setEstimate,
} from './recalc-state';

const state = (overrides: Partial<RecalcState> = {}): RecalcState => ({
  ...EMPTY_RECALC_STATE,
  ...overrides,
});

describe('[UC-03] recalculation state', () => {
  it('excludes an analog with a reason and no note', () => {
    expect(excludeAnalog(state(), 'a', 'anomaly').excluded).toEqual([
      { issueId: 'a', reason: 'anomaly', note: null },
    ]);
  });

  it('only changes the reason when excluding again, keeping the stored note', () => {
    const before = state({ excluded: [{ issueId: 'a', reason: 'tooOld', note: 'from 2019' }] });

    expect(excludeAnalog(before, 'a', 'other').excluded).toEqual([
      { issueId: 'a', reason: 'other', note: 'from 2019' },
    ]);
  });

  it('does not change the state it was given', () => {
    const before = state();

    excludeAnalog(before, 'a', 'other');

    expect(before.excluded).toEqual([]);
  });

  it('restores one analog', () => {
    const before = excludeAnalog(excludeAnalog(state(), 'a', 'other'), 'b', 'other');

    expect(restoreAnalog(before, 'a').excluded.map((entry) => entry.issueId)).toEqual(['b']);
  });

  it('returns the same object when there is nothing to restore', () => {
    const before = state({ forced: ['x'] });

    expect(restoreAnalog(before, 'a')).toBe(before);
    expect(restoreAllAnalogs(before)).toBe(before);
  });

  it('restores all exclusions and keeps added issues and the estimate', () => {
    const before = state({
      excluded: [{ issueId: 'a', reason: null, note: null }],
      forced: ['x'],
      userEstimateMinutes: 60,
    });

    expect(restoreAllAnalogs(before)).toEqual(state({ forced: ['x'], userEstimateMinutes: 60 }));
  });

  it('adds a forced issue once', () => {
    const once = addForced(state(), 'x');

    expect(addForced(once, 'x')).toBe(once);
    expect(once.forced).toEqual(['x']);
  });

  it('sets and clears the estimate', () => {
    const withEstimate = setEstimate(state(), 90);

    expect(withEstimate.userEstimateMinutes).toBe(90);
    expect(setEstimate(withEstimate, 90)).toBe(withEstimate);
    expect(setEstimate(withEstimate, null).userEstimateMinutes).toBeNull();
  });

  it('compares states regardless of the order of the lists', () => {
    const first = excludeAnalog(excludeAnalog(addForced(state(), 'x'), 'a', 'other'), 'b', 'other');
    const second = addForced(
      excludeAnalog(excludeAnalog(state(), 'b', 'other'), 'a', 'other'),
      'x',
    );

    expect(recalcStateEquals(first, second)).toBe(true);
  });

  it.each([
    ['reason', excludeAnalog(state(), 'a', 'anomaly')],
    ['forced issues', addForced(excludeAnalog(state(), 'a', 'other'), 'y')],
    ['estimate', setEstimate(excludeAnalog(state(), 'a', 'other'), 5)],
  ])('sees a different %s', (_what, other) => {
    expect(recalcStateEquals(excludeAnalog(state(), 'a', 'other'), other)).toBe(false);
  });

  it('reads the state the server stored, also for a refusal without analogs', () => {
    const refused = abstainedForecast({
      userActions: { excluded: [{ issueId: 'a', reason: 'other', note: null }], forced: ['x'] },
    });

    expect(fromForecast(refused)).toEqual({
      excluded: [{ issueId: 'a', reason: 'other', note: null }],
      forced: ['x'],
      userEstimateMinutes: 600,
    });
  });

  it('does not read the state from the flags of the analogs', () => {
    const forecast = okForecast({ analogs: [analog({ rank: 1, excluded: true })] });

    expect(fromForecast(forecast).excluded).toEqual([]);
  });
});

describe('[UC-03] analogs', () => {
  const list = [
    analog({ rank: 3 }),
    analog({ rank: 1 }),
    analog({ rank: 2, excluded: true, exclusionReason: 'tooOld' }),
  ];

  it('splits active and excluded analogs, nearest first', () => {
    expect(activeAnalogs(list).map((item) => item.rank)).toEqual([1, 3]);
    expect(excludedAnalogs(list).map((item) => item.rank)).toEqual([2]);
  });

  it('lays the wanted state over the list of the server', () => {
    const wanted = state({
      excluded: [{ issueId: 'issue-1', reason: 'anomaly', note: 'n' }],
      forced: ['issue-3'],
    });

    const shown = applyRecalcState(list, wanted);

    expect(shown.map((item) => item.excluded)).toEqual([false, true, false]);
    expect(shown[1]).toMatchObject({ exclusionReason: 'anomaly', exclusionNote: 'n' });
    expect(shown[0].addedManually).toBe(true);
    expect(shown[2]).toMatchObject({ excluded: false, exclusionReason: null });
  });

  it('keeps an analog the server marks as added by hand', () => {
    const shown = applyRecalcState([analog({ addedManually: true })], state());

    expect(shown[0].addedManually).toBe(true);
  });

  it('finds the exclusions that have no analog to show them', () => {
    const wanted = state({
      excluded: [
        { issueId: 'issue-1', reason: 'other', note: null },
        { issueId: 'gone', reason: null, note: null },
      ],
    });

    expect(excludedOutsideList(list, wanted).map((entry) => entry.issueId)).toEqual(['gone']);
  });
});

describe('[UC-03] safeTrackerUrl', () => {
  it.each(['https://jira.example.test/browse/A-1', 'http://tracker.local/A-1'])(
    'opens the web address %s',
    (url) => {
      expect(safeTrackerUrl(url)).toBe(url);
    },
  );

  it.each(['javascript:alert(1)', 'data:text/html,x', 'ftp://host/file', 'not a url', ''])(
    'refuses "%s"',
    (url) => {
      expect(safeTrackerUrl(url)).toBeNull();
    },
  );
});
