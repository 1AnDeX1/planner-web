/** An issue type of the project's history. */
export interface InputTypeOption {
  readonly name: string;
  /** How many usable completed issues of this type the project has. */
  readonly eligibleCount: number;
  /** false: the history of the type is too thin, so a forecast for it would be refused. */
  readonly forecastable: boolean;
}

/** A component or a label seen in the history, with how often. */
export interface InputValueOption {
  readonly name: string;
  readonly count: number;
}

/** What the "new forecast" form offers: the values of the project's history. */
export interface ForecastInputOptions {
  readonly types: readonly InputTypeOption[];
  readonly components: readonly InputValueOption[];
  readonly labels: readonly InputValueOption[];
}
