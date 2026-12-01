import { AccuracyProfile, AccuracyStatus } from '../../../domain/feedback/accuracy';
import { ForecastLink } from '../../../domain/feedback/forecast-link';
import { ForecastListItem, ForecastListPage } from '../../../domain/feedback/forecast-list-item';
import { TrackerAccountCandidate, TrackerLinkStatus } from '../../../domain/feedback/tracker-link';
import { ForecastStatus } from '../../../domain/forecasts/forecast';
import {
  AccuracyProfileDto,
  ForecastListItemDto,
  PagedResultOfForecastListItemDto,
  TrackerLinkDto,
  TrackerPersonCandidateDto,
} from '../generated/api';
import { ACTUAL_REASONS, ACTUAL_STATUSES, mapRange } from './forecast.mapper';
import { oneOf, required } from './mapper-utils';

const STATUSES: readonly ForecastStatus[] = ['ok', 'abstained'];
const ACCURACY_STATUSES: readonly AccuracyStatus[] = ['notLinked', 'insufficientData', 'ok'];

/** A nullable number: the generated types say `undefined`, a JSON `null` is copied as it is. */
function numberOrNull(value: unknown): number | null {
  return typeof value === 'number' ? value : null;
}

/** The link of a row: what the list knows is the key and the actual time (no title, no moment). */
function mapListLink(dto: ForecastListItemDto): ForecastLink | null {
  if (typeof dto.linkedExternalKey !== 'string' || dto.linkedExternalKey === '') {
    return null;
  }
  const actual = numberOrNull(dto.actualEffortMinutes);
  return {
    issueKey: dto.linkedExternalKey,
    issueTitle: null,
    issueUrl: null,
    state: actual === null ? 'open' : 'completed',
    actualStatus: required(oneOf(dto.actualStatus, ACTUAL_STATUSES)),
    unavailableReason: oneOf(dto.actualUnavailableReason, ACTUAL_REASONS),
    actualMinutes: actual,
    filledAt: null,
    withinRange: actual !== null && typeof dto.withinRange === 'boolean' ? dto.withinRange : null,
  };
}

export function mapForecastListItem(dto: ForecastListItemDto): ForecastListItem {
  return {
    id: dto.id,
    title: dto.title,
    createdAt: dto.createdAt,
    status: required(oneOf(dto.status, STATUSES)),
    range: mapRange(dto.p15Minutes, dto.p50Minutes, dto.p85Minutes),
    userEstimateMinutes: numberOrNull(dto.userEstimateMinutes),
    link: mapListLink(dto),
  };
}

export function mapForecastListPage(dto: PagedResultOfForecastListItemDto): ForecastListPage {
  return {
    items: dto.items.map(mapForecastListItem),
    page: dto.page,
    pageSize: dto.pageSize,
    totalCount: dto.totalCount,
  };
}

export function mapTrackerLinkStatus(dto: TrackerLinkDto): TrackerLinkStatus {
  return { linked: dto.linked === true };
}

/** Copies only the two fields the dialog shows; nothing else about a person is kept. */
export function mapCandidate(dto: TrackerPersonCandidateDto): TrackerAccountCandidate {
  return { id: dto.externalAccountId, displayName: dto.displayName };
}

/**
 * Copies the forecast part of the profile as the API gave it: no field is added or worked out, and
 * a `null` stays `null`.
 */
export function mapAccuracy(dto: AccuracyProfileDto): AccuracyProfile {
  return {
    projectId: dto.projectId,
    minSamples: dto.minSamples,
    forecasts: {
      status: required(oneOf(dto.forecasts.status, ACCURACY_STATUSES)),
      count: numberOrNull(dto.forecasts.count),
      withinRangeShare: numberOrNull(dto.forecasts.withinRangeShare),
      nominalCoverage: dto.forecasts.nominalCoverage,
    },
    factor: dto.factor,
    estimates: {
      status: required(oneOf(dto.estimates.status, ACCURACY_STATUSES)),
      issueCount: numberOrNull(dto.estimates.issueCount),
      medianActualToEstimate: numberOrNull(dto.estimates.medianActualToEstimate),
      overrunShare: numberOrNull(dto.estimates.overrunShare),
      withinFactorShare: numberOrNull(dto.estimates.withinFactorShare),
    },
    points: (dto.points ?? []).map((point) => ({
      p15Minutes: point.p15Minutes,
      p50Minutes: point.p50Minutes,
      p85Minutes: point.p85Minutes,
      actualMinutes: point.actualEffortMinutes,
    })),
  };
}
