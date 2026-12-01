/**
 * What an analytics answer says about itself. An empty or a withheld page is an answer of the API
 * (200 with a status), never an error: `noData` has nothing to count, `hidden` is withheld because
 * too few authors or people are behind it, `insufficientData` has too few samples.
 */
export type AnalyticsStatus = 'ok' | 'noData' | 'hidden' | 'insufficientData';

export const ANALYTICS_STATUSES: readonly AnalyticsStatus[] = [
  'ok',
  'noData',
  'hidden',
  'insufficientData',
];
