import { Analog } from './forecast';
import { RecalcState } from './recalc-state';

/** The analogs the forecast is based on, nearest first. */
export function activeAnalogs(analogs: readonly Analog[]): Analog[] {
  return analogs.filter((analog) => !analog.excluded).sort((a, b) => a.rank - b.rank);
}

/** The analogs the user set aside; the API keeps returning them (with weight 0). */
export function excludedAnalogs(analogs: readonly Analog[]): Analog[] {
  return analogs.filter((analog) => analog.excluded).sort((a, b) => a.rank - b.rank);
}

/** The largest weight among the analogs; the weight bar of a card is drawn against it. */
export function maxWeight(analogs: readonly Analog[]): number {
  return analogs.reduce((max, analog) => Math.max(max, analog.weight), 0);
}

/** Width of a weight bar, 0..1 of the widest one (geometry only). */
export function weightShare(weight: number, max: number): number {
  return max > 0 ? Math.min(1, Math.max(0, weight / max)) : 0;
}

/**
 * The analogs as the user wants them to be: the server's list with the local state on top, so a
 * click is visible at once, before (or without) an answer. Weights stay the server's; an excluded
 * analog shows weight 0, as the server will return it.
 */
export function applyRecalcState(analogs: readonly Analog[], state: RecalcState): Analog[] {
  return analogs.map((analog) => {
    const exclusion = state.excluded.find((entry) => entry.issueId === analog.issueId);
    const hint = Object.prototype.hasOwnProperty.call(state.weightHints, analog.issueId)
      ? state.weightHints[analog.issueId]
      : 'normal';
    return {
      ...analog,
      excluded: exclusion !== undefined,
      exclusionReason: exclusion?.reason ?? null,
      weight: exclusion !== undefined ? 0 : analog.weight,
      hint,
      addedManually: analog.addedManually || state.forced.includes(analog.issueId),
    };
  });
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
