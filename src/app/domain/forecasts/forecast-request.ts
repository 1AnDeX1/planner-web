/** What the form sends to create a forecast (the fields of the contract's `CreateForecastRequest`). */
export interface ForecastRequest {
  readonly title: string;
  readonly description: string | null;
  /** Required: the forecast is made from the issues of this type. */
  readonly issueType: string;
  readonly components: readonly string[];
  readonly labels: readonly string[];
  readonly userEstimateMinutes: number | null;
}
