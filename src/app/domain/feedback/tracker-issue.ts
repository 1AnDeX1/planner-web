import { AppError } from '../common/app-error';
import { Forecast } from '../forecasts/forecast';

/** The limits of the contract (error-codes.md, "Fields of plan 15"). */
export const ISSUE_SUMMARY_MAX = 255;
export const ISSUE_DESCRIPTION_MAX = 32_000;

/**
 * Whether issues can be created from the forecasts of a project. `allowed` is the API's own answer
 * (the owner of the connection allowed it and the tracker can); the others only choose the hint.
 */
export type IssueCreationAccess =
  /** The button is shown. */
  | 'allowed'
  /** The user owns the connection and can switch the option on. */
  | 'ownerCanEnable'
  /** The user owns the connection, and its tracker cannot create issues. */
  | 'ownerUnsupported'
  /** Somebody else owns the connection. */
  | 'ownerOnly';

/** What the user sees and edits in the dialog. */
export interface IssueDraft {
  readonly summary: string;
  readonly description: string;
  /** Empty when the forecast has no type and none was picked. */
  readonly issueTypeName: string;
  readonly includeEstimate: boolean;
  readonly includeForecastRange: boolean;
}

/**
 * What is sent: only what differs from the defaults of the API (those of the forecast). An empty
 * object means "all defaults"; an empty description means "no description".
 */
export interface TrackerIssueRequest {
  readonly summary?: string;
  readonly description?: string;
  readonly issueTypeName?: string;
  readonly includeEstimate?: true;
  readonly includeForecastRange?: true;
}

export interface CreatedTrackerIssue {
  readonly key: string;
  /** `null` when the tracker has no address for it, or the address is not http(s). */
  readonly url: string | null;
  /** The forecast as it now is: linked. */
  readonly forecast: Forecast;
  readonly skippedComponents: readonly string[];
  readonly sanitizedLabels: readonly string[];
  readonly estimateSkipped: boolean;
}

export function initialDraft(forecast: Forecast): IssueDraft {
  return {
    summary: forecast.input.title,
    description: forecast.input.description ?? '',
    issueTypeName: forecast.input.issueType ?? '',
    includeEstimate: false,
    includeForecastRange: false,
  };
}

export function toIssueRequest(forecast: Forecast, draft: IssueDraft): TrackerIssueRequest {
  const defaults = initialDraft(forecast);
  return {
    ...(draft.summary !== defaults.summary ? { summary: draft.summary.trim() } : {}),
    ...(draft.description !== defaults.description ? { description: draft.description } : {}),
    ...(draft.issueTypeName !== '' && draft.issueTypeName !== defaults.issueTypeName
      ? { issueTypeName: draft.issueTypeName }
      : {}),
    // A forecast without an estimate has nothing to write, whatever the box says.
    ...(draft.includeEstimate && forecast.input.userEstimateMinutes !== null
      ? { includeEstimate: true as const }
      : {}),
    ...(draft.includeForecastRange ? { includeForecastRange: true as const } : {}),
  };
}

/**
 * What a failed creation means for the user.
 *
 * - `notSent`: the creating request never left Planner, nothing was created;
 * - `inProgress`: another request is creating the issue right now;
 * - `unknown`: the issue may exist: the tracker has to be checked first;
 * - `createdNotLinked`: the issue exists and has to be linked by hand;
 * - `alreadyLinked`: the forecast has an issue already;
 * - `blocked`: asking again cannot help;
 * - `fixable`: nothing was created; the user changes something (or waits) and asks again.
 */
export type CreationFailureKind =
  | 'notSent'
  | 'inProgress'
  | 'unknown'
  | 'createdNotLinked'
  | 'alreadyLinked'
  | 'blocked'
  | 'fixable';

const KINDS: Readonly<Record<string, CreationFailureKind>> = {
  'tracker.request_not_sent': 'notSent',
  'forecast.creation_in_progress': 'inProgress',
  'tracker.unavailable': 'unknown',
  'tracker.bad_response': 'unknown',
  'forecast.issue_created_not_linked': 'createdNotLinked',
  'forecast.already_linked': 'alreadyLinked',
  'forecast.refused': 'blocked',
  'forecast.not_found': 'blocked',
  'project.not_found': 'blocked',
  'tracker.unsupported': 'blocked',
  'tracker.issue_creation_disabled': 'blocked',
  // A tracker failure that the contract says happens before anything is created (502 all the same).
  'tracker.rate_limited': 'fixable',
};

/**
 * Decided by the code. A code this client does not know is "nothing was created" only for a client
 * error: no answer at all, a server error or an unreadable answer leave the outcome unknown.
 */
export function creationFailureKind(error: AppError): CreationFailureKind {
  const known = KINDS[error.code];
  if (known !== undefined) {
    return known;
  }
  return error.status === 0 || error.status >= 500 ? 'unknown' : 'fixable';
}

/** The kinds after which the same dialog may send the request again. */
export function canSendAgain(kind: CreationFailureKind): boolean {
  return kind === 'notSent' || kind === 'fixable';
}

const MESSAGE_COUNT_MAX = 10;
const MESSAGE_LENGTH_MAX = 300;

/** The tracker's own words as a short list of single lines: they are only ever shown as text. */
export function formatTrackerMessages(messages: readonly string[] | undefined): readonly string[] {
  return (messages ?? [])
    .map((message) => message.replace(/\s+/g, ' ').trim().slice(0, MESSAGE_LENGTH_MAX))
    .filter((message) => message !== '')
    .slice(0, MESSAGE_COUNT_MAX);
}
