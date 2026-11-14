/**
 * Whether the user has confirmed a tracker account for a project. The API says nothing more about
 * the user's own link (not even the account), and so does this model.
 */
export interface TrackerLinkStatus {
  readonly linked: boolean;
}

/**
 * A person of the tracker offered while the user picks themselves. Temporary: it lives in the
 * dialog only and is dropped when the user picks, closes the dialog or leaves the page.
 */
export interface TrackerAccountCandidate {
  readonly id: string;
  readonly displayName: string;
}
