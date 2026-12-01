/** The part of the axis the range bar draws, in minutes. */
export interface Scale {
  readonly min: number;
  readonly max: number;
}

/** Empty margin on each side, as a share of the drawn span. */
const MARGIN = 0.08;

/**
 * The axis of the range bar: it covers P15..P85 and every other marker (the user's estimate, a
 * capacity) that lies outside the range, with a margin of 8 % on both sides. Geometry only; no
 * forecasting.
 */
export function computeScale(
  p15Minutes: number,
  p50Minutes: number,
  p85Minutes: number,
  ...markers: readonly (number | null | undefined)[]
): Scale {
  const values = [p15Minutes, p50Minutes, p85Minutes];
  for (const marker of markers) {
    if (marker !== undefined && marker !== null && Number.isFinite(marker)) {
      values.push(marker);
    }
  }
  const low = Math.min(...values);
  const high = Math.max(...values);
  const span = high - low;
  // A degenerate range (P15 = P85) still needs a non-zero width.
  const margin = span > 0 ? span * MARGIN : Math.max(1, Math.abs(high) * MARGIN);
  return { min: Math.max(0, low - margin), max: high + margin };
}

/** Position of a value on the axis, 0..100 (percent of the width); never divides by zero. */
export function positionOf(value: number, scale: Scale): number {
  const width = scale.max - scale.min;
  if (width <= 0) {
    return 50;
  }
  return Math.min(100, Math.max(0, ((value - scale.min) / width) * 100));
}

/** Which edge of the axis a marker was pushed to because its value lies beyond it. */
export type MarkerEdge = 'low' | 'high' | null;

export interface MarkerPlacement {
  /** 0..100, percent of the width. */
  readonly position: number;
  /** `low`/`high` when the value is outside the axis: the marker then sits on that edge. */
  readonly edge: MarkerEdge;
}

/**
 * Where a marker (the actual time) goes. Inside the axis it is at its true place; beyond the axis
 * it stays on the nearest edge instead of leaving the bar. The axis itself is not widened for it:
 * a fact far outside the range must not squeeze the range into a sliver. Geometry only.
 */
export function placeMarker(value: number, scale: Scale): MarkerPlacement {
  if (value < scale.min) {
    return { position: 0, edge: 'low' };
  }
  if (value > scale.max) {
    return { position: 100, edge: 'high' };
  }
  return { position: positionOf(value, scale), edge: null };
}
