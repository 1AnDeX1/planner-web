// `npm run test:e2e`: the end-to-end tests on a clean demo database.
//
// Without E2E_API_URL it starts a throw-away backend stack (compose project "planner-e2e", from the
// images already built, nothing is downloaded or built), runs Playwright against it and removes the
// stack with its volumes. With E2E_API_URL it only runs Playwright against that backend.
//
// Environment: E2E_PASSWORD (required, the password of the demo users), E2E_API_PORT (5081),
// E2E_WEB_PORT (4202), E2E_BACKEND_DIR (../planner-api), E2E_KEEP_STACK=1 (leave the stack running).
// Arguments are passed to `playwright test`.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The only compose project this script ever creates or removes. */
const PROJECT = 'planner-e2e';
const IMAGES = ['planner-api', 'postgres:16'];

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function fail(message) {
  console.error(`test:e2e: ${message}`);
  process.exit(1);
}

function run(command, args, env, options = {}) {
  return spawnSync(command, args, { cwd: root, env, stdio: 'inherit', ...options });
}

function playwright(env) {
  const cli = join(root, 'node_modules', '@playwright', 'test', 'cli.js');
  const args = ['test', '-c', 'e2e/playwright.config.ts', ...process.argv.slice(2)];
  return run(process.execPath, [cli, ...args], env).status ?? 1;
}

if (!process.env.E2E_PASSWORD) {
  fail('set E2E_PASSWORD (the password of the demo users) in this terminal.');
}

if (process.env.E2E_API_URL) {
  process.exit(playwright(process.env));
}

const backend = resolve(root, process.env.E2E_BACKEND_DIR ?? '../planner-api');
const composeFile = join(backend, 'docker-compose.yml');
if (!existsSync(composeFile)) {
  fail(`no backend at ${backend} (set E2E_BACKEND_DIR, or E2E_API_URL for a running backend).`);
}
for (const image of IMAGES) {
  if (run('docker', ['image', 'inspect', image], process.env, { stdio: 'ignore' }).status !== 0) {
    fail(`the image "${image}" is not here; build it in planner-api (nothing is downloaded).`);
  }
}

const port = process.env.E2E_API_PORT ?? '5081';
const env = {
  ...process.env,
  E2E_API_PORT: port,
  // The demo users of the new database get the password the tests know.
  SEED_PASSWORD: process.env.E2E_PASSWORD,
  SEED_DEMO_FEEDBACK: 'true',
  SEED_DEMO_FEEDBACK_RESET: 'false',
  SEED_DEMO_FEEDBACK_LINK_ACCOUNTS: 'false',
};
const compose = [
  'compose',
  '-p',
  PROJECT,
  '--project-directory',
  backend,
  '-f',
  composeFile,
  '-f',
  join(root, 'e2e', 'docker-compose.e2e.yml'),
];
const down = () => run('docker', [...compose, 'down', '-v', '--remove-orphans'], env);

let status = 1;
// A stack left by an interrupted run would not be clean.
down();
try {
  const up = run(
    'docker',
    [...compose, 'up', '-d', '--no-build', '--pull', 'never', '--wait'],
    env,
  );
  if (up.status !== 0) {
    console.error('test:e2e: the backend stack did not become healthy.');
    run('docker', [...compose, 'logs', '--tail', '60', 'api'], env);
  } else {
    status = playwright({ ...env, E2E_API_URL: `http://localhost:${port}` });
  }
} finally {
  if (process.env.E2E_KEEP_STACK === '1') {
    console.log(`test:e2e: the stack "${PROJECT}" is left running on :${port}.`);
  } else {
    down();
  }
}
process.exit(status);
