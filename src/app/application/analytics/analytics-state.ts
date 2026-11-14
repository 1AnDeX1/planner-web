/**
 * Where an analytics page is. `empty` is a report with nothing in it (no forecast has a fact yet);
 * `forbidden` is a 403 (the role may not read this part), which is a state of the page and not a
 * reason to leave it or to sign the user out.
 */
export type AnalyticsState = 'idle' | 'loading' | 'ready' | 'empty' | 'forbidden' | 'error';
