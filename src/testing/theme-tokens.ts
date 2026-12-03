// The tokens of both themes as the specs see them: read from `_tokens.scss` itself.
import source from '../styles/_tokens.scss' with { loader: 'text' };

export type Theme = 'light' | 'dark';
export type Rgba = readonly [number, number, number, number];

export function readTheme(theme: Theme): Map<string, string> {
  const block = new RegExp(`^\\$${theme}: \\(\\r?\\n([\\s\\S]*?)^\\);`, 'm').exec(source)?.[1];
  if (block === undefined) {
    throw new Error(`no map $${theme} in _tokens.scss`);
  }
  const entries = [...block.matchAll(/'([\w-]+)':\s+'([^']*)'/g)];
  return new Map(entries.map((entry) => [entry[1], entry[2]]));
}

export function parseColor(color: string): Rgba {
  if (color.startsWith('#')) {
    const [r, g, b] = [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16));
    return [r, g, b, 1];
  }
  const [r, g, b, a = 1] = color
    .slice(color.indexOf('(') + 1, -1)
    .split(',')
    .map(Number);
  return [r, g, b, a];
}

/** A translucent colour as it looks on an opaque one. */
export function over([r, g, b, a]: Rgba, base: Rgba): Rgba {
  const mix = (front: number, back: number) => front * a + back * (1 - a);
  return [mix(r, base[0]), mix(g, base[1]), mix(b, base[2]), 1];
}

function luminance([r, g, b]: Rgba): number {
  const [x, y, z] = [r, g, b].map((channel) => {
    const share = channel / 255;
    return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * x + 0.7152 * y + 0.0722 * z;
}

export function contrast(first: Rgba, second: Rgba): number {
  const [low, high] = [luminance(first), luminance(second)].sort((a, b) => a - b);
  return (high + 0.05) / (low + 0.05);
}
