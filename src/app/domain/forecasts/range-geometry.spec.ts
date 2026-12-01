import { computeScale, placeMarker, positionOf } from './range-geometry';

describe('[UC-02] computeScale: the axis of the range bar', () => {
  it('covers P15..P85 with a margin of 8 % on both sides', () => {
    expect(computeScale(100, 150, 200)).toEqual({ min: 92, max: 208 });
  });

  it('widens to hold an estimate outside the range', () => {
    const scale = computeScale(100, 150, 200, 400);

    expect(scale.max).toBe(424);
    expect(scale.min).toBe(76);
  });

  it('ignores markers that are missing or not finite', () => {
    expect(computeScale(100, 150, 200, null, undefined, Number.NaN)).toEqual(
      computeScale(100, 150, 200),
    );
  });

  it('never starts below zero', () => {
    expect(computeScale(1, 50, 100).min).toBe(0);
  });

  it('keeps a width when the range is a single point', () => {
    const scale = computeScale(100, 100, 100);

    expect(scale.max).toBeGreaterThan(scale.min);
  });
});

describe('[UC-02] positionOf', () => {
  const scale = { min: 0, max: 200 };

  it('maps a value to percent of the width', () => {
    expect(positionOf(50, scale)).toBe(25);
  });

  it('keeps the position inside 0..100', () => {
    expect(positionOf(-10, scale)).toBe(0);
    expect(positionOf(500, scale)).toBe(100);
  });

  it('puts everything in the middle of an empty axis', () => {
    expect(positionOf(10, { min: 10, max: 10 })).toBe(50);
  });
});

describe('[UC-04] placeMarker: the actual time on the bar', () => {
  const scale = { min: 100, max: 300 };

  it('stands at its true place inside the axis', () => {
    expect(placeMarker(200, scale)).toEqual({ position: 50, edge: null });
  });

  it('stays on the low edge when the fact is far below', () => {
    expect(placeMarker(5, scale)).toEqual({ position: 0, edge: 'low' });
  });

  it('stays on the high edge when the fact is far above', () => {
    expect(placeMarker(5000, scale)).toEqual({ position: 100, edge: 'high' });
  });
});
