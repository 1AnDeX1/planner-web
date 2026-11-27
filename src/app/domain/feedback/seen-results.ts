import { ForecastListItem } from './forecast-list-item';
import { isFinal } from './forecast-link';

/** The most ids remembered for one project (the list itself holds at most 1000 rows). */
export const SEEN_RESULTS_MAX = 2000;

export interface SeenUpdate {
  /** Forecasts whose actual time appeared since the list was last looked at. */
  readonly fresh: ReadonlySet<string>;
  /** What to remember for the next time. */
  readonly seen: readonly string[];
}

/**
 * `seen` is what was remembered, `null` when nothing was: the first look (or a storage that does not
 * work) marks nothing as new.
 */
export function updateSeenResults(
  items: readonly ForecastListItem[],
  seen: readonly string[] | null,
): SeenUpdate {
  const withFact = items.filter((item) => isFinal(item.link)).map((item) => item.id);
  const known = new Set(seen ?? []);
  const fresh = seen === null ? [] : withFact.filter((id) => !known.has(id));
  const remembered = [...new Set([...withFact, ...known])].slice(0, SEEN_RESULTS_MAX);
  return { fresh: new Set(fresh), seen: remembered };
}
