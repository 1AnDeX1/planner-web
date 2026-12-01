// `npm run traceability`: writes docs/traceability-frontend.md from the tags in the names of the
// tests. The names come from the runners themselves (the unit tests are run, the e2e tests are
// listed), so nothing in the table is typed by hand.
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The scenarios of the system (working names of chapter 2 of the thesis, given by the author). */
export const SCENARIOS = new Map([
  ['UC-01', 'підключення проєкту та імпорт задач'],
  ['UC-02', 'прогноз для нової задачі'],
  ['UC-03', 'коригування набору аналогів'],
  ['UC-04', 'зворотний зв’язок «прогноз → факт»'],
  ['UC-05', 'перегляд профілю точності'],
  ['UC-06', 'командна аналітика'],
  ['UC-07', 'оцінка надійності прогнозування («Чи можна довіряти»)'],
  ['UC-08', 'реєстрація, автентифікація та керування користувачами й ролями'],
  ['UC-09', 'налаштування проєкту: параметри прогнозування, режим тексту та розклад синхронізації'],
  ['UC-10', 'створення задачі в трекері з прогнозу'],
  ['UC-11', 'планування спринту'],
  ['UC-12', 'завантаження беклогу з трекера'],
]);

export const LEVELS = [
  'юніт (domain)',
  'юніт (application)',
  'інтеграційні з HTTP-заглушкою (infrastructure)',
  'компонентні (presentation)',
  'e2e (Playwright)',
];

const ACCESSIBILITY_SPEC = 'accessibility.spec.ts';

const TAG = /\[((?:UC|FR|NFR)-\d+)\]/g;

export function tagsOf(name) {
  return [...new Set([...name.matchAll(TAG)].map((match) => match[1]))];
}

export function levelOf(file) {
  const path = file.split('\\').join('/');
  if (path.includes('e2e/') || !path.includes('/')) {
    return LEVELS[4];
  }
  const layer = /(?:^|\/)(domain|application|infrastructure|presentation)\//.exec(path)?.[1];
  const index = ['domain', 'application', 'infrastructure', 'presentation'].indexOf(layer);
  if (index < 0) {
    throw new Error(`Unknown level of the test file ${file}`);
  }
  return LEVELS[index];
}

