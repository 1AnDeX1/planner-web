/** Trackers the contract knows (`TrackerType`). `meta.trackers` says which of them this build offers. */
export type TrackerType = 'jira' | 'azureDevOps' | 'fake';

export type AuthMode = 'apiToken' | 'oAuth' | 'pat' | 'none';

/** What the last check found (`active`: works, `invalid`: the tracker rejected it, `revoked`). */
export type ConnectionStatus = 'active' | 'invalid' | 'revoked';

const TRACKER_TYPES: readonly string[] = ['jira', 'azureDevOps', 'fake'];

export function isTrackerType(value: unknown): value is TrackerType {
  return typeof value === 'string' && TRACKER_TYPES.includes(value);
}

/**
 * A connection to a tracker as the API describes it. The secret is never part of it, only the
 * flag that credentials are stored.
 */
export interface Connection {
  readonly id: string;
  readonly trackerType: TrackerType;
  readonly displayName: string;
  readonly baseUrl: string;
  readonly authMode: AuthMode;
  readonly status: ConnectionStatus;
  readonly hasCredentials: boolean;
  readonly lastCheckedAt: Date | null;
  readonly createdAt: Date;
  /** The owner's setting: members may create issues in the tracker from their forecasts. */
  readonly allowIssueCreation: boolean;
  /** The tracker of the connection is able to create issues at all. */
  readonly canCreateIssues: boolean;
}

/**
 * Credentials typed by the user. They exist only as an argument: passed to the port and dropped,
 * never kept in a store, a signal, a log or a storage.
 */
export interface ConnectionCredentials {
  readonly email: string;
  readonly token: string;
}

/** The data of a new connection; `credentials` is `null` for a tracker without them. */
export interface NewConnection {
  readonly trackerType: TrackerType;
  readonly displayName: string;
  readonly baseUrl: string;
  readonly authMode: AuthMode;
  readonly credentials: ConnectionCredentials | null;
}

/** The answer of "test the connection": a failure is `ok: false` with a code, not an error. */
export interface ConnectionTest {
  readonly ok: boolean;
  readonly status: ConnectionStatus;
  readonly checkedAt: Date | null;
  readonly errorCode: string | null;
}

/** What the connection form asks for, by tracker. */
export interface TrackerFormProfile {
  readonly authMode: AuthMode;
  readonly needsCredentials: boolean;
  /** Prefilled address; empty when the user must type one. */
  readonly defaultBaseUrl: string;
}

/**
 * The contract does not describe the fields per tracker (`meta.trackers` has only the type and
 * availability), so the form follows what the backend docs say: Jira Cloud is an https address
 * with an e-mail and an API token; the demo tracker has no credentials and accepts any address.
 */
export function formProfile(type: TrackerType): TrackerFormProfile {
  if (type === 'fake') {
    return { authMode: 'none', needsCredentials: false, defaultBaseUrl: 'https://demo.fake.local' };
  }
  return { authMode: 'apiToken', needsCredentials: true, defaultBaseUrl: '' };
}
