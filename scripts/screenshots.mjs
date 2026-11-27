#!/usr/bin/env node
/**
 * Screenshots of the application for the diploma: `npm run screenshots`.
 *
 * Takes 21 pictures into `docs/screenshots/` (1440x900, deviceScaleFactor 2, the light theme; with
 * `--dark` the dark one, files get the suffix `-dark`) with stable, consecutive names:
 *   01-login 02-forecast-form 03-forecast-result 04-cluster-and-similarity 05-analogs
 *   06-exclude-dialog 07-recalc-was-now 08-abstained-small 09-my-forecasts 10-profile-accuracy
 *   11-trust 12-estimation 13-estimation-hidden-small 14-parameters-main 15-parameters-advanced
 *   16-parameters-text-mode 17-audit 18-profile-accuracy-insufficient
 *   19-connections-issue-creation 20-fact-block 21-create-issue-dialog
 *
 * 20 and 21 show the creation of an issue, which the owner of the demo connection has not switched
 * on. The script does not switch it on: for these two pictures only it replaces
 * `capabilities.supportsIssueCreation` in the answer the page receives, and it blocks the request
 * that would create an issue (21 is taken before "create" and the dialog is cancelled). 21 uses a
 * taller window (1440x1200) so that the whole dialog is in the picture.
 *
 * Rules (plan F09, section 5):
 *  - only the demo data: signs in as the demo team lead (`lead@demo.local`, the password is read
 *    from the environment variable E2E_PASSWORD and is never printed or written) and uses the
 *    projects DEMO ("Demo Shop") and SMALL ("Small Project"); one more sign-in, at the very end
 *    and in a separate browser context, as the demo developer (`dev@demo.local`) for
 *    `18-profile-accuracy-insufficient` (a profile that has too few forecasts with a result);
 *  - nothing destructive: the only thing it creates is two forecasts of the demo user (the
 *    analog actions are local to a forecast); it does not link, delete, import or save settings,
 *    and it never switches the text mode (that picture only shows the section);
 *  - before each picture the page is checked: no `NaN`, no error block, no loading placeholder;
 *  - a page that is empty for lack of demo data (the trust page, the analytics, the accuracy) is
 *    still photographed, and the summary at the end says which pictures are empty and why;
 *  - it changes nothing in the application or in `uk.json`; nothing secret reaches a picture
 *    (the sign-in picture is taken before anything is typed).
 *
 * Language and time: the context has the locale `uk-UA` and the time zone `Europe/Kiev`; an
 * installed Chrome (else Edge) is started with `--lang=uk`, so native date fields are Ukrainian.
 *
 * Usage:  node scripts/screenshots.mjs [--dark] [--base-url http://localhost:8080]
 * The default base URL is E2E_BASE_URL, else http://localhost:4200 (start it with `npm start`; the
 * backend must run on http://localhost:5080). Against the container the pictures show the
 * production build.
 *
 * The backend limits `/auth/*` to 10 calls a minute per address; this script makes four (the page
 * load and the sign-in, twice) and keeps to the same shared ledger as the e2e tests
 * (`helpers/budget.ts`).
 *
 * The chosen project is kept only in the browser context of the run (it is thrown away at the end);
 * the script saves nothing in the application, and SMALL is only read. After the SMALL picture of
 * the estimation tab the script switches the lead back to DEMO for the pictures that follow.
 */
import { chromium } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = join(ROOT, 'docs', 'screenshots');
const LEDGER_FILE = join(tmpdir(), 'planner-e2e-ledger.json');
const WINDOW_MS = 60_000;
const LEDGER_MAX = { auth: 8, forecast: 24 };

const DEMO_NAME = 'Demo Shop';
const SMALL_NAME = 'Small Project';
const LEAD_EMAIL = 'lead@demo.local';
const DEV_EMAIL = 'dev@demo.local';

/** All names, in order, for the summary. */
export const SHOT_NAMES = [
  '01-login',
  '02-forecast-form',
  '03-forecast-result',
  '04-cluster-and-similarity',
  '05-analogs',
  '06-exclude-dialog',
  '07-recalc-was-now',
  '08-abstained-small',
  '09-my-forecasts',
  '10-profile-accuracy',
  '11-trust',
  '12-estimation',
  '13-estimation-hidden-small',
  '14-parameters-main',
  '15-parameters-advanced',
  '16-parameters-text-mode',
  '17-audit',
  '18-profile-accuracy-insufficient',
  '19-connections-issue-creation',
  '20-fact-block',
  '21-create-issue-dialog',
];

