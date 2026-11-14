// Proves that `npm run lint:arch` really catches boundary violations (npm run lint:arch:selftest).
// Temporary files are always removed (try/finally).
import { existsSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const bin = join(root, 'node_modules', 'dependency-cruiser', 'bin', 'dependency-cruiser.mjs');

function cruise() {
  const result = spawnSync(process.execPath, [bin, 'src', '--config', '.dependency-cruiser.cjs'], {
    cwd: root,
    encoding: 'utf8',
  });
  return { status: result.status, output: `${result.stdout}${result.stderr}` };
}

const cases = [
  {
    name: 'domain -> @angular/core',
    file: join(root, 'src', 'app', 'domain', '__arch_selftest__.ts'),
    content: "import { signal } from '@angular/core';\nexport const selftest = signal(0);\n",
    rule: 'domain-imports-only-domain',
  },
  {
    name: 'presentation -> infrastructure',
    file: join(root, 'src', 'app', 'presentation', '__arch_selftest__.ts'),
    content:
      "import { mapHttpError } from '../infrastructure/http/problem-mapper';\nexport const selftest = mapHttpError;\n",
    rule: 'presentation-no-infrastructure',
  },
];

let failed = false;
try {
  const baseline = cruise();
  if (baseline.status !== 0) {
    console.error(`selftest: baseline lint:arch is already red, fix it first\n${baseline.output}`);
    failed = true;
  } else {
    for (const testCase of cases) {
      writeFileSync(testCase.file, testCase.content);
      const { status, output } = cruise();
      rmSync(testCase.file, { force: true });
      if (status === 0 || !output.includes(testCase.rule)) {
        console.error(
          `selftest FAILED: "${testCase.name}" was not caught by rule ${testCase.rule}\n${output}`,
        );
        failed = true;
      } else {
        console.log(`selftest ok: "${testCase.name}" is caught by ${testCase.rule}`);
      }
    }
  }
} finally {
  for (const testCase of cases) {
    if (existsSync(testCase.file)) {
      rmSync(testCase.file, { force: true });
    }
  }
}
process.exit(failed ? 1 : 0);
