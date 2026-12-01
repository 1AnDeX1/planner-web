import { Browser, BrowserContext, Locator, Page, expect, test } from '@playwright/test';
import type { E2eData } from '../global-setup';
import { password } from './accounts';

export function demoData(): E2eData {
  return JSON.parse(process.env['E2E_DATA'] ?? '{}') as E2eData;
}

export interface Session {
  readonly page: Page;
  /** Errors of the page since the session was opened (expected 4xx answers are not errors). */
  readonly problems: string[];
}

/** An expected refusal of the API ("not found", "forbidden") is logged by the browser itself. */
const EXPECTED = /Failed to load resource.*status of 4\d\d/;

/**
 * One browser context and page for a spec file, with at most one sign-in (the backend allows ten
 * calls of `/auth/*` a minute, and the refresh cookie rotates, so a state is never shared between
 * files). Every test of the file fails when the page reported an error. With `serial: false` the
 * tests are independent: a failure starts a new context, and the next test signs in again.
 */
export function useSession({ serial = true }: { serial?: boolean } = {}): Session {
  let context: BrowserContext;
  let page: Page;
  const problems: string[] = [];

  // Tests that build on each other stop at the first failure.
  if (serial) {
    test.describe.configure({ mode: 'serial' });
  }

  test.beforeAll(async ({ browser }: { browser: Browser }, info) => {
    context = await browser.newContext({
      baseURL: info.project.use.baseURL,
      locale: 'uk-UA',
      viewport: info.project.use.viewport,
    });
    page = await context.newPage();
    page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
    page.on('console', (message) => {
      if (['error', 'warning'].includes(message.type()) && !EXPECTED.test(message.text())) {
        problems.push(`${message.type()}: ${message.text()}`);
      }
    });
  });

  test.afterEach(() => {
    expect(problems.splice(0), 'errors and warnings in the console').toEqual([]);
  });

  test.afterAll(async () => {
    await context.close();
  });

  return {
    get page() {
      return page;
    },
    problems,
  };
}

/**
 * Signs in through the form. When the login limit of the backend is used up (429), the form shows a
 * countdown; the helper waits for it to end, as a user would, and sends the form again.
 */
export async function signIn(page: Page, email: string): Promise<void> {
  if (!page.url().endsWith('/login')) {
    await page.goto('/login');
  }
  const submit = page.getByRole('button', { name: 'Увійти' });
  const countdown = page.getByRole('timer');
  await page.getByRole('textbox', { name: 'E-mail' }).fill(email);
  for (let attempt = 0; attempt < 3; attempt++) {
    // The form drops the password after every attempt.
    await page.locator('input[type="password"]').fill(password());
    await expect(submit).toBeEnabled();
    const answer = page.waitForResponse((response) =>
      response.url().includes('/api/v1/auth/login'),
    );
    await submit.click();
    if ((await answer).status() !== 429) {
      break;
    }
    await expect(countdown).toBeVisible();
    await expect(countdown).toBeHidden({ timeout: 75_000 });
  }
  await expect(page.locator('mat-sidenav')).toBeVisible();
}

/**
 * Moves inside the application, without a full load: a reload would spend a refresh call of the
 * login limit.
 */
export async function open(page: Page, path: string): Promise<void> {
  await page.evaluate((target) => {
    history.pushState({}, '', target);
    dispatchEvent(new PopStateEvent('popstate'));
  }, path);
  await expect(page).toHaveURL(new RegExp(`${path.replace(/[?]/g, '\\?')}$|/40[34]$`));
}

/** Clicks an item of the main menu. */
export async function menu(page: Page, name: string): Promise<void> {
  await page.locator('mat-sidenav').getByRole('link', { name, exact: true }).click();
}

export async function chooseProject(page: Page, name: string): Promise<void> {
  const select = page.locator('.project-select mat-select');
  if (!(await select.innerText()).includes(name)) {
    await select.click();
    await page.getByRole('option', { name: new RegExp(name) }).click();
  }
}

/** The page of the result of a new forecast, filled in the form like a user does. */
export async function createForecast(page: Page, title: string, type: string): Promise<void> {
  await menu(page, 'Прогноз');
  await page.getByRole('textbox', { name: 'Заголовок' }).fill(title);
  await page.getByRole('combobox', { name: /Тип/ }).click();
  // The form lists the types of the history in their own spelling ("bug" for "Bug").
  await page.getByRole('option', { name: new RegExp(`^${type} · `, 'i') }).click();
  await page.getByRole('textbox', { name: /Моя оцінка/ }).fill('8');
  await page.getByRole('button', { name: 'Розрахувати' }).click();
  await expect(page).toHaveURL(/\/forecasts\/[0-9a-f-]{36}$/);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
}

/** The text of the main area holds no leftovers of missing values. */
export async function expectNoBrokenValues(area: Locator): Promise<void> {
  await expect(area).not.toContainText(/NaN|undefined|Invalid Date|\[object|—\s?%/);
}
