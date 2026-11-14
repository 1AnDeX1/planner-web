export interface TrackerAvailability {
  /** Tracker identifier from the API, e.g. `jira`. */
  readonly type: string;
  readonly available: boolean;
}

/** Service metadata shown on the API status page. */
export interface Meta {
  readonly engine: string;
  /** Whether `POST /auth/register` is open in this deployment. */
  readonly registrationEnabled: boolean;
  readonly trackers: readonly TrackerAvailability[];
}
