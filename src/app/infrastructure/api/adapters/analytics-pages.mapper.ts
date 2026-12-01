import { ANALYTICS_STATUSES, AnalyticsStatus } from '../../../domain/analytics/analytics-status';
import {
  CalibrationReport,
  TypeAccuracy,
  TypeAccuracyReport,
} from '../../../domain/analytics/calibration-report';
import {
  DataCoverageReport,
  TimeSpread,
  TypeRefusals,
} from '../../../domain/analytics/data-coverage-report';
import { resolveHidden } from '../../../domain/analytics/group-stat';
import { SystemVsHumanReport } from '../../../domain/analytics/system-vs-human-report';
import { AbstainReason } from '../../../domain/forecasts/forecast';
import {
  CalibrationDto,
  DataCoverageDto,
  RefusalsDto,
  SystemVsHumanDto,
  TimeSpreadDto,
  TypeAccuracyDto,
  TypeAnalyticsDto,
} from '../generated/api';
import { oneOf, required, unexpected } from './mapper-utils';

const REASONS: readonly AbstainReason[] = [
  'noHistory',
  'noSimilar',
  'tooFewIssues',
  'spreadTooLarge',
];

/** A nullable number: the generated types say `undefined`, a JSON `null` is copied as it is. */
function numberOrNull(value: unknown): number | null {
  return typeof value === 'number' ? value : null;
}

function numberOrFail(value: unknown): number {
  return typeof value === 'number' ? value : unexpected();
}

function statusOf(value: unknown): AnalyticsStatus {
  return required(oneOf(value, ANALYTICS_STATUSES));
}

/** Figures and buckets exist only on an `ok` page: whatever came with another status is dropped. */
export function mapCalibration(dto: CalibrationDto): CalibrationReport {
  const status = statusOf(dto.status);
  const shown = status === 'ok';
  return {
    status,
    nominalCoverage: numberOrFail(dto.nominalCoverage),
    figures: shown
      ? {
          forecastCount: numberOrNull(dto.forecastCount),
          withinRangeShare: numberOrNull(dto.withinRangeShare),
          medianActualToP50: numberOrNull(dto.medianActualToP50),
          lowData: dto.lowData === true,
        }
      : null,
    buckets: shown
      ? (dto.buckets ?? []).map((bucket) => ({
          from: numberOrNull(bucket.from),
          to: numberOrNull(bucket.to),
          count: numberOrFail(bucket.count),
        }))
      : [],
    excludesHiddenGroups: dto.excludesHiddenGroups === true,
    hiddenMonthCount: numberOrFail(dto.hiddenMonthCount),
  };
}

/** A hidden type keeps its name only. */
function mapType(dto: TypeAccuracyDto): TypeAccuracy {
  const forecastCount = numberOrNull(dto.forecastCount);
  const withinRangeShare = numberOrNull(dto.withinRangeShare);
  const medianActualToP50 = numberOrNull(dto.medianActualToP50);
  if (resolveHidden(dto.hidden, [forecastCount, withinRangeShare, medianActualToP50])) {
    return { key: dto.type, hidden: true };
  }
  return {
    key: dto.type,
    hidden: false,
    lowData: dto.lowData === true,
    forecastCount,
    withinRangeShare,
    medianActualToP50,
  };
}

export function mapTypeAccuracy(dto: TypeAnalyticsDto): TypeAccuracyReport {
  return {
    status: statusOf(dto.status),
    nominalCoverage: numberOrFail(dto.nominalCoverage),
    types: (dto.types ?? []).map(mapType),
    excludesHiddenMonths: dto.excludesHiddenMonths === true,
    hiddenMonthCount: numberOrFail(dto.hiddenMonthCount),
  };
}

function mapTime(dto: TimeSpreadDto): TimeSpread {
  if (dto.hidden === true) {
    return { kind: 'hidden' };
  }
  const median = numberOrNull(dto.medianMinutes);
  const lower = numberOrNull(dto.lowerQuartileMinutes);
  const upper = numberOrNull(dto.upperQuartileMinutes);
  const range = numberOrNull(dto.interquartileRangeMinutes);
  if (median === null || lower === null || upper === null || range === null) {
    return { kind: 'none' };
  }
  return {
    kind: 'shown',
    medianMinutes: median,
    lowerQuartileMinutes: lower,
    upperQuartileMinutes: upper,
    interquartileRangeMinutes: range,
  };
}

function mapRefusals(dto: RefusalsDto): TypeRefusals {
  if (dto.hidden === true) {
    return { kind: 'hidden' };
  }
  const forecastCount = numberOrNull(dto.forecastCount);
  const refusedShare = numberOrNull(dto.refusedShare);
  if (forecastCount === null || refusedShare === null) {
    return { kind: 'none' };
  }
  return {
    kind: 'shown',
    forecastCount,
    refusedShare,
    reasons: (dto.reasons ?? []).map((item) => ({
      reason: required(oneOf(item.reason, REASONS)),
      share: numberOrFail(item.share),
    })),
  };
}

export function mapDataCoverage(dto: DataCoverageDto): DataCoverageReport {
  return {
    status: statusOf(dto.status),
    types: (dto.types ?? []).map((item) => ({
      type: item.type,
      eligibleCount: numberOrFail(item.eligibleCount),
      time: mapTime(item.time),
      refusals: mapRefusals(item.forecasts),
    })),
  };
}

export function mapSystemVsHuman(dto: SystemVsHumanDto): SystemVsHumanReport {
  const status = statusOf(dto.status);
  const sampleSize = numberOrNull(dto.sampleSize);
  const compared = numberOrNull(dto.n);
  const refused = numberOrNull(dto.refused);
  const system = numberOrNull(dto.systemMedianRelativeError);
  const human = numberOrNull(dto.humanMedianRelativeError);
  const closer = numberOrNull(dto.systemCloserShare);
  return {
    status,
    counts:
      status === 'hidden' || sampleSize === null || compared === null || refused === null
        ? null
        : { sampleSize, compared, refused },
    figures:
      status !== 'ok' || system === null || human === null || closer === null
        ? null
        : {
            systemMedianRelativeError: system,
            humanMedianRelativeError: human,
            systemCloserShare: closer,
          },
  };
}