/** Parses `--dark` and `--base-url <url>` / `--base-url=<url>`. */
export function parseArgs(argv, env = process.env) {
  const options = { dark: false, baseUrl: env.E2E_BASE_URL || 'http://localhost:4200' };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--dark') {
      options.dark = true;
    } else if (arg === '--base-url') {
      const value = argv[++i];
      if (!value) {
        throw new Error('--base-url needs a value');
      }
      options.baseUrl = value;
    } else if (arg.startsWith('--base-url=')) {
      options.baseUrl = arg.slice('--base-url='.length);
    } else {
      throw new Error(`Unknown argument: ${arg} (use --dark, --base-url <url>)`);
    }
  }
  options.baseUrl = options.baseUrl.replace(/\/$/, '');
  return options;
}

/** The file name of a picture: stable, with `-dark` for the dark theme. */
export function fileNameOf(name, dark) {
  return `${name}${dark ? '-dark' : ''}.png`;
}

// ---------------------------------------------------------------------------
// The request ledger shared with the e2e tests (timestamps only, no secrets).
// ---------------------------------------------------------------------------

function readLedger(now) {
  let ledger = { auth: [], forecast: [], blockedUntil: 0 };
  try {
    if (existsSync(LEDGER_FILE)) {
      const stored = JSON.parse(readFileSync(LEDGER_FILE, 'utf8'));
      ledger = {
        auth: stored.auth ?? [],
        forecast: stored.forecast ?? [],
        blockedUntil: stored.blockedUntil ?? 0,
      };
    }
  } catch {
    // A damaged ledger is the same as an empty one.
  }
  ledger.auth = ledger.auth.filter((time) => now - time < WINDOW_MS);
  ledger.forecast = ledger.forecast.filter((time) => now - time < WINDOW_MS);
  return ledger;
}

/** Waits until `count` calls of the bucket fit under the limit, then notes them. */
async function reserve(bucket, count) {
  for (;;) {
    const now = Date.now();
    const ledger = readLedger(now);
    const waitForBlock = ledger.blockedUntil - now;
    const fits = ledger[bucket].length + count <= LEDGER_MAX[bucket];
    if (waitForBlock <= 0 && fits) {
      for (let i = 0; i < count; i++) {
        ledger[bucket].push(now);
      }
      try {
        writeFileSync(LEDGER_FILE, JSON.stringify(ledger));
      } catch {
        // The ledger only makes the run gentler.
      }
      return;
    }
    const oldest = ledger[bucket][0] ?? now;
    await new Promise((done) =>
      setTimeout(
        done,
        Math.max(
          500,
          Math.min(waitForBlock > 0 ? waitForBlock : WINDOW_MS - (now - oldest), 5_000),
        ),
      ),
    );
  }
}

// ---------------------------------------------------------------------------
// The run.
// ---------------------------------------------------------------------------

const LOADING = 'mat-progress-spinner, mat-progress-bar, [aria-busy="true"], .skeleton';

/**
 * A native date field is drawn in the language of the browser itself, not in the `locale` of the
 * context. An installed Chrome or Edge started with `--lang=uk` writes it in Ukrainian; the bundled
 * headless Chromium has no Ukrainian words for it (only the order of day, month and year follows).
 */
