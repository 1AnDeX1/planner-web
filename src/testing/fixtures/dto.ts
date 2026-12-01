/**
 * Answers of the API as plain JSON (the shapes of `contract/planner.v1.json`), for the tests of the
 * adapters and mappers. Every builder returns a fresh object; a test overrides what it is about.
 */
export type Json = Record<string, unknown>;

export function analogDto(overrides: Json = {}): Json {
  return {
    issueId: 'issue-1',
    key: 'DEMO-1',
    title: 'Completed task',
    url: 'https://demo.fake.local/browse/DEMO-1',
    issueType: 'Story',
    rank: 1,
    similarity: 0.81,
    targetMinutes: 480,
    targetSource: 'worklog',
    originalEstimateMinutes: null,
    completedAt: '2026-09-15T10:00:00Z',
    excluded: false,
    exclusionReason: null,
    exclusionNote: null,
    addedManually: false,
    whySimilar: { text: 0.9, labels: 0.4, area: 0.1 },
    ...overrides,
  };
}

export function forecastDto(overrides: Json = {}): Json {
  return {
    id: 'f-1',
    projectId: 'p-1',
    revision: 2,
    createdAt: '2026-11-01T09:00:00Z',
    updatedAt: '2026-11-02T09:00:00Z',
    asOf: '2026-11-02T09:00:00Z',
    input: {
      title: 'Add export',
      description: null,
      issueType: 'Story',
      components: ['Backend'],
      labels: [],
      userEstimateMinutes: 600,
    },
    status: 'ok',
    p15Minutes: 240,
    p50Minutes: 480,
    p85Minutes: 960,
    confidence: 'high',
    risk: { exceedProbability: 0.25, level: 'low' },
    analogCount: 1,
    cluster: { size: 9, similarity: 0.66, merged: true },
    textMode: { requested: 'claude', used: 'words', fallbackReason: 'noKey' },
    model: { engine: 'cluster', version: '1.2' },
    nominalCoverage: 0.7,
    analogs: [analogDto()],
    userActions: { excluded: [], forced: [] },
    actualStatus: 'notLinked',
    actualUnavailableReason: null,
    analogSources: { worklog: 1, estimate: 0 },
    confidentInTask: true,
    ...overrides,
  };
}

export function abstainedForecastDto(overrides: Json = {}): Json {
  return forecastDto({
    status: 'abstained',
    p15Minutes: null,
    p50Minutes: null,
    p85Minutes: null,
    confidence: null,
    risk: undefined,
    cluster: null,
    analogs: [],
    abstain: {
      reason: 'noSimilar',
      analogCount: 1,
      requiredIssueCount: 5,
      nearestSources: { worklog: 0, estimate: 1 },
      nearest: [
        {
          issueId: 'n-1',
          key: 'SMALL-1',
          title: 'Near task',
          url: 'https://demo.fake.local/browse/SMALL-1',
          rank: 1,
          similarity: 0.2,
          targetMinutes: 60,
          targetSource: 'estimate',
          completedAt: '2026-08-01T00:00:00Z',
        },
      ],
    },
    ...overrides,
  });
}

export function listItemDto(overrides: Json = {}): Json {
  return {
    id: 'f-1',
    title: 'Add export',
    createdAt: '2026-11-01T09:00:00Z',
    status: 'ok',
    p15Minutes: 240,
    p50Minutes: 480,
    p85Minutes: 960,
    userEstimateMinutes: null,
    linkedExternalKey: null,
    actualEffortMinutes: null,
    actualStatus: 'notLinked',
    actualUnavailableReason: null,
    withinRange: null,
    ...overrides,
  };
}

export function pageDto(items: readonly Json[], overrides: Json = {}): Json {
  return { items, page: 1, pageSize: 20, totalCount: items.length, ...overrides };
}

export function syncScheduleDto(overrides: Json = {}): Json {
  return {
    autoSyncMode: 'daily',
    nextRunAt: '2026-11-30T02:00:00Z',
    lastSuccessAt: '2026-11-29T02:00:00Z',
    consecutiveFailures: 0,
    suspensionReason: null,
    ...overrides,
  };
}

export function syncRunDto(overrides: Json = {}): Json {
  return {
    id: 'run-1',
    kind: 'full',
    status: 'succeeded',
    startedAt: '2026-11-29T02:00:00Z',
    finishedAt: '2026-11-29T02:01:00Z',
    fetchedCount: 700,
    upsertedCount: 700,
    eligibleCount: 640,
    ineligibleCount: 60,
    errorCode: null,
    requestedBy: 'user',
    ...overrides,
  };
}

export function connectionDto(overrides: Json = {}): Json {
  return {
    id: 'c-1',
    trackerType: 'jira',
    displayName: 'Team Jira',
    baseUrl: 'https://team.atlassian.net',
    authMode: 'apiToken',
    status: 'active',
    hasCredentials: true,
    lastCheckedAt: null,
    createdAt: '2026-10-01T00:00:00Z',
    allowIssueCreation: false,
    canCreateIssues: true,
    ...overrides,
  };
}

export function projectDto(overrides: Json = {}): Json {
  return {
    id: 'p-1',
    connectionId: 'c-1',
    name: 'Demo Shop',
    externalKey: 'DEMO',
    trackerType: 'fake',
    workDayMinutes: 480,
    readiness: { level: 'green', eligibleCount: 640, nMin: 5 },
    capabilities: {
      supportsIssueCreation: false,
      supportsBacklog: true,
      supportsSprints: false,
    },
    ...overrides,
  };
}

export function sprintResultDto(overrides: Json = {}): Json {
  return {
    p15Minutes: 1000,
    p50Minutes: 2000,
    p85Minutes: 3000,
    pFit: 0.82,
    recommendedCount: 1,
    humanEstimateSumMinutes: null,
    itemsWithHumanEstimate: 0,
    pFitPrefix: [{ forecastId: 'f-1', count: 1, pFit: 0.95 }],
    items: [
      {
        forecastId: 'f-1',
        position: 1,
        p15Minutes: 240,
        p50Minutes: 480,
        p85Minutes: 960,
        varianceShare: 1,
        confidence: null,
        userEstimateMinutes: null,
      },
    ],
    excluded: [{ forecastId: 'f-2', position: 2, reason: 'refused', abstainReason: 'noSimilar' }],
    distribution: [{ minutes: 1000, probability: 0.15 }],
    ...overrides,
  };
}

export function sprintPlanDto(overrides: Json = {}): Json {
  return {
    id: 's-1',
    projectId: 'p-1',
    name: 'Sprint 1',
    capacityMinutes: 4800,
    confidence: 0.85,
    iterations: 10000,
    forecastIds: ['f-1', 'f-2'],
    isStale: false,
    updatedAt: '2026-11-28T10:00:00Z',
    computedAt: '2026-11-28T10:00:00Z',
    result: sprintResultDto(),
    ...overrides,
  };
}
