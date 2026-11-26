// Copies the backend contract and docs into contract/ and regenerates the API client.
// Cross-platform and idempotent. Writes only inside contract/ (and generated/ via `npm run api:gen`).
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const DOC_FILES = [
  'error-codes.md',
  'forecasting.md',
  'analytics.md',
  'privacy.md',
  'api.md',
  'trackers.md',
  'projects-admin.md',
  'api-changelog.md',
];

function copyIfChanged(from, to) {
  if (existsSync(to) && readFileSync(from).equals(readFileSync(to))) {
    return false;
  }
  mkdirSync(dirname(to), { recursive: true });
  copyFileSync(from, to);
  return true;
}

/**
 * @param {{ backendDir: string, contractDir: string, log?: (message: string) => void }} options
 * @returns {{ copied: string[], skipped: string[] }}
 */
export function copyContract({ backendDir, contractDir, log = () => undefined }) {
  const spec = join(backendDir, 'openapi', 'planner.v1.json');
  if (!existsSync(spec)) {
    throw new Error(`Contract not found: ${spec}`);
  }
  const copied = [];
  const skipped = [];
  if (copyIfChanged(spec, join(contractDir, 'planner.v1.json'))) {
    copied.push('planner.v1.json');
  }
  for (const name of DOC_FILES) {
    const from = join(backendDir, 'docs', name);
    if (!existsSync(from)) {
      skipped.push(name);
      log(`skip (missing in backend): docs/${name}`);
      continue;
    }
    if (copyIfChanged(from, join(contractDir, 'docs', name))) {
      copied.push(`docs/${name}`);
    }
  }
  return { copied, skipped };
}

function main() {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const backendDir = resolve(root, '..', 'planner-api');
  const { copied, skipped } = copyContract({
    backendDir,
    contractDir: join(root, 'contract'),
    log: (message) => console.log(message),
  });
  console.log(`contract: ${copied.length} file(s) updated, ${skipped.length} skipped`);
  // A single command string through the shell works on Windows and POSIX alike.
  const result = spawnSync('npm run api:gen', { cwd: root, stdio: 'inherit', shell: true });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
