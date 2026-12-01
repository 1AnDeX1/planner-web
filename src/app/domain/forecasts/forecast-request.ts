/** What the form sends to create a forecast (the fields of the contract's `CreateForecastRequest`). */
export interface ForecastRequest {
  readonly title: string;
  readonly description: string | null;
  /** Required: the forecast is made from the issues of this type. */
  readonly issueType: string;
  readonly components: readonly string[];
  readonly labels: readonly string[];
  readonly userEstimateMinutes: number | null;
  /**
   * "I am confident in the task": similar issues are searched by their final descriptions instead
   * of the ones they had when they were created.
   */
  readonly confidentInTask: boolean;
}
