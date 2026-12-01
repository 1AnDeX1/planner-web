// i18n lint (npm run lint:i18n):
//  a) no Cyrillic in src/app templates and TypeScript (except generated/ and *.spec.ts);
//  b) every statically written translation key exists in uk.json;
//  c) every error code from contract/docs/error-codes.md has a translation: `errors.<domain>.<code>`
//     for the codes of the first table (also the ones without a dot, e.g. `unexpected`) and
//     `fieldErrors.<code>` for the field error codes (the `## Field error codes` table).
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Since F02 a missing error-code translation fails the check. */
export const ERROR_CODES_SEVERITY = 'error';

const CYRILLIC = /[\u0400-\u04FF]/;
const KEY_PATTERNS = [
  /['"]([\w.-]+)['"]\s*\|\s*transloco\b/g,
  /\bt\(\s*['"]([\w.-]+)['"]/g,
  /\btranslate\.get\(\s*['"]([\w.-]+)['"]/g,
];
const CODE_ROW = /^\|\s*`([a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)?)`\s*\|/;
const FIELD_CODES_HEADING = /^##\s+Field error codes/i;
const NEXT_HEADING = /^##\s/;

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      if (name === 'node_modules' || name === 'generated') {
        continue;
      }
      yield* walk(full);
    } else if (name.endsWith('.html') || name.endsWith('.ts')) {
      yield full;
    }
  }
}

function hasKey(translations, key) {
  let node = translations;
  for (const part of key.split('.')) {
    if (node === null || typeof node !== 'object' || !(part in node)) {
      return false;
    }
    node = node[part];
  }
  return typeof node === 'string';
}

/**
 * @param {{ root: string, appDir?: string, translationsFile?: string, errorCodesFile?: string, errorCodesSeverity?: 'error' | 'warning' }} options
 * @returns {{ errors: string[], warnings: string[] }}
 */
export function checkI18n({
  root,
  appDir = join(root, 'src', 'app'),
  translationsFile = join(root, 'src', 'assets', 'i18n', 'uk.json'),
  errorCodesFile = join(root, 'contract', 'docs', 'error-codes.md'),
  errorCodesSeverity = ERROR_CODES_SEVERITY,
}) {
  const errors = [];
  const warnings = [];
  const rel = (file) => relative(root, file).split('\\').join('/');

  let translations = {};
  if (existsSync(translationsFile)) {
    translations = JSON.parse(readFileSync(translationsFile, 'utf8'));
  } else {
    errors.push(`${rel(translationsFile)}: translation file not found`);
  }

  if (existsSync(appDir)) {
    for (const file of walk(appDir)) {
      const text = readFileSync(file, 'utf8');
      // Specs assert the Ukrainian texts a user reads, so only production files must be free of them.
      const lines = file.endsWith('.spec.ts') ? [] : text.split(/\r?\n/);
      lines.forEach((line, index) => {
        if (CYRILLIC.test(line)) {
          errors.push(`${rel(file)}:${index + 1}: Cyrillic text outside uk.json`);
        }
      });
      for (const pattern of KEY_PATTERNS) {
        for (const match of text.matchAll(pattern)) {
          if (!hasKey(translations, match[1])) {
            const line = text.slice(0, match.index).split('\n').length;
            errors.push(`${rel(file)}:${line}: missing translation key '${match[1]}'`);
          }
        }
      }
    }
  }

  if (existsSync(errorCodesFile)) {
    const target = errorCodesSeverity === 'error' ? errors : warnings;
    // Only the tables headed `| Code |` list codes (the others list fields of a request or members
    // of a problem). Those before "## Field error codes" are error codes, those under it field codes.
    let inFieldCodes = false;
    let inTable = false;
    let inCodeTable = false;
    for (const row of readFileSync(errorCodesFile, 'utf8').split(/\r?\n/)) {
      if (!row.startsWith('|')) {
        inTable = false;
      } else if (!inTable) {
        inTable = true;
        inCodeTable = /^\|\s*Code\s*\|/.test(row);
      }
      if (FIELD_CODES_HEADING.test(row)) {
        inFieldCodes = true;
        continue;
      }
      if (inFieldCodes && NEXT_HEADING.test(row)) {
        inFieldCodes = false;
      }
      const code = inTable && inCodeTable ? CODE_ROW.exec(row)?.[1] : undefined;
      if (!code) {
        continue;
      }
      const key = inFieldCodes ? `fieldErrors.${code}` : `errors.${code}`;
      if (!hasKey(translations, key)) {
        const kind = inFieldCodes ? 'field error code' : 'error code';
        target.push(`${kind} '${code}': missing key '${key}'`);
      }
    }
  }

  return { errors, warnings };
}

function main() {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const { errors, warnings } = checkI18n({ root });
  for (const warning of warnings) {
    console.warn(`warning: ${warning}`);
  }
  for (const error of errors) {
    console.error(`error: ${error}`);
  }
  console.log(`lint:i18n: ${errors.length} error(s), ${warnings.length} warning(s)`);
  process.exit(errors.length > 0 ? 1 : 0);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