async function launchBrowser() {
  const args = ['--lang=uk'];
  for (const channel of ['chrome', 'msedge']) {
    try {
      const browser = await chromium.launch({ channel, args });
      console.log(`Browser: ${channel} ${browser.version()}`);
      return browser;
    } catch {
      // Not installed: try the next one.
    }
  }
  console.warn('WARNING: no installed Chrome or Edge; date fields will be in Latin letters.');
  return chromium.launch({ args });
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const password = process.env.E2E_PASSWORD;
  if (!password) {
    throw new Error(
      'E2E_PASSWORD is not set. Set it in the environment of this terminal (the password of the demo users); it is never printed or written.',
    );
  }
  mkdirSync(OUT_DIR, { recursive: true });

  const browser = await launchBrowser();
  const newContext = () =>
    browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 2,
      colorScheme: options.dark ? 'dark' : 'light',
      locale: 'uk-UA',
      timezoneId: 'Europe/Kiev',
    });
  const context = await newContext();
  let page = await context.newPage();
  page.setDefaultTimeout(20_000);

  /** @type {{name: string, file: string | null, problem: string | null, empty: string | null}[]} */
  const results = [];

  /** Waits until nothing is loading, then checks the page is fit to be photographed. */
  async function assertReady() {
    await page.waitForFunction(
      (selector) => document.querySelectorAll(selector).length === 0,
      LOADING,
      {
        timeout: 20_000,
      },
    );
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(500);
    const text = await page.evaluate(() => document.body.innerText);
    if (/\bNaN\b/.test(text)) {
      throw new Error('the page shows "NaN"');
    }
    if ((await page.locator('app-error-state').count()) > 0) {
      throw new Error('the page shows an error block');
    }
  }

  /** One picture. `emptyReason()` returns a text when the page is empty for lack of data. */
  async function shot(name, prepare, emptyReason = async () => null) {
    const file = fileNameOf(name, options.dark);
    try {
      await prepare();
      await assertReady();
      const empty = await emptyReason();
      await page.screenshot({ path: join(OUT_DIR, file) });
      results.push({ name, file, problem: null, empty });
    } catch (error) {
      results.push({
        name,
        file: null,
        problem: error instanceof Error ? error.message.split('\n')[0] : String(error),
        empty: null,
      });
    }
  }

  /** In-app navigation: no full page load, so no `/auth/refresh` call is spent. */
  const openInApp = (path) =>
    page.evaluate((target) => {
      history.pushState({}, '', target);
      dispatchEvent(new PopStateEvent('popstate'));
    }, path);

  const chooseProject = async (name) => {
    await page.locator('.project-select mat-select').click();
    await page.getByRole('option', { name: new RegExp(name) }).click();
  };

  /** `thinType`: pick a type with too little history, so the forecast is refused. */
  const fillForecastForm = async (title, estimateHours, { thinType = false } = {}) => {
    await page.getByLabel('Заголовок').fill(title);
    await page.getByLabel('Опис').fill('Large reports time out and the export to CSV is slow.');
    // The type is required; pick the first one with enough history (or, if asked, without).
    await page.getByLabel('Тип').click();
    const thin = { hasText: 'замало історії' };
    await page
      .getByRole('option')
      .filter(thinType ? thin : { hasNotText: thin.hasText })
      .first()
      .click();
    const components = page.getByRole('combobox', { name: 'Компоненти' });
    await components.fill('export');
    await components.press('Enter');
    if (estimateHours !== '') {
      await page.getByLabel('Моя оцінка, год').fill(estimateHours);
    }
  };

  // The page scrolls inside the content area of the shell, not the window.
  const scrollToTop = () =>
    page.locator('mat-sidenav-content').evaluate((element) => element.scrollTo(0, 0));

  const FORECAST_URL = /\/forecasts\/[0-9a-f-]{36}$/;
  const PROJECT_API = /\/api\/v1\/projects\/[0-9a-f-]{36}$/;
  const CREATE_ISSUE_API = /\/tracker-issue$/;
  /** The address of the DEMO forecast of picture 03, opened again for 20 and 21. */
  let demoForecastPath = null;

  /** Only what the page is told changes; nothing is sent to the server but the usual read. */
  const showIssueCreation = async (route) => {
    if (route.request().method() !== 'GET') {
      return route.fallback();
    }
    const response = await route.fetch();
    if (!response.ok()) {
      return route.fulfill({ response });
    }
    const project = await response.json();
    project.capabilities = { ...project.capabilities, supportsIssueCreation: true };
    return route.fulfill({ response, json: project });
  };
  const settingsLink = (label) => page.locator('.settings-links a').filter({ hasText: label });
  const cards = () => page.locator('ul[aria-labelledby="analogs-list-title"] app-analog-card');

  try {
    // 01: the sign-in page, before anything is typed.
    await reserve('auth', 1);
    await page.goto(`${options.baseUrl}/login`);
    await page.locator('input[type="email"]').waitFor();
    await shot('01-login', async () => {});

    // The sign-in itself (the password goes only into the form).
    await reserve('auth', 1);
    await page.locator('input[type="email"]').fill(LEAD_EMAIL);
    await page.locator('input[type="password"]').fill(password);
    await page.locator('button[type="submit"]').click();
    await page.waitForURL(/\/forecast$/, { timeout: 30_000 });
    await page.locator('mat-toolbar').waitFor();
    await reserve('forecast', 12);

    // 02: the form of DEMO, filled in (not sent yet).
    await shot('02-forecast-form', async () => {
      await chooseProject(DEMO_NAME);
      await fillForecastForm('Export reports to Excel for large projects', '8');
    });

    // 03: the result.
    await shot('03-forecast-result', async () => {
      await page.getByRole('button', { name: 'Розрахувати' }).click();
      await page.waitForURL(FORECAST_URL);
      demoForecastPath = new URL(page.url()).pathname;
      await page.locator('app-range-bar svg').waitFor();
      await page.locator('app-confidence-badge').waitFor();
      await scrollToTop();
    });

    // 04: the group of similar issues the forecast is made from, and how alike the analogs are.
    await shot(
      '04-cluster-and-similarity',
      async () => {
        await page
          .getByRole('heading', { name: /Група схожих задач/ })
          .evaluate((el) => el.scrollIntoView({ block: 'start' }));
      },
      async () => ((await cards().count()) === 0 ? 'no analogs in the list' : null),
    );

    // 05: the analogs and their chart (the chart loads when the block comes into view).
    await shot(
      '05-analogs',
      async () => {
        await page.locator('.chart-block').scrollIntoViewIfNeeded();
        await page.locator('app-analogs-chart canvas').first().waitFor({ timeout: 30_000 });
        await page.locator('.chart-block').evaluate((el) => el.scrollIntoView({ block: 'start' }));
        await cards().first().waitFor();
      },
      async () => ((await cards().count()) === 0 ? 'no analogs in the list' : null),
    );

    // 06: the dialog for setting an analog aside (a reason chosen, not confirmed yet).
    await shot('06-exclude-dialog', async () => {
      await cards().first().getByRole('button', { name: 'Не підходить' }).click();
      const dialog = page.getByRole('dialog');
      await dialog.getByRole('radio', { name: 'Аномалія' }).check();
    });

    // 07: "was -> now" after setting analogs aside, one at a time until the range changes.
    await shot(
      '07-recalc-was-now',
      async () => {
        const summary = page.locator('.summary');
        const before = await summary.innerText().catch(() => '');
        // The dialog of 06 is open: confirm it, then go on if the range did not change.
        let step = 0;
        while (step < 5) {
          if (step > 0) {
            await cards().first().getByRole('button', { name: 'Не підходить' }).click();
            await page.getByRole('dialog').getByRole('radio', { name: 'Аномалія' }).check();
          }
          await page.getByRole('dialog').getByRole('button', { name: 'Виключити' }).click();
          await page.getByRole('dialog').waitFor({ state: 'hidden' });
          await page.waitForFunction(
            () => document.querySelectorAll('mat-progress-bar').length === 0,
            null,
            {
              timeout: 20_000,
            },
          );
          step++;
          if ((await summary.innerText()) !== before) {
            break;
          }
        }
        await scrollToTop();
        await page.locator('app-change-chip').waitFor({ timeout: 5_000 });
        await page.locator('app-change-chip').scrollIntoViewIfNeeded();
      },
      async () => null,
    );

    // 08: a refusal on SMALL.
    await shot('08-abstained-small', async () => {
      await openInApp('/forecast');
      await page.waitForURL(/\/forecast$/);
      await chooseProject(SMALL_NAME);
      await fillForecastForm('Export the list to CSV', '', { thinType: true });
      await page.getByRole('button', { name: 'Розрахувати' }).click();
      await page.waitForURL(FORECAST_URL);
      await page.getByRole('heading', { name: 'Прогноз неможливий' }).waitFor();
    });

    // 09: my forecasts (DEMO).
    await shot(
      '09-my-forecasts',
      async () => {
        await chooseProject(DEMO_NAME);
        await page.getByRole('link', { name: 'Мої прогнози' }).click();
        await page.getByRole('heading', { name: 'Мої прогнози' }).waitFor();
        await page.locator('tbody tr').first().waitFor();
      },
      async () => ((await page.locator('tbody tr').count()) === 0 ? 'the list is empty' : null),
    );

    // 10: the profile, the accuracy section.
    await shot(
      '10-profile-accuracy',
      async () => {
        await page.getByRole('link', { name: 'Профіль' }).click();
        await page
          .locator('app-accuracy-section .tile, app-accuracy-section .insufficient')
          .first()
          .waitFor({ timeout: 20_000 });
        await page
          .locator('app-accuracy-section')
          .evaluate((el) => el.scrollIntoView({ block: 'center' }));
      },
      async () =>
        (await page.locator('app-accuracy-section .insufficient').count()) > 0
          ? 'the accuracy profile says there is not enough data (too few forecasts with a recorded result)'
          : null,
    );

    // 11: "Чи можна довіряти".
    const analyticsEmpty = (label) => async () => {
      if ((await page.locator('mat-tab-nav-panel app-bar-chart').count()) === 0) {
        return `${label}: no chart (no months or groups with enough data, or the section is not for this role)`;
      }
      return null;
    };
    await shot(
      '11-trust',
      async () => {
        await page.getByRole('link', { name: 'Аналітика' }).click();
        await page.getByRole('heading', { name: 'Чи можна довіряти прогнозам' }).waitFor();
        await page.waitForFunction(
          () => document.querySelectorAll('mat-tab-nav-panel [role="status"]').length === 0,
          null,
          { timeout: 30_000 },
        );
        await page
          .locator('mat-tab-nav-panel app-bar-chart canvas')
          .first()
          .waitFor({ timeout: 8_000 })
          .catch(() => {});
      },
      analyticsEmpty('trust'),
    );

    // 12: the estimation tab.
    await shot(
      '12-estimation',
      async () => {
        await page.getByRole('tab', { name: 'Оцінювання в команді' }).click();
        await page.waitForFunction(
          () => document.querySelectorAll('mat-tab-nav-panel [role="status"]').length === 0,
          null,
          { timeout: 30_000 },
        );
        await page
          .locator('mat-tab-nav-panel app-bar-chart canvas')
          .first()
          .waitFor({ timeout: 8_000 })
          .catch(() => {});
      },
      analyticsEmpty('estimation'),
    );

    // 13: the estimation tab of SMALL, where some groups are hidden (read only).
    await shot(
      '13-estimation-hidden-small',
      async () => {
        await chooseProject(SMALL_NAME);
        await page.waitForFunction(
          () => document.querySelectorAll('mat-tab-nav-panel [role="status"]').length === 0,
          null,
          { timeout: 30_000 },
        );
        await page
          .locator('mat-tab-nav-panel app-bar-chart canvas')
          .first()
          .waitFor({ timeout: 8_000 })
          .catch(() => {});
      },
      async () => {
        // textContent, because the table sits in a closed <details>.
        const text = await page.locator('mat-tab-nav-panel').evaluate((el) => el.textContent ?? '');
        return /замала для показу|Частину груп приховано/.test(text)
          ? null
          : 'UNEXPECTED: no hidden group is shown on SMALL';
      },
    );
    // Back to DEMO for the pictures that follow (the choice lives only in this browser context).
    await chooseProject(DEMO_NAME);

    // 14: the main parameters of the forecast (read only: nothing is typed or saved).
    await shot(
      '14-parameters-main',
      async () => {
        await settingsLink('Параметри прогнозу').click();
        await page.locator('li[data-key="alphaText"] input').waitFor();
        await scrollToTop();
      },
      async () => null,
    );

    // 15: the technical parameters ("Додатково"), the folded panel opened.
    await shot(
      '15-parameters-advanced',
      async () => {
        const panel = page.locator('mat-expansion-panel.advanced');
        await panel.getByRole('button', { name: /Додатково/ }).click();
        await page.locator('li[data-key="seed"] input').waitFor();
        await panel.evaluate((el) => el.scrollIntoView({ block: 'start' }));
      },
      async () => null,
    );

    // 16: the section of the text mode. Only looked at: the mode is never switched here (`claude`
    // would send the texts of the issues to a third party).
    await shot(
      '16-parameters-text-mode',
      async () => {
        const section = page.locator('section[aria-labelledby="text-title"]');
        await section.waitFor();
        await section.evaluate((el) => el.scrollIntoView({ block: 'start' }));
      },
      async () => null,
    );

    // 17: the journal.
    await shot(
      '17-audit',
      async () => {
        await settingsLink('Журнал змін').click();
        await page.locator('table.entries tbody tr, app-empty-state').first().waitFor();
      },
      async () =>
        (await page.locator('table.entries tbody tr').count()) === 0
          ? 'the journal of the project has no entries (nothing was changed in it since the seed)'
          : null,
    );

    // 19: the connections of the lead, with the switch of issue creation (looked at, not used).
    await shot(
      '19-connections-issue-creation',
      async () => {
        await page.getByRole('link', { name: 'Підключення' }).click();
        await page.locator('table.connections tbody tr, app-empty-state').first().waitFor();
        await scrollToTop();
      },
      async () =>
        (await page.locator('table.connections mat-slide-toggle').count()) === 0
          ? 'UNEXPECTED: the lead owns no connection with the switch of issue creation'
          : null,
    );

    // 20 and 21: see the note at the top of the file.
    await context.route(PROJECT_API, showIssueCreation);
    await context.route(CREATE_ISSUE_API, (route) => route.abort());
    const createButton = () => page.getByRole('button', { name: 'Створити в Jira' });

    // 20: the forecast with its "actual result" card.
    await shot('20-fact-block', async () => {
      if (demoForecastPath === null) {
        throw new Error('there is no DEMO forecast (picture 03 failed)');
      }
      await openInApp(demoForecastPath);
      await createButton().waitFor();
      await page
        .locator('app-forecast-view mat-card')
        .first()
        .evaluate((el) => el.scrollIntoView({ block: 'start' }));
    });

    // 21: the dialog with its defaults (both boxes empty); cancelled afterwards.
    await shot('21-create-issue-dialog', async () => {
      await page.setViewportSize({ width: 1440, height: 1200 });
      await createButton().click();
      const dialog = page.getByRole('dialog');
      await dialog.getByRole('checkbox', { name: 'Додати діапазон прогнозу в опис' }).waitFor();
    });
    const cancel = page.getByRole('dialog').getByRole('button', { name: 'Скасувати' });
    if ((await cancel.count()) > 0) {
      await cancel.click();
    }

    // 18: the accuracy section of the demo developer (too few forecasts with a result).
    // A separate browser context: the lead's session stays untouched and is closed first.
    await context.close();
    const devContext = await newContext();
    page = await devContext.newPage();
    page.setDefaultTimeout(20_000);
    await reserve('auth', 1);
    await page.goto(`${options.baseUrl}/login`);
    await page.locator('input[type="email"]').waitFor();
    await reserve('auth', 1);
    await page.locator('input[type="email"]').fill(DEV_EMAIL);
    await page.locator('input[type="password"]').fill(password);
    await page.locator('button[type="submit"]').click();
    await page.waitForURL(/\/forecast$/, { timeout: 30_000 });
    await page.locator('mat-toolbar').waitFor();
    await shot(
      '18-profile-accuracy-insufficient',
      async () => {
        await page.getByRole('link', { name: 'Профіль' }).click();
        await page
          .locator('app-accuracy-section .tile, app-accuracy-section .insufficient')
          .first()
          .waitFor({ timeout: 20_000 });
        await page
          .locator('app-accuracy-section')
          .evaluate((el) => el.scrollIntoView({ block: 'center' }));
      },
      async () => {
        const section = page.locator('app-accuracy-section');
        if ((await section.locator('.insufficient').count()) === 0) {
          return 'UNEXPECTED: the profile of dev@demo.local is not in the "not enough data" state';
        }
        if (/\d/.test(await section.evaluate((el) => el.textContent ?? ''))) {
          return 'UNEXPECTED: the accuracy section shows a digit in the "not enough data" state';
        }
        return 'the accuracy profile says there is not enough data (no digits, by design)';
      },
    );
  } finally {
    await browser.close();
  }

  // The summary, in the order of the plan.
  const ordered = SHOT_NAMES.map(
    (name) =>
      results.find((r) => r.name === name) ?? {
        name,
        file: null,
        problem: 'not reached (an earlier step failed)',
        empty: null,
      },
  );
  console.log(`\nScreenshots (${options.dark ? 'dark' : 'light'} theme) in docs/screenshots/:`);
  for (const r of ordered) {
    console.log(
      `  ${r.file ? 'ok     ' : 'FAILED '} ${r.name}${r.problem ? `  - ${r.problem}` : ''}`,
    );
  }
  const empties = ordered.filter((r) => r.empty);
  if (empties.length > 0) {
    console.log(
      '\nWARNING: these pictures are empty or thin for lack of demo data (see docs/open-questions.md):',
    );
    for (const r of empties) {
      console.log(`  ${r.name}: ${r.empty}`);
    }
  }
  const failed = ordered.filter((r) => !r.file);
  if (failed.length > 0) {
    console.log(`\n${failed.length} picture(s) were not taken.`);
    process.exitCode = 1;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
}
