/** Plain test data of forecasts. Builders return fresh objects; a test overrides what it is about. */
import { ForecastLink } from '../../app/domain/feedback/forecast-link';
import { ForecastListItem } from '../../app/domain/feedback/forecast-list-item';
import {
  AbstainedForecast,
  Analog,
  ForecastInput,
  NearestIssue,
  OkForecast,
} from '../../app/domain/forecasts/forecast';
import { ForecastRequest } from '../../app/domain/forecasts/forecast-request';

export const PROJECT_ID = '11111111-1111-1111-1111-111111111111';
export const OTHER_PROJECT_ID = '22222222-2222-2222-2222-222222222222';

export function analog(overrides: Partial<Analog> = {}): Analog {
  const rank = overrides.rank ?? 1;
  return {
    issueId: `issue-${rank}`,
    key: `DEMO-${rank}`,
    title: `Completed task ${rank}`,
    url: `https://demo.fake.local/browse/DEMO-${rank}`,
    issueType: 'Story',
    rank,
    similarity: 0.8,
    targetMinutes: 480,
    targetSource: 'worklog',
    originalEstimateMinutes: 360,
    completedAt: new Date('2026-09-15T10:00:00Z'),
    excluded: false,
    exclusionReason: null,
    exclusionNote: null,
    addedManually: false,
    whySimilar: { text: 0.9, labels: 0.5, area: 0.25 },
    ...overrides,
  };
}

export function nearestIssue(overrides: Partial<NearestIssue> = {}): NearestIssue {
  return {
    issueId: 'near-1',
    key: 'SMALL-1',
    title: 'The closest task',
    url: 'https://demo.fake.local/browse/SMALL-1',
    rank: 1,
    similarity: 0.4,
    targetMinutes: 120,
    targetSource: 'estimate',
    completedAt: new Date('2026-08-01T10:00:00Z'),
    ...overrides,
  };
}

export function forecastInput(overrides: Partial<ForecastInput> = {}): ForecastInput {
  return {
    title: 'Add export to CSV',
    description: 'The list needs an export button',
    issueType: 'Story',
    components: ['Backend'],
    labels: ['export'],
    userEstimateMinutes: 600,
    ...overrides,
  };
}

export function forecastLink(overrides: Partial<ForecastLink> = {}): ForecastLink {
  return {
    issueKey: 'DEMO-701',
    issueTitle: 'Add export to CSV',
    issueUrl: 'https://demo.fake.local/browse/DEMO-701',
    state: 'open',
    actualStatus: 'pending',
    unavailableReason: null,
    actualMinutes: null,
    filledAt: null,
    withinRange: null,
    ...overrides,
  };
}

export function completedLink(
  actualMinutes: number,
  withinRange: boolean,
  overrides: Partial<ForecastLink> = {},
): ForecastLink {
  return forecastLink({
    state: 'completed',
    actualStatus: 'available',
    actualMinutes,
    withinRange,
    filledAt: new Date('2026-11-20T12:00:00Z'),
    ...overrides,
  });
}

export function okForecast(overrides: Partial<OkForecast> = {}): OkForecast {
  return {
    id: 'forecast-1',
    projectId: PROJECT_ID,
    revision: 1,
    createdAt: new Date('2026-11-01T09:00:00Z'),
    updatedAt: new Date('2026-11-01T09:00:00Z'),
    asOf: new Date('2026-11-01T09:00:00Z'),
    input: forecastInput(),
    confidentInTask: false,
    model: { engine: 'cluster', version: '1.0' },
    nominalCoverage: 0.7,
    analogCount: 3,
    cluster: { size: 12, similarity: 0.72, merged: false },
    textMode: { requested: 'words', used: 'words', fallbackReason: null },
    analogSources: { worklog: 2, estimate: 1 },
    analogs: [analog({ rank: 1 }), analog({ rank: 2 }), analog({ rank: 3 })],
    userActions: { excluded: [], forced: [] },
    previous: null,
    link: null,
    actualStatus: 'notLinked',
    actualUnavailableReason: null,
    status: 'ok',
    range: { p15Minutes: 240, p50Minutes: 480, p85Minutes: 960 },
    confidence: 'medium',
    risk: { exceedProbability: 0.35, level: 'medium' },
    abstain: null,
    ...overrides,
  };
}

export function abstainedForecast(overrides: Partial<AbstainedForecast> = {}): AbstainedForecast {
  const base = okForecast();
  return {
    ...base,
    id: 'forecast-refused',
    analogCount: 0,
    cluster: null,
    analogs: [],
    analogSources: { worklog: 0, estimate: 0 },
    status: 'abstained',
    range: null,
    confidence: null,
    risk: null,
    abstain: {
      reason: 'tooFewIssues',
      analogCount: 2,
      requiredIssueCount: 5,
      nearestSources: { worklog: 1, estimate: 1 },
      nearest: [nearestIssue()],
    },
    ...overrides,
  };
}

export function listItem(overrides: Partial<ForecastListItem> = {}): ForecastListItem {
  return {
    id: 'forecast-1',
    title: 'Add export to CSV',
    createdAt: new Date(2026, 10, 1, 12, 0),
    status: 'ok',
    range: { p15Minutes: 240, p50Minutes: 480, p85Minutes: 960 },
    userEstimateMinutes: 600,
    link: null,
    ...overrides,
  };
}

export function forecastRequest(overrides: Partial<ForecastRequest> = {}): ForecastRequest {
  return {
    title: 'Add export to CSV',
    description: null,
    issueType: 'Story',
    components: [],
    labels: [],
    userEstimateMinutes: null,
    confidentInTask: false,
    ...overrides,
  };
}
