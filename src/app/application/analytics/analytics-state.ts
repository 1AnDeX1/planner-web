/**
 * Where an analytics page or section is. `empty` is a report with nothing in it (no forecast has a
 * fact yet); `hidden` is one the API withheld because too few authors or people are behind it, and
 * `insufficient` one with too few samples (both are answers, not errors); `forbidden` is a role
 * that may not read this part, which is a state of the page and not a reason to leave it or to sign
 * the user out.
 */
export type AnalyticsState =
  'idle' | 'loading' | 'ready' | 'empty' | 'hidden' | 'insufficient' | 'forbidden' | 'error';
