import {
  EstimationGroup,
  EstimationGroupBy,
  EstimationReport,
} from '../../../domain/analytics/estimation-report';
import { resolveHidden } from '../../../domain/analytics/group-stat';
import {
  HistoricalCoverage,
  TrustFigures,
  TrustGroup,
  TrustReport,
} from '../../../domain/analytics/trust-report';
import {
  EstimationAnalyticsDto,
  EstimationGroupDto,
  TrustDto,
  TrustGroupDto,
  TrustMonthDto,
} from '../generated/api';
import { oneOf, required, unexpected } from './mapper-utils';

const GROUP_BY: readonly EstimationGroupBy[] = ['type', 'component'];
const COVERAGE_STATUSES: readonly HistoricalCoverage['status'][] = ['ok', 'insufficientData'];

/** A nullable number: the generated types say `undefined`, a JSON `null` is copied as it is. */
function numberOrNull(value: unknown): number | null {
  return typeof value === 'number' ? value : null;
}

function numberOrFail(value: unknown): number {
  return typeof value === 'number' ? value : unexpected();
}

/**
 * The figures of a trust group, as the API gave them: a `null` stays `null` (never a zero), and
 * nothing is added or worked out. `null` as a whole means there is no figure to show.
 */
function mapFigures(dto: TrustGroupDto | TrustMonthDto): TrustFigures | null {
  const forecastCount = numberOrNull(dto.forecastCount);
  const authorCount = numberOrNull(dto.authorCount);
  const withinRangeShare = numberOrNull(dto.withinRangeShare);
  const medianActualToP50 = numberOrNull(dto.medianActualToP50);
  if (
    resolveHidden(dto.hidden, [forecastCount, authorCount, withinRangeShare, medianActualToP50])
  ) {
    return null;
  }
  return {
    forecastCount,
    authorCount,
    withinRangeShare,
    medianActualToP50,
    lowData: dto.lowData === true,
  };
}

/** A hidden month keeps its name only: whatever numbers came with it are dropped here. */
function mapMonth(dto: TrustMonthDto): TrustGroup {
  const figures = mapFigures(dto);
  return figures === null
    ? { key: dto.month, hidden: true }
    : { key: dto.month, hidden: false, ...figures };
}

/**
 * `hiddenGroupCount` and `overallExcludesHiddenGroups` are passed as they are: the API counts what
 * it left out, and the number of hidden entries in `groups` is never used in its place.
 */
export function mapTrust(dto: TrustDto): TrustReport {
  return {
    nominalCoverage: numberOrFail(dto.nominalCoverage),
    windowMonths: numberOrFail(dto.windowMonths),
    overall: dto.overall === undefined || dto.overall === null ? null : mapFigures(dto.overall),
    groups: (dto.months ?? []).map(mapMonth),
    overallExcludesHiddenGroups: dto.overallExcludesHiddenGroups === true,
    hiddenGroupCount: numberOrFail(dto.hiddenGroupCount),
    historicalCoverage: {
      status: required(oneOf(dto.historicalCoverage.status, COVERAGE_STATUSES)),
      sampleSize: numberOrFail(dto.historicalCoverage.sampleSize),
      evaluated: numberOrFail(dto.historicalCoverage.evaluated),
      refused: numberOrFail(dto.historicalCoverage.refused),
      coverage: numberOrNull(dto.historicalCoverage.coverage),
      nominal: numberOrFail(dto.historicalCoverage.nominal),
    },
  };
}

function mapEstimationGroup(dto: EstimationGroupDto): EstimationGroup {
  const issueCount = numberOrNull(dto.issueCount);
  const personCount = numberOrNull(dto.personCount);
  const medianActualToEstimate = numberOrNull(dto.medianActualToEstimate);
  const withinFactorShare = numberOrNull(dto.withinFactorShare);
  const overrunShare = numberOrNull(dto.overrunShare);
  if (
    resolveHidden(dto.hidden, [issueCount, personCount, medianActualToEstimate, withinFactorShare])
  ) {
    return { key: dto.value, hidden: true };
  }
  return {
    key: dto.value,
    hidden: false,
    lowData: dto.lowData === true,
    issueCount,
    personCount,
    medianActualToEstimate,
    withinFactorShare,
    overrunShare,
    systematicUnderestimation: dto.systematicUnderestimation === true,
  };
}

export function mapEstimation(dto: EstimationAnalyticsDto): EstimationReport {
  return {
    groupBy: required(oneOf(dto.groupBy, GROUP_BY)),
    factor: numberOrFail(dto.factor),
    groups: (dto.groups ?? []).map(mapEstimationGroup),
    systematicUnderestimation:
      typeof dto.systematicUnderestimation === 'boolean' ? dto.systematicUnderestimation : null,
  };
}
