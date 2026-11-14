/** What the form sends to create a forecast (the fields of the contract's `CreateForecastRequest`). */
export interface ForecastRequest {
  readonly title: string;
  readonly description: string | null;
  readonly issueType: string | null;
  readonly components: readonly string[];
  readonly labels: readonly string[];
  /** 1..10; the server checks the range. */
  readonly complexity: number | null;
  readonly userEstimateMinutes: number | null;
}
