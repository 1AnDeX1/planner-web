import {
  Json,
  abstainedForecastDto,
  analogDto,
  forecastDto,
  listItemDto,
  pageDto,
} from '../../../../testing/fixtures/dto';
import {
  AccuracyProfileDto,
  ForecastDto,
  PagedResultOfForecastListItemDto,
} from '../generated/api';
import { mapAccuracy, mapCandidate, mapForecastListPage } from './feedback.mapper';
import { mapForecast } from './forecast.mapper';
import { toRecalculateRequest } from './recalculate-request.mapper';

const map = (overrides: Json = {}) => mapForecast(ForecastDto.fromJS(forecastDto(overrides)));

describe('[UC-02] forecast mapper', () => {
  it('copies the numbers of a forecast and turns date-times into dates', () => {
    const forecast = map();

    expect(forecast).toMatchObject({
      id: 'f-1',
      status: 'ok',
      range: { p15Minutes: 240, p50Minutes: 480, p85Minutes: 960 },
      confidence: 'high',
      risk: { exceedProbability: 0.25, level: 'low' },
      confidentInTask: true,
      cluster: { size: 9, similarity: 0.66, merged: true },
      textMode: { requested: 'claude', used: 'words', fallbackReason: 'noKey' },
      link: null,
    });
    expect(forecast.createdAt).toEqual(new Date('2026-11-01T09:00:00Z'));
    expect(forecast.analogs[0].whySimilar).toEqual({ text: 0.9, labels: 0.4, area: 0.1 });
  });

  it('maps a refusal without a range', () => {
    const forecast = mapForecast(ForecastDto.fromJS(abstainedForecastDto()));

    expect(forecast).toMatchObject({ status: 'abstained', range: null, risk: null });
    expect(forecast.abstain).toMatchObject({ reason: 'noSimilar', requiredIssueCount: 5 });
    expect(forecast.abstain?.nearest[0].targetSource).toBe('estimate');
  });

  it.each<[string, Json]>([
    ['an unknown status', { status: 'draft' }],
    ['a result without a range', { p50Minutes: null }],
    ['a result without a confidence', { confidence: null }],
    ['a refusal without its reasons', { status: 'abstained', abstain: undefined }],
    ['an unknown actual status', { actualStatus: 'soon' }],
    ['an unknown risk level', { risk: { exceedProbability: 0.1, level: 'huge' } }],
  ])('refuses %s as an unexpected answer', (_what, overrides) => {
    expect(() => map(overrides)).toThrow(
      expect.objectContaining({ code: 'client.unexpected' }) as unknown as Error,
    );
  });

  it('accepts a forecast of the earlier engine without cluster and breakdown', () => {
    const forecast = map({
      cluster: null,
      textMode: null,
      analogs: [analogDto({ whySimilar: null })],
      risk: undefined,
    });

    expect(forecast).toMatchObject({ cluster: null, textMode: null, risk: null });
    expect(forecast.analogs[0].whySimilar).toBeNull();
  });

  it('keeps no assignee even if the server sent one', () => {
    const forecast = map({ analogs: [analogDto({ assignee: 'Some Person' })] });

    expect(JSON.stringify(forecast.analogs)).not.toContain('Some Person');
  });

  it('[UC-03] reads the stored actions of the user', () => {
    const forecast = map({
      userActions: {
        excluded: [{ issueId: 'a', reason: null, note: 'kept' }],
        forced: ['b'],
      },
    });

    expect(forecast.userActions).toEqual({
      excluded: [{ issueId: 'a', reason: null, note: 'kept' }],
      forced: ['b'],
    });
  });

  it('[UC-03] treats an answer without actions as nothing stored', () => {
    expect(map({ userActions: undefined }).userActions).toEqual({ excluded: [], forced: [] });
  });

  it('[UC-03] refuses an exclusion reason it could not send back', () => {
    const userActions = { excluded: [{ issueId: 'a', reason: 'boring' }], forced: [] };

    expect(() => map({ userActions })).toThrow();
  });

  it('[UC-03] maps the previous revision for "was -> now"', () => {
    const forecast = map({ previous: { revision: 1, p15Minutes: null, riskLevel: null } });

    expect(forecast.previous).toEqual({
      revision: 1,
      range: null,
      riskLevel: null,
      exceedProbability: null,
    });
  });

  it('[UC-04] maps a link to an open issue', () => {
    const forecast = map({ linkedExternalKey: 'DEMO-5', actualStatus: 'pending' });

    expect(forecast.link).toMatchObject({
      issueKey: 'DEMO-5',
      state: 'open',
      actualMinutes: null,
      withinRange: null,
    });
  });

  it('[UC-04] maps the actual time of a completed issue and only a web address', () => {
    const forecast = map({
      linkedExternalKey: 'DEMO-5',
      linkedIssue: { key: 'DEMO-5', title: 'Done', url: 'javascript:alert(1)' },
      actualStatus: 'available',
      actual: { effortMinutes: 300, filledAt: '2026-11-20T00:00:00Z', withinRange: true },
    });

    expect(forecast.link).toMatchObject({
      issueTitle: 'Done',
      issueUrl: null,
      state: 'completed',
      actualMinutes: 300,
      withinRange: true,
    });
  });
});

