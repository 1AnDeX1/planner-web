import { AppError, CLIENT_UNEXPECTED } from '../../../domain/common/app-error';
import {
  AbstainReason,
  ActualStatus,
  ActualUnavailableReason,
  Analog,
  Confidence,
  ExcludedEntry,
  ExclusionReason,
  Forecast,
  ForecastAbstain,
  ForecastCluster,
  ForecastInput,
  ForecastPrevious,
  ForecastRange,
  ForecastRisk,
  ForecastStatus,
  ForecastTextMode,
  NearestIssue,
  RiskLevel,
  SimilarityBreakdown,
  TargetSource,
  TargetSourceCounts,
  TextFallbackReason,
  TextMode,
  UserActions,
} from '../../../domain/forecasts/forecast';
import { ForecastLink } from '../../../domain/feedback/forecast-link';
import { safeTrackerUrl } from '../../../domain/forecasts/analog';
import {
  AnalogDto,
  AnalogSourcesDto,
  ForecastAbstainDto,
  ForecastClusterDto,
  ForecastDto,
  ForecastInputDto,
  ForecastPreviousDto,
  ForecastRiskDto,
  ForecastTextModeDto,
  NearestIssueDto,
  UserActionsDto,
  UserExclusionDto,
  WhySimilarDto,
} from '../generated/api';
import { toDateOrNull } from './mapper-utils';

const STATUSES: readonly ForecastStatus[] = ['ok', 'abstained'];
const CONFIDENCES: readonly Confidence[] = ['low', 'medium', 'high'];
const RISK_LEVELS: readonly RiskLevel[] = ['low', 'medium', 'high'];
const ABSTAIN_REASONS: readonly AbstainReason[] = [
  'noHistory',
  'noSimilar',
  'tooFewIssues',
  'spreadTooLarge',
];
const TARGET_SOURCES: readonly TargetSource[] = ['worklog', 'estimate'];
const TEXT_MODES: readonly TextMode[] = ['words', 'claude'];
const FALLBACK_REASONS: readonly TextFallbackReason[] = [
  'indexIncomplete',
  'noKey',
  'apiUnavailable',
  'invalidResponse',
];
export const ACTUAL_STATUSES: readonly ActualStatus[] = [
  'notLinked',
  'pending',
  'available',
  'unavailable',
];
export const ACTUAL_REASONS: readonly ActualUnavailableReason[] = ['noWorklog', 'notUsable'];
const EXCLUSION_REASONS: readonly ExclusionReason[] = [
  'otherTechnology',
  'anomaly',
  'tooOld',
  'other',
];

/**
 * The generator types nullable enumerations (`confidence`, `exclusionReason`, `source`) as empty
 * classes, though at run time they are plain strings: hence `unknown` and a membership check.
 */
function oneOf<T extends string>(value: unknown, allowed: readonly T[]): T | null {
  return allowed.find((item) => item === value) ?? null;
}

/** The server sent a shape this client does not know: nothing sensible can be shown. */
function unexpected(): never {
  throw new AppError({ status: 0, code: CLIENT_UNEXPECTED });
}

function required<T>(value: T | null): T {
  return value === null ? unexpected() : value;
}

/** Copies what the API returned; computes nothing. */
export function mapForecast(dto: ForecastDto): Forecast {
  const base = {
    id: dto.id,
    projectId: dto.projectId,
    revision: dto.revision,
    createdAt: dto.createdAt,
    updatedAt: dto.updatedAt,
    asOf: dto.asOf,
    input: mapInput(dto.input),
    confidentInTask: dto.confidentInTask === true,
    model: { engine: dto.model.engine, version: dto.model.version },
    nominalCoverage: dto.nominalCoverage,
    analogCount: dto.analogCount,
    cluster: dto.cluster === undefined || dto.cluster === null ? null : mapCluster(dto.cluster),
    textMode:
      dto.textMode === undefined || dto.textMode === null ? null : mapTextMode(dto.textMode),
    analogSources: mapSources(dto.analogSources),
    actualStatus: required(oneOf(dto.actualStatus, ACTUAL_STATUSES)),
    actualUnavailableReason: oneOf(dto.actualUnavailableReason, ACTUAL_REASONS),
    analogs: dto.analogs.map(mapAnalog),
    userActions: mapUserActions(dto.userActions),
    previous: dto.previous === undefined ? null : mapPrevious(dto.previous),
    link: mapForecastLink(dto),
  };
  const status = required(oneOf(dto.status, STATUSES));
  if (status === 'abstained') {
    if (dto.abstain === undefined) {
      return unexpected();
    }
    return {
      ...base,
      status,
      range: null,
      confidence: null,
      risk: null,
      abstain: mapAbstain(dto.abstain),
    };
  }
  const range = mapRange(dto.p15Minutes, dto.p50Minutes, dto.p85Minutes);
  return {
    ...base,
    status,
    range: required(range),
    confidence: required(oneOf(dto.confidence, CONFIDENCES)),
    risk: dto.risk === undefined ? null : mapRisk(dto.risk),
    abstain: null,
  };
}

/**
 * The generated types say `undefined` for an absent value, but a JSON `null` is copied as it is:
 * the checks therefore ask for the type, not for `undefined`.
 */
export function mapRange(
  p15: number | undefined,
  p50: number | undefined,
  p85: number | undefined,
): ForecastRange | null {
  if (typeof p15 !== 'number' || typeof p50 !== 'number' || typeof p85 !== 'number') {
    return null;
  }
  return { p15Minutes: p15, p50Minutes: p50, p85Minutes: p85 };
}

