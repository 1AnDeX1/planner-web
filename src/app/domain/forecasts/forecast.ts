import { ForecastLink } from '../feedback/forecast-link';

export type ForecastStatus = 'ok' | 'abstained';
export type Confidence = 'low' | 'medium' | 'high';
export type RiskLevel = 'low' | 'medium' | 'high';
export type AbstainReason = 'noHistory' | 'noSimilar' | 'tooFewIssues' | 'spreadTooLarge';
export type ExclusionReason = 'otherTechnology' | 'anomaly' | 'tooOld' | 'other';
/** Where the time of an issue comes from: its logged time, else its original estimate. */
export type TargetSource = 'worklog' | 'estimate';
/** How the texts of the issues are compared: by their words, or by concepts a language model gave. */
export type TextMode = 'words' | 'claude';
export type TextFallbackReason = 'indexIncomplete' | 'noKey' | 'apiUnavailable' | 'invalidResponse';
/** Whether the actual time of the linked issue is known (`unavailable`: see the reason). */
export type ActualStatus = 'notLinked' | 'pending' | 'available' | 'unavailable';
export type ActualUnavailableReason = 'noWorklog' | 'notUsable';

/** P15 / P50 / P85 of the target time, in minutes (as the API returned them). */
export interface ForecastRange {
  readonly p15Minutes: number;
  readonly p50Minutes: number;
  readonly p85Minutes: number;
}

/** What the user described (and the estimate they typed). Never logged or stored. */
export interface ForecastInput {
  readonly title: string;
  readonly description: string | null;
  readonly issueType: string | null;
  readonly components: readonly string[];
  readonly labels: readonly string[];
  readonly userEstimateMinutes: number | null;
}

export interface ForecastRisk {
  /** 0..1, as the API returned it: the share of similar issues that took longer than the estimate. */
  readonly exceedProbability: number;
  readonly level: RiskLevel;
}

export interface ForecastModel {
  readonly engine: string;
  readonly version: string;
}

/** The cluster of similar issues the forecast is made from. */
export interface ForecastCluster {
  readonly size: number;
  /** 0..1: how close the new issue is to the middle of the cluster. */
  readonly similarity: number;
  /** The issue lay between two clusters, so both were used. */
  readonly merged: boolean;
}

export interface ForecastTextMode {
  readonly requested: TextMode;
  readonly used: TextMode;
  /** Why `used` is not `requested`; `null` when it is. */
  readonly fallbackReason: TextFallbackReason | null;
}

/** How many analogs rest on a logged time and how many on an estimate. */
export interface TargetSourceCounts {
  readonly worklog: number;
  readonly estimate: number;
}

/** How alike an analog is to the new issue in each of the three blocks, 0..1 (as the API gave it). */
export interface SimilarityBreakdown {
  readonly text: number;
  readonly labels: number;
  readonly area: number;
}

/** A completed issue the forecast is based on. The API gives no assignee, so there is none here. */
export interface Analog {
  readonly issueId: string;
  readonly key: string;
  readonly title: string;
  readonly url: string;
  readonly issueType: string | null;
  readonly rank: number;
  /** 0..1, the cosine similarity, as the API gave it. */
  readonly similarity: number;
  readonly targetMinutes: number;
  readonly targetSource: TargetSource;
  readonly originalEstimateMinutes: number | null;
  readonly completedAt: Date;
  readonly excluded: boolean;
  readonly exclusionReason: ExclusionReason | null;
  readonly exclusionNote: string | null;
  readonly addedManually: boolean;
  /** `null` for a forecast of the earlier engine. */
  readonly whySimilar: SimilarityBreakdown | null;
}

/** One of the closest issues shown when there is no forecast. */
export interface NearestIssue {
  readonly issueId: string;
  readonly key: string;
  readonly title: string;
  readonly url: string;
  readonly rank: number;
  readonly similarity: number;
  readonly targetMinutes: number;
  readonly targetSource: TargetSource;
  readonly completedAt: Date;
}

export interface ForecastAbstain {
  readonly reason: AbstainReason;
  readonly analogCount: number;
  readonly requiredIssueCount: number;
  readonly nearestSources: TargetSourceCounts;
  readonly nearest: readonly NearestIssue[];
}

/** An issue the user set aside. The note is not shown or edited here, only kept. */
export interface ExcludedEntry {
  readonly issueId: string;
  /** `null` when the exclusion was stored without a reason (the contract allows it). */
  readonly reason: ExclusionReason | null;
  readonly note: string | null;
}

/**
 * What the user did to the analogs, as the server stores it with the forecast. It is the whole of
 * it: `analogs` shows only a part (none for a refusal). "My estimate" is in the input.
 */
export interface UserActions {
  readonly excluded: readonly ExcludedEntry[];
  /** Issues added by hand. */
  readonly forced: readonly string[];
}

/** The previous revision of a recalculated forecast ("was -> now"). */
export interface ForecastPrevious {
  readonly revision: number;
  readonly range: ForecastRange | null;
  readonly riskLevel: RiskLevel | null;
  readonly exceedProbability: number | null;
}

interface ForecastBase {
  readonly id: string;
  readonly projectId: string;
  readonly revision: number;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly asOf: Date;
  readonly input: ForecastInput;
  /**
   * Which descriptions of the completed issues the new one was compared with: the final ones
   * (`true`) or the ones at creation. Chosen when the forecast was made; a recalculation keeps it.
   */
  readonly confidentInTask: boolean;
  readonly model: ForecastModel;
  /** Share of the history the range is meant to cover (0.70 for P15-P85). */
  readonly nominalCoverage: number;
  /** The cluster minus the excluded analogs plus the ones added by hand. */
  readonly analogCount: number;
  /** `null` for a refusal and for a forecast of the earlier engine. */
  readonly cluster: ForecastCluster | null;
  /** `null` for a forecast of the earlier engine. */
  readonly textMode: ForecastTextMode | null;
  readonly analogSources: TargetSourceCounts;
  readonly analogs: readonly Analog[];
  readonly userActions: UserActions;
  readonly previous: ForecastPrevious | null;
  /** The issue of the tracker the forecast is linked to, with the actual time once it is known. */
  readonly link: ForecastLink | null;
  readonly actualStatus: ActualStatus;
  readonly actualUnavailableReason: ActualUnavailableReason | null;
}

export interface OkForecast extends ForecastBase {
  readonly status: 'ok';
  readonly range: ForecastRange;
  readonly confidence: Confidence;
  /** Present only when the user gave their own estimate. */
  readonly risk: ForecastRisk | null;
  readonly abstain: null;
}

export interface AbstainedForecast extends ForecastBase {
  readonly status: 'abstained';
  readonly range: null;
  readonly confidence: null;
  readonly risk: null;
  readonly abstain: ForecastAbstain;
}

export type Forecast = OkForecast | AbstainedForecast;

/** A forecast saved by the earlier, primitive engine: its numbers are rough, and the UI says so. */
export function isSimpleModel(model: ForecastModel): boolean {
  return model.engine === 'simple';
}

/** How many analogs the forecast is based on (the ones the user did not exclude). */
export function usedAnalogCount(forecast: Forecast): number {
  return forecast.analogs.filter((analog) => !analog.excluded).length;
}
