export interface FacetValue {
  readonly value: string;
  readonly count: number;
}

/** Values seen in the history of a project, for the form's selects and suggestions. */
export interface Facets {
  readonly issueTypes: readonly FacetValue[];
  readonly components: readonly FacetValue[];
  readonly labels: readonly FacetValue[];
}
