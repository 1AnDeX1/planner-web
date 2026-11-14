// npm run start:mock: Prism mock server (port 4010) + ng serve proxied to it. Stops both on exit.
import { spawn, spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const isWindows = process.platform === 'win32';
const bin = (name) => join(root, 'node_modules', '.bin', isWindows ? `${name}.cmd` : name);

const children = [];
let stopping = false;

function killTree(child) {
  if (!child.pid || child.exitCode !== null) {
    return;
  }
  if (isWindows) {
    spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
  } else {
    child.kill('SIGTERM');
  }
}

function stopAll(code) {
  if (stopping) {
    return;
  }
  stopping = true;
  children.forEach(killTree);
  process.exit(code);
}

function start(name, args) {
  // One command string: with `shell` Node would otherwise warn about unescaped arguments (DEP0190).
  const command = [`"${bin(name)}"`, ...args].join(' ');
  const child = spawn(command, { cwd: root, stdio: 'inherit', shell: true });
  children.push(child);
  child.on('exit', (code) => stopAll(code ?? 1));
  return child;
}

process.on('SIGINT', () => stopAll(0));
process.on('SIGTERM', () => stopAll(0));
process.on('exit', () => children.forEach(killTree));

start('prism', ['mock', 'contract/planner.v1.json', '-p', '4010', '-d']);
start('ng', ['serve', '--proxy-config', 'proxy.mock.conf.json']);
