/**
 * What a forecast is linked to. The API reports the key and, once an import has brought the issue,
 * its title; `completed` means the actual time is known (and then the link is final: the API
 * answers `forecast.already_resolved` to any change).
 */
export interface ForecastLink {
  readonly issueKey: string;
  readonly issueTitle: string | null;
  /** Address of the issue in the tracker; shown as a link only when it is http(s). */
  readonly issueUrl: string | null;
  readonly state: 'open' | 'completed';
  /** Active minutes of the linked issue; `null` while the issue is open. */
  readonly actualMinutes: number | null;
  /** When the API last wrote the actual time; `null` in the list (it does not carry it). */
  readonly filledAt: Date | null;
  /** The API's own verdict `P15 <= actual <= P85`; `null` without a range or a fact. */
  readonly withinRange: boolean | null;
}

/** A fact is known: the link can no longer be changed. */
export function isFinal(link: ForecastLink | null): boolean {
  return link !== null && link.state === 'completed';
}