describe('[UC-03] recalculation request', () => {
  it('sends the whole state, also when it is empty', () => {
    const body = toRecalculateRequest({ excluded: [], forced: [], userEstimateMinutes: null });

    expect(JSON.parse(JSON.stringify(body))).toEqual({
      excluded: [],
      forced: [],
      userEstimateMinutes: null,
    });
  });

  it('refuses to send a reason outside the contract', () => {
    const state = {
      excluded: [{ issueId: 'a', reason: 'too_old' as never, note: null }],
      forced: [],
      userEstimateMinutes: null,
    };

    expect(() => toRecalculateRequest(state)).toThrow();
  });
});

describe('[UC-04] list mapper', () => {
  const list = (overrides: Json) =>
    mapForecastListPage(PagedResultOfForecastListItemDto.fromJS(pageDto([listItemDto(overrides)])))
      .items[0];

  it('keeps nulls as nulls', () => {
    expect(list({})).toMatchObject({ link: null, userEstimateMinutes: null });
  });

  it('builds the link of a row from the key and the actual time', () => {
    const item = list({
      linkedExternalKey: 'DEMO-7',
      actualEffortMinutes: 90,
      actualStatus: 'available',
      withinRange: false,
    });

    expect(item.link).toMatchObject({
      state: 'completed',
      actualMinutes: 90,
      withinRange: false,
      issueTitle: null,
    });
  });

  it('reads no verdict without an actual time', () => {
    const item = list({ linkedExternalKey: 'DEMO-7', actualStatus: 'pending', withinRange: true });

    expect(item.link?.withinRange).toBeNull();
  });
});

describe('[UC-05] accuracy mapper', () => {
  it('copies the figures without adding any, and keeps nulls', () => {
    const profile = mapAccuracy(
      AccuracyProfileDto.fromJS({
        projectId: 'p-1',
        minSamples: 5,
        factor: 1.5,
        forecasts: {
          status: 'insufficientData',
          count: null,
          withinRangeShare: null,
          nominalCoverage: 0.7,
        },
        estimates: {
          status: 'notLinked',
          issueCount: null,
          medianActualToEstimate: null,
          overrunShare: null,
          withinFactorShare: null,
        },
        points: [{ p15Minutes: 1, p50Minutes: 2, p85Minutes: 3, actualEffortMinutes: 4 }],
      }),
    );

    expect(profile.forecasts).toEqual({
      status: 'insufficientData',
      count: null,
      withinRangeShare: null,
      nominalCoverage: 0.7,
    });
    expect(profile.points).toEqual([
      { p15Minutes: 1, p50Minutes: 2, p85Minutes: 3, actualMinutes: 4 },
    ]);
  });

  it('keeps only the id and the name of an account candidate', () => {
    const candidate = mapCandidate({
      externalAccountId: 'acc-1',
      displayName: 'Person',
      email: 'person@example.test',
    } as never);

    expect(candidate).toEqual({ id: 'acc-1', displayName: 'Person' });
  });
});