/** The short name of a test file as the table shows it. */
function shortName(file) {
  return file
    .split('\\')
    .join('/')
    .replace(/^.*?src\/app\//, '')
    .replace(/^.*?e2e\//, 'e2e/');
}

/** `[{ file, name }]` of the JSON report of Vitest. */
export function unitTests(report) {
  return report.testResults.flatMap((result) =>
    result.assertionResults.map((test) => ({
      file: result.name,
      name: [...test.ancestorTitles, test.title].join(' › '),
    })),
  );
}

/** `[{ file, name }]` of the JSON list of Playwright. */
export function e2eTests(report) {
  const found = [];
  const walk = (suite, titles, file) => {
    for (const spec of suite.specs ?? []) {
      found.push({
        file: `e2e/specs/${file}`,
        name: [...titles, spec.title].join(' › '),
      });
    }
    for (const child of suite.suites ?? []) {
      walk(child, [...titles, child.title], file);
    }
  };
  for (const suite of report.suites ?? []) {
    walk(suite, [], suite.file);
  }
  return found;
}

export function render(tests, date) {
  const rows = new Map();
  const perLevel = new Map(LEVELS.map((level) => [level, { total: 0, tagged: 0 }]));
  for (const test of tests) {
    const level = levelOf(test.file);
    const tags = tagsOf(test.name);
    const summary = perLevel.get(level);
    summary.total++;
    summary.tagged += tags.length > 0 ? 1 : 0;
    for (const tag of tags) {
      const key = `${tag}|${level}`;
      const row = rows.get(key) ?? { count: 0, files: new Map() };
      row.count++;
      const file = shortName(test.file);
      row.files.set(file, (row.files.get(file) ?? 0) + 1);
      rows.set(key, row);
    }
  }
  const unknown = [...new Set(tests.flatMap((test) => tagsOf(test.name)))].filter(
    (tag) => tag.startsWith('UC-') && !SCENARIOS.has(tag),
  );
  if (unknown.length > 0) {
    throw new Error(`Tests name unknown scenarios: ${unknown.join(', ')}`);
  }

  const lines = [
    '# Матриця трасування тестів фронтенду',
    '',
    `Згенеровано \`npm run traceability\` ${date}; вручну не редагувати. Теги — префікси \`[UC-…]\` у назвах тестів. Юніт- і компонентні тести беруться з прогону Vitest (усі пройшли, інакше скрипт зупиняється), e2e — зі списку Playwright (\`--list\`; результат прогону — у \`build-and-checks.md\`). Тест із кількома тегами враховано в кожному з них. Ідентифікаторів FR/NFR у документах репозиторію немає, тому таких тегів тести не мають.`,
    '',
    '## Сценарії',
    '',
    '| Сценарій | Назва | Рівень | Тестів | Файли тестів (кількість) |',
    '|---|---|---|---|---|',
  ];
  const untested = [];
  /** Scenarios whose steps no end-to-end test walks through. */
  const notWalked = [];
  for (const [id, title] of SCENARIOS) {
    const own = LEVELS.filter((level) => rows.has(`${id}|${level}`));
    if (own.length === 0) {
      untested.push(`${id} «${title}»`);
      continue;
    }
    const endToEnd = [...(rows.get(`${id}|${LEVELS[4]}`)?.files.keys() ?? [])];
    if (endToEnd.every((file) => file.endsWith(ACCESSIBILITY_SPEC))) {
      notWalked.push(id);
    }
    own.forEach((level, index) => {
      const row = rows.get(`${id}|${level}`);
      const files = [...row.files]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([file, count]) => `\`${file}\` (${count})`)
        .join(', ');
      lines.push(
        `| ${index === 0 ? id : ''} | ${index === 0 ? title : ''} | ${level} | ${row.count} | ${files} |`,
      );
    });
  }

  lines.push('', '## Разом за сценаріями', '');
  lines.push(`| Сценарій | ${LEVELS.join(' | ')} | Разом |`);
  lines.push(`|---|${LEVELS.map(() => '---').join('|')}|---|`);
  for (const id of SCENARIOS.keys()) {
    const counts = LEVELS.map((level) => rows.get(`${id}|${level}`)?.count ?? 0);
    lines.push(`| ${id} | ${counts.join(' | ')} | ${counts.reduce((sum, n) => sum + n, 0)} |`);
  }

  lines.push('', '## Тести за рівнями', '');
  lines.push('| Рівень | Тестів | З них із тегом сценарію | Без тегу |');
  lines.push('|---|---|---|---|');
  let total = 0;
  let tagged = 0;
  for (const [level, summary] of perLevel) {
    total += summary.total;
    tagged += summary.tagged;
    lines.push(
      `| ${level} | ${summary.total} | ${summary.tagged} | ${summary.total - summary.tagged} |`,
    );
  }
  lines.push(`| **Разом** | **${total}** | **${tagged}** | **${total - tagged}** |`);
  lines.push(
    '',
    'Тести без тегу перевіряють наскрізні речі, що не належать одному сценарію (форматування, обгортку сховища браузера, спільні компоненти й діалоги, «Огляд»).',
    '',
    '## Сценарії без тестів',
    '',
    untested.length === 0 ? 'Таких немає.' : untested.map((item) => `- ${item}`).join('\n'),
  );
  if (notWalked.length > 0) {
    lines.push(
      '',
      '## Сценарії без наскрізного проходження',
      '',
      `${notWalked.join(', ')}: жоден e2e-тест не проходить кроки сценарію (щонайбільше перевіряється доступність його сторінок у \`${ACCESSIBILITY_SPEC}\`). Причина: у переліку наскрізних сценаріїв плану F15 (блок 4) їх немає; їхню логіку покрито юніт- та інтеграційними тестами.`,
    );
  }
  return `${lines.join('\n')}\n`;
}

function runNode(script, args, root, options = {}) {
  return spawnSync(process.execPath, [join(root, script), ...args], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    ...options,
  });
}

function main() {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const folder = join(tmpdir(), `planner-web-trace-${process.pid}`);
  mkdirSync(folder, { recursive: true });
  try {
    const unitReport = join(folder, 'unit.json');
    const unit = runNode(
      'node_modules/@angular/cli/bin/ng.js',
      ['test', '--no-watch', '--reporters=json', `--output-file=${unitReport}`],
      root,
    );
    if (unit.status !== 0) {
      console.error(`${unit.stdout}${unit.stderr}\ntraceability: the unit tests failed.`);
      process.exit(1);
    }
    const listed = runNode(
      'node_modules/@playwright/test/cli.js',
      ['test', '-c', 'e2e/playwright.config.ts', '--list', '--reporter=json'],
      root,
    );
    if (listed.status !== 0) {
      console.error(`${listed.stdout}${listed.stderr}\ntraceability: cannot list the e2e tests.`);
      process.exit(1);
    }
    const tests = [
      ...unitTests(JSON.parse(readFileSync(unitReport, 'utf8'))),
      ...e2eTests(JSON.parse(listed.stdout)),
    ];
    const target = join(root, 'docs', 'traceability-frontend.md');
    writeFileSync(target, render(tests, new Date().toISOString().slice(0, 10)));
    console.log(`traceability: ${tests.length} tests → docs/traceability-frontend.md`);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