/**
 * The link of a forecast: its key, the issue once an import has brought it, and the actual time
 * once it is known. Nothing is worked out: the API's verdict `withinRange` is copied.
 */
export function mapForecastLink(dto: ForecastDto): ForecastLink | null {
  const issue = dto.linkedIssue ?? null;
  const key = typeof dto.linkedExternalKey === 'string' ? dto.linkedExternalKey : issue?.key;
  if (typeof key !== 'string' || key === '') {
    return null;
  }
  const actual = dto.actual ?? null;
  return {
    issueKey: key,
    issueTitle: issue?.title ?? null,
    issueUrl: issue === null ? null : safeTrackerUrl(issue.url),
    state: actual === null ? 'open' : 'completed',
    actualStatus: required(oneOf(dto.actualStatus, ACTUAL_STATUSES)),
    unavailableReason: oneOf(dto.actualUnavailableReason, ACTUAL_REASONS),
    actualMinutes: actual === null ? null : actual.effortMinutes,
    filledAt: actual === null ? null : toDateOrNull(actual.filledAt),
    withinRange:
      actual !== null && typeof actual.withinRange === 'boolean' ? actual.withinRange : null,
  };
}

function mapInput(dto: ForecastInputDto): ForecastInput {
  return {
    title: dto.title,
    description: dto.description ?? null,
    issueType: dto.issueType ?? null,
    components: [...dto.components],
    labels: [...dto.labels],
    userEstimateMinutes: dto.userEstimateMinutes ?? null,
  };
}

function mapRisk(dto: ForecastRiskDto): ForecastRisk {
  return {
    exceedProbability: dto.exceedProbability,
    level: required(oneOf(dto.level, RISK_LEVELS)),
  };
}

function mapPrevious(dto: ForecastPreviousDto): ForecastPrevious {
  return {
    revision: dto.revision,
    range: mapRange(dto.p15Minutes, dto.p50Minutes, dto.p85Minutes),
    riskLevel: oneOf(dto.riskLevel, RISK_LEVELS),
    exceedProbability: dto.exceedProbability ?? null,
  };
}

function mapAbstain(dto: ForecastAbstainDto): ForecastAbstain {
  return {
    reason: required(oneOf(dto.reason, ABSTAIN_REASONS)),
    analogCount: dto.analogCount,
    requiredIssueCount: dto.requiredIssueCount,
    nearestSources: mapSources(dto.nearestSources),
    nearest: dto.nearest.map(mapNearest),
  };
}

function mapNearest(dto: NearestIssueDto): NearestIssue {
  return {
    issueId: dto.issueId,
    key: dto.key,
    title: dto.title,
    url: dto.url,
    rank: dto.rank,
    similarity: dto.similarity,
    targetMinutes: dto.targetMinutes,
    targetSource: required(oneOf(dto.targetSource, TARGET_SOURCES)),
    completedAt: dto.completedAt,
  };
}

function mapSources(dto: AnalogSourcesDto): TargetSourceCounts {
  return { worklog: dto.worklog, estimate: dto.estimate };
}

function mapCluster(dto: ForecastClusterDto): ForecastCluster {
  return { size: dto.size, similarity: dto.similarity, merged: dto.merged };
}

function mapTextMode(dto: ForecastTextModeDto): ForecastTextMode {
  return {
    requested: required(oneOf(dto.requested, TEXT_MODES)),
    used: required(oneOf(dto.used, TEXT_MODES)),
    fallbackReason: oneOf(dto.fallbackReason, FALLBACK_REASONS),
  };
}

function mapAnalog(dto: AnalogDto): Analog {
  return {
    issueId: dto.issueId,
    key: dto.key,
    title: dto.title,
    url: dto.url,
    issueType: dto.issueType ?? null,
    rank: dto.rank,
    similarity: dto.similarity,
    targetMinutes: dto.targetMinutes,
    targetSource: required(oneOf(dto.targetSource, TARGET_SOURCES)),
    originalEstimateMinutes: dto.originalEstimateMinutes ?? null,
    completedAt: dto.completedAt,
    excluded: dto.excluded,
    exclusionReason: oneOf(dto.exclusionReason, EXCLUSION_REASONS),
    exclusionNote: dto.exclusionNote ?? null,
    addedManually: dto.addedManually,
    whySimilar:
      dto.whySimilar === undefined || dto.whySimilar === null ? null : mapBreakdown(dto.whySimilar),
  };
}

/** An answer without the member (an older server) means that nothing is stored. */
function mapUserActions(dto: UserActionsDto | undefined): UserActions {
  return {
    excluded: (dto?.excluded ?? []).map(mapExclusion),
    forced: [...(dto?.forced ?? [])],
  };
}

/**
 * The reason goes back to the server with the next recalculation, so one this client does not know
 * cannot be replaced by `null`: that would change what is stored.
 */
function mapExclusion(dto: UserExclusionDto): ExcludedEntry {
  const reason: unknown = dto.reason;
  return {
    issueId: dto.issueId,
    reason:
      reason === null || reason === undefined ? null : required(oneOf(reason, EXCLUSION_REASONS)),
    note: dto.note ?? null,
  };
}

/** The three cosines as the API gave them (nothing is worked out here). */
function mapBreakdown(dto: WhySimilarDto): SimilarityBreakdown {
  return { text: dto.text, labels: dto.labels, area: dto.area };
}
