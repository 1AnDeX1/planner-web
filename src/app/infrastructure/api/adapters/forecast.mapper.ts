import { AppError, CLIENT_UNEXPECTED } from '../../../domain/common/app-error';
import {
  AbstainReason,
  Analog,
  AnalogContribution,
  Confidence,
  ExclusionReason,
  Forecast,
  ForecastAbstain,
  ForecastInput,
  ForecastPrevious,
  ForecastRange,
  ForecastRisk,
  ForecastStatus,
  NearestIssue,
  RiskLevel,
  WeightHint,
  WhySimilar,
} from '../../../domain/forecasts/forecast';
import { ForecastLink } from '../../../domain/feedback/forecast-link';
import { safeTrackerUrl } from '../../../domain/forecasts/analog';
import { KNOWN_SIMILARITY_CODES } from '../../../domain/forecasts/why-similar';
import {
  AnalogDto,
  ContributionDto,
  ForecastAbstainDto,
  ForecastDto,
  ForecastInputDto,
  ForecastPreviousDto,
  ForecastRiskDto,
  NearestIssueDto,
  WhySimilarDto,
} from '../generated/api';
import { toDateOrNull } from './mapper-utils';

const STATUSES: readonly ForecastStatus[] = ['ok', 'abstained'];
const CONFIDENCES: readonly Confidence[] = ['low', 'medium', 'high'];
const RISK_LEVELS: readonly RiskLevel[] = ['low', 'medium', 'high'];
const ABSTAIN_REASONS: readonly AbstainReason[] = ['noHistory', 'tooFewIssues', 'spreadTooLarge'];
const WEIGHT_HINTS: readonly WeightHint[] = ['less', 'normal', 'more'];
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
    model: { engine: dto.model.engine, version: dto.model.version },
    nominalCoverage: dto.nominalCoverage,
    effectiveAnalogCount: dto.effectiveAnalogCount,
    analogs: dto.analogs.map(mapAnalog),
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
    actualMinutes: actual === null ? null : actual.activeMinutes,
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
    complexity: dto.complexity ?? null,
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
    usableIssueCount: dto.usableIssueCount,
    requiredIssueCount: dto.requiredIssueCount,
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
    activeMinutes: dto.activeMinutes,
    completedAt: dto.completedAt,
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
    distance: dto.distance,
    similarity: dto.similarity,
    weight: dto.weight,
    activeMinutes: dto.activeMinutes,
    originalEstimateMinutes: dto.originalEstimateMinutes ?? null,
    completedAt: dto.completedAt,
    excluded: dto.excluded,
    exclusionReason: oneOf(dto.exclusionReason, EXCLUSION_REASONS),
    exclusionNote: dto.exclusionNote ?? null,
    addedManually: dto.addedManually,
    hint: oneOf(dto.hint, WEIGHT_HINTS) ?? 'normal',
    whySimilar: dto.whySimilar.flatMap(mapWhySimilar),
    contribution: dto.contribution === undefined ? null : mapContribution(dto.contribution),
  };
}

/**
 * A reason code this client does not know becomes `unknown` (shown as a generic chip) rather than
 * failing the whole forecast or silently disappearing.
 */
function mapWhySimilar(dto: WhySimilarDto): WhySimilar[] {
  const code = oneOf(dto.code, KNOWN_SIMILARITY_CODES);
  return code === null ? [{ code: 'unknown', value: null }] : [{ code, value: dto.value ?? null }];
}

function mapContribution(dto: ContributionDto): AnalogContribution {
  return {
    type: dto.type ?? null,
    labels: dto.labels ?? null,
    components: dto.components ?? null,
    complexity: dto.complexity ?? null,
    text: dto.text ?? null,
  };
}
