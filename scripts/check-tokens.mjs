// `npm run check:tokens`: colours are written in one place only. Looks through `src/**/*.{scss,ts,html}`
// for `#hex`, the colour functions (`rgb(`, `hsl(`, `hwb(`, `lab(`, `lch(`, `oklab(`, `oklch(`,
// `color(`) and the named colours of CSS; everything else takes the `--pl-*` variables. In a style
// sheet a name counts anywhere but in a selector in brackets (a variable, a map, an argument of a
// mixin, a gradient over several lines). In TypeScript and HTML it counts in the value of a property
// that paints (a style, an attribute, an option of a chart), in a binding of a style, in a gradient
// or a drop shadow, and, in TypeScript, as a whole string.
//
// Exceptions (the whole list):
//  - `src/styles/_tokens.scss`: the tokens themselves;
//  - `*.spec.ts`: tests compare colours with each other and are not part of the application;
//  - the lines between `check:tokens-disable` and `check:tokens-enable` comments: only the palette
//    of the charts for jsdom (`presentation/shared/chart-colors.ts`);
//  - the whole strings 'red', 'yellow' and 'green' in TypeScript: the levels of readiness of the
//    API (they still count in a colour property).
// `transparent` and `currentColor` are not colours of their own.
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SOURCES = join(ROOT, 'src');
const TOKENS = 'src/styles/_tokens.scss';
const COLOUR =
  /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![\w-])|(?<![\w-])(?:rgba?|hsla?)\(|(?<![\w.-])(?:(?:hwb|lab|lch|oklab|oklch)\((?=\s*(?:[\d.]|from\b|none\b|var\())|color\((?=\s*(?:from|srgb|display-p3|a98-rgb|prophoto-rgb|rec2020|xyz)\b))/gi;
const NAMES = (
  'aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue ' +
  'blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk ' +
  'crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki ' +
  'darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen ' +
  'darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue ' +
  'dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite ' +
  'gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki ' +
  'lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan ' +
  'lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen ' +
  'lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen ' +
  'magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen ' +
  'mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream ' +
  'mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid ' +
  'palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum ' +
  'powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown ' +
  'seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen ' +
  'steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen'
).split(' ');
const NAME = `(?<![\\w$.#-])(?:${NAMES.join('|')})(?![\\w(-])`;
// A property that paints, with its value (up to the end of the declaration or of the entry).
const PROPERTY =
  /(?<![\w-])(?:--[\w-]+|(?:[\w-]*-)?color|[a-z]+Color|color|background(?:-image)?|border(?:-(?:top|right|bottom|left|block|inline)(?:-(?:start|end))?)?|outline|box-shadow|text-shadow|fill|stroke)["']?\s*(?::|=(?!=))\s*([^;{}\n]*(?:\n\s+[^;:{}\n]*(?=[,;]))*)/g;
// A binding of a style or of a painting attribute in a template.
const BINDING =
  /\[(?:style(?:\.[\w.-]+)?|attr\.(?:fill|stroke|style|color|stop-color))\]="([^"]*)"/g;
// What paints by its arguments, wherever it is written.
const PAINTER = /(?:gradient|drop-shadow)\(((?:[^()'"`;{}]|\([^()]*\))*)/g;
const LEVELS = new Set(['red', 'yellow', 'green']);

/** The places of named colours in a source whose comments are blanked. */
function namedColours(name, text) {
  const places = new Map();
  const add = (index, word) => places.set(index, word);
  const blank = (part) => part.replace(/[^\n]/g, ' ');
  // What a variable or a file is called is not a colour: `var(--pl-green)`.
  const search = (part, start) => {
    const value = part.replace(/var\(\s*--[\w-]+|url\([^)]*\)/g, blank);
    for (const match of value.matchAll(new RegExp(NAME, 'gi'))) {
      add(start + match.index, match[0]);
    }
  };
  if (name.endsWith('.scss')) {
    search(text.replace(/\[[^\]\n]*\]|@(?:use|forward|import)\b[^;]*;/g, blank), 0);
    return places;
  }
  for (const pattern of [PROPERTY, BINDING, PAINTER]) {
    for (const found of text.matchAll(pattern)) {
      search(found[1], found.index + found[0].indexOf(found[1]));
    }
  }
  if (name.endsWith('.ts')) {
    for (const match of text.matchAll(new RegExp(`(['"\`])(${NAMES.join('|')})\\1`, 'gi'))) {
      if (!LEVELS.has(match[2])) {
        add(match.index + 1, match[2]);
      }
    }
  }
  return places;
}

/** Comments and switched-off blocks as spaces, so the lines keep their numbers. */
function code(name, source) {
  const blank = (part) => part.replace(/[^\n]/g, ' ');
  return (
    source
      .replace(/check:tokens-disable[\s\S]*?check:tokens-enable/g, blank)
      .replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->/g, blank)
      .replace(/(?<![:'"\\])\/\/.*$/gm, name.endsWith('.html') ? (part) => part : blank)
      // A numeric character reference (`&#39;`) is not a colour.
      .replace(/&#x?[0-9a-f]+;/gi, blank)
  );
}

function files(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? files(path) : [path];
  });
}

const found = [];
let checked = 0;
for (const path of files(SOURCES)) {
  const name = relative(ROOT, path).replaceAll('\\', '/');
  if (!/\.(scss|ts|html)$/.test(name) || name === TOKENS || name.endsWith('.spec.ts')) {
    continue;
  }
  checked++;
  const text = code(name, readFileSync(path, 'utf8'));
  const places = namedColours(name, text);
  for (const match of text.matchAll(COLOUR)) {
    places.set(match.index, match[0]);
  }
  for (const [index, colour] of [...places].sort((x, y) => x[0] - y[0])) {
    found.push(`${name}:${text.slice(0, index).split('\n').length}  ${colour}`);
  }
}

if (found.length > 0) {
  console.error(`check:tokens: colours outside ${TOKENS} (use a --pl-* variable):`);
  for (const line of found) {
    console.error(`  ${line}`);
  }
  process.exit(1);
}
console.log(
  `check:tokens: ${checked} files, no colour outside ${TOKENS} (exceptions: the tokens file, *.spec.ts, the jsdom palette of the charts)`,
);
