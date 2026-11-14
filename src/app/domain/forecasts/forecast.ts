import { ForecastLink } from '../feedback/forecast-link';

export type ForecastStatus = 'ok' | 'abstained';
export type Confidence = 'low' | 'medium' | 'high';
export type RiskLevel = 'low' | 'medium' | 'high';
export type AbstainReason = 'noHistory' | 'tooFewIssues' | 'spreadTooLarge';
export type WeightHint = 'less' | 'normal' | 'more';
export type ExclusionReason = 'otherTechnology' | 'anomaly' | 'tooOld' | 'other';
export type KnownSimilarityReasonCode =
  'sameType' | 'sharedComponent' | 'sharedLabel' | 'similarComplexity' | 'sharedTerms';
/** `unknown` stands for a code added to the API after this client was written. */
export type SimilarityReasonCode = KnownSimilarityReasonCode | 'unknown';

/** P15 / P50 / P85 of the active time, in minutes (as the API returned them). */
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
  readonly complexity: number | null;
  readonly userEstimateMinutes: number | null;
}

export interface ForecastRisk {
  /** 0..1, as the API returned it. */
  readonly exceedProbability: number;
  readonly level: RiskLevel;
}

export interface ForecastModel {
  readonly engine: string;
  readonly version: string;
}

export interface WhySimilar {
  readonly code: SimilarityReasonCode;
  readonly value: string | null;
}

/** Share of each feature in the distance to an analog; `null` when the feature was skipped. */
export interface AnalogContribution {
  readonly type: number | null;
  readonly labels: number | null;
  readonly components: number | null;
  readonly complexity: number | null;
  readonly text: number | null;
}

/** A completed issue the forecast is based on. The API gives no assignee, so there is none here. */
export interface Analog {
  readonly issueId: string;
  readonly key: string;
  readonly title: string;
  readonly url: string;
  readonly issueType: string | null;
  readonly rank: number;
  readonly distance: number;
  readonly similarity: number;
  readonly weight: number;
  readonly activeMinutes: number;
  readonly originalEstimateMinutes: number | null;
  readonly completedAt: Date;
  readonly excluded: boolean;
  readonly exclusionReason: ExclusionReason | null;
  readonly exclusionNote: string | null;
  readonly addedManually: boolean;
  readonly hint: WeightHint;
  readonly whySimilar: readonly WhySimilar[];
  readonly contribution: AnalogContribution | null;
}

/** One of the closest issues shown when there is no forecast. */
export interface NearestIssue {
  readonly issueId: string;
  readonly key: string;
  readonly title: string;
  readonly url: string;
  readonly rank: number;
  readonly similarity: number;
  readonly activeMinutes: number;
  readonly completedAt: Date;
}

export interface ForecastAbstain {
  readonly reason: AbstainReason;
  readonly usableIssueCount: number;
  readonly requiredIssueCount: number;
  readonly nearest: readonly NearestIssue[];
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
  readonly model: ForecastModel;
  /** Share of the history the range is meant to cover (0.70 for P15-P85). */
  readonly nominalCoverage: number;
  readonly effectiveAnalogCount: number;
  readonly analogs: readonly Analog[];
  readonly previous: ForecastPrevious | null;
  /** The issue of the tracker the forecast is linked to, with the actual time once it is known. */
  readonly link: ForecastLink | null;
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

/** The primitive engine's numbers are rough: the UI says so while this is true. */
export function isSimpleModel(model: ForecastModel): boolean {
  return model.engine === 'simple';
}

/** How many analogs the forecast is based on (the ones the user did not exclude). */
export function usedAnalogCount(forecast: Forecast): number {
  return forecast.analogs.filter((analog) => !analog.excluded).length;
}
