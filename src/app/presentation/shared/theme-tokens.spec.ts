// The contrast of every text and non-text pair of both themes, computed from the tokens file itself.
import { Rgba, contrast, over, parseColor, readTheme } from '../../../testing/theme-tokens';

const TEXT = 4.5;
const NON_TEXT = 3;

describe.each(['light', 'dark'] as const)('contrast of the %s theme', (theme) => {
  const tokens = readTheme(theme);

  /** The colours a token paints: one, or the stops of a gradient. */
  function colors(name: string): Rgba[] {
    const value = tokens.get(name);
    if (value === undefined) {
      throw new Error(`no token "${name}" in the ${theme} theme`);
    }
    const alias = /^var\(--pl-([\w-]+)\)$/.exec(value);
    if (alias !== null) {
      return colors(alias[1]);
    }
    const found = value.match(/#[0-9a-f]{6}|rgba?\([^)]*\)/gi) ?? [];
    if (found.length === 0) {
      throw new Error(`the token "${name}" holds no colour`);
    }
    return found.map(parseColor);
  }

  const solid = (name: string) => colors(name)[0];
  /** Everything a card or the page itself can be, translucent layers laid on their base. */
  const page = () => colors('bg').map((stop) => over(stop, solid('bg-solid')));
  const card = () => [...colors('surface'), solid('surface-solid')];
  const soft = () => [
    solid('surface-soft-solid'),
    ...[...card(), ...page()].map((base) => over(solid('surface-soft'), base)),
  ];
  const tinted = (name: string) => card().map((base) => over(solid(name), base));

  const grounds: Record<string, () => Rgba[]> = {
    page,
    card,
    soft,
    track: () => colors('track'),
    pill: () => colors('pill'),
  };

  const textPairs: [string, string][] = [
    ...['text', 'text-muted', 'primary', 'primary-hover', 'nav-text'].flatMap(
      (text): [string, string][] => [
        [text, 'page'],
        [text, 'card'],
        [text, 'soft'],
      ],
    ),
    ['text', 'track'],
    ['text-muted', 'track'],
    ['text', 'pill'],
    ['primary', 'pill'],
    ['success-text', 'card'],
    ['danger', 'card'],
    ['danger', 'page'],
    ['capacity', 'card'],
    ['estimate', 'card'],
  ];

  it.each(textPairs)('writes %s on %s at 4.5:1 or more', (text, ground) => {
    for (const base of grounds[ground]()) {
      expect(contrast(solid(text), base)).toBeGreaterThanOrEqual(TEXT);
    }
  });

  it.each([
    ['on-primary', 'primary-grad'],
    ['nav-active-text', 'nav-active-grad'],
    ['on-danger', 'danger'],
    ['inverse-text', 'inverse-surface'],
    ['inverse-primary', 'inverse-surface'],
  ])('writes %s on every stop of %s at 4.5:1 or more', (text, fill) => {
    for (const stop of colors(fill)) {
      expect(contrast(solid(text), stop)).toBeGreaterThanOrEqual(TEXT);
    }
  });

  it.each(['success', 'info', 'warning', 'danger'])(
    'writes the text of a %s banner on its fill at 4.5:1 or more',
    (state) => {
      for (const base of tinted(`${state}-bg`)) {
        expect(contrast(solid(`${state}-text`), base)).toBeGreaterThanOrEqual(TEXT);
      }
    },
  );

  // The band of the range is bounded by a `primary` outline, so its pale end carries no meaning.
  it.each([
    ['field-border', 'card'],
    ['field-border', 'soft'],
    ['field-border', 'page'],
    ['primary', 'card'],
    ['primary', 'page'],
    ['primary', 'track'],
    ['capacity', 'card'],
    ['estimate', 'card'],
    ['green', 'card'],
    ['danger', 'card'],
  ])('draws %s against %s at 3:1 or more', (mark, ground) => {
    for (const base of grounds[ground]()) {
      expect(contrast(solid(mark), base)).toBeGreaterThanOrEqual(NON_TEXT);
    }
  });

  // The marks that lie on the band of the range. Each stands in an edge ring that contrasts with
  // every point of the band, and its own colour contrasts with the ring just inside that edge
  // (the surface; for P50 the edge itself, around the light core).
  describe('marks on the band of the range', () => {
    const [start, end] = [solid('range-from'), solid('range-to')];
    const middle: Rgba = [
      (start[0] + end[0]) / 2,
      (start[1] + end[1]) / 2,
      (start[2] + end[2]) / 2,
      1,
    ];

    it('has a band whose gradient runs between the two ends that are checked', () => {
      expect(colors('range-grad')).toEqual([start, end]);
    });

    it.each([
      ['start', start],
      ['middle', middle],
      ['end', end],
    ])('stands out of the %s of the band at 3:1 or more', (_point, band) => {
      expect(contrast(solid('mark-edge'), band)).toBeGreaterThanOrEqual(NON_TEXT);
    });

    it.each([
      ['capacity', 'surface-solid'],
      ['estimate', 'surface-solid'],
      ['success-text', 'surface-solid'],
      ['range-mark', 'mark-edge'],
    ])('draws %s against its ring (%s) at 3:1 or more', (mark, ring) => {
      expect(contrast(solid(mark), solid(ring))).toBeGreaterThanOrEqual(NON_TEXT);
    });
  });
});
