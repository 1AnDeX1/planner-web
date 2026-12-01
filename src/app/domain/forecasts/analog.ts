import { Analog, ExcludedEntry } from './forecast';
import { RecalcState } from './recalc-state';

/** The analogs the forecast is based on, nearest first. */
export function activeAnalogs(analogs: readonly Analog[]): Analog[] {
  return analogs.filter((analog) => !analog.excluded).sort((a, b) => a.rank - b.rank);
}

/** The analogs the user set aside; the API keeps returning them (flagged). */
export function excludedAnalogs(analogs: readonly Analog[]): Analog[] {
  return analogs.filter((analog) => analog.excluded).sort((a, b) => a.rank - b.rank);
}

/**
 * The analogs as the user wants them to be: the server's list with the local state on top, so a
 * click is visible at once, before (or without) an answer. Everything else stays the server's.
 */
export function applyRecalcState(analogs: readonly Analog[], state: RecalcState): Analog[] {
  return analogs.map((analog) => {
    const exclusion = state.excluded.find((entry) => entry.issueId === analog.issueId);
    return {
      ...analog,
      excluded: exclusion !== undefined,
      exclusionReason: exclusion?.reason ?? null,
      exclusionNote: exclusion?.note ?? null,
      addedManually: analog.addedManually || state.forced.includes(analog.issueId),
    };
  });
}

/**
 * The exclusions that have no analog among the shown ones: the issue left the history, is below the
 * shown cut, or the forecast is a refusal. They stay in the state.
 */
export function excludedOutsideList(
  analogs: readonly Analog[],
  state: RecalcState,
): ExcludedEntry[] {
  const shown = new Set(analogs.map((analog) => analog.issueId));
  return state.excluded.filter((entry) => !shown.has(entry.issueId));
}

/** A tracker link is opened only when it is an ordinary web address. */
export function safeTrackerUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : null;
  } catch {
    return null;
  }
}
