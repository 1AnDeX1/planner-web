import { Page, expect, test } from '@playwright/test';
import { LEAD_EMAIL } from '../helpers/accounts';
import { chooseProject, demoData, menu, open, signIn, useSession } from '../helpers/app';

const session = useSession({ serial: false });
const admin = (page: string) => () => `/admin/projects/${demoData().projectId}/${page}`;

const PAGES: readonly (readonly [string, () => string])[] = [
  ['overview', () => '/overview'],
  ['new forecast', () => '/forecast'],
  ['forecast with analogs', () => `/forecasts/${demoData().forecastId}`],
  ['my forecasts', () => '/forecasts'],
  ['sprint plans', () => '/sprints'],
  ['new sprint plan', () => '/sprints/new'],
  ['can it be trusted', () => '/analytics?tab=trust'],
  ['calibration', () => '/analytics?tab=calibration'],
  ['team estimation', () => '/analytics?tab=estimation'],
  ['data coverage', () => '/analytics?tab=data'],
  ['against the team', () => '/analytics?tab=versus'],
  ['profile', () => '/profile'],
  ['connections', () => '/admin/connections'],
  ['new project wizard', () => '/admin/projects/new'],
  ['parameters', admin('parameters')],
  ['synchronisation', admin('sync')],
  ['members', admin('members')],
  ['data quality', admin('data-quality')],
  ['audit', admin('audit')],
  ['project settings', admin('settings')],
];

/**
 * Every link, button and field a pointer can hit, lower than its limit: 24 px in a table, 44 px
 * elsewhere. Measured is the area that takes the click: the touch target of a Material control, the
 * box of a form field, not the bare input inside it.
 */
function smallTargets(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const found: string[] = [];
    const selector = 'a[href], button, [role="button"], select, input, mat-select';
    for (const element of document.querySelectorAll<HTMLElement>(selector)) {
      const style = getComputedStyle(element);
      const own = element.getBoundingClientRect();
      if (style.visibility === 'hidden' || own.width <= 1 || own.height <= 1) {
        continue;
      }
      if (element.closest('.visually-hidden, .cdk-visually-hidden, [inert]')) {
        continue;
      }
      const areas = [element];
      const field = element.matches('input, mat-select')
        ? element.closest<HTMLElement>('.mat-mdc-text-field-wrapper')
        : null;
      if (field !== null && element.closest('mat-paginator') === null) {
        areas.push(field);
      }
      // A native radio or checkbox is clicked through its label.
      const label = element.matches('input[type="radio"], input[type="checkbox"]')
        ? element.closest('label')
        : null;
      if (label !== null) {
        areas.push(label);
      }
      const control = element.closest('.mdc-checkbox, .mdc-radio, .mdc-switch') ?? element;
      areas.push(...control.querySelectorAll<HTMLElement>('[class*="touch-target"]'));
      const height = Math.max(...areas.map((area) => area.getBoundingClientRect().height));
      const limit = element.closest('table') ? 24 : 44;
      if (height < limit - 0.5) {
        const name = (element.getAttribute('aria-label') ?? element.textContent ?? '').trim();
        found.push(
          `${element.tagName.toLowerCase()}.${element.classList[0] ?? ''} "${name.slice(0, 40)}" ` +
            `${Math.round(height * 10) / 10} px < ${limit}`,
        );
      }
    }
    return [...new Set(found)];
  });
}

/** One sign-in for the tests that need one; again after a failure has replaced the context. */
async function ensureSignedIn(page: Page): Promise<void> {
  if ((await page.locator('mat-sidenav').count()) === 0) {
    await signIn(page, LEAD_EMAIL);
    await chooseProject(page, 'Demo Shop');
  }
}

async function settled(page: Page): Promise<void> {
  await expect(page.locator('app-skeleton')).toHaveCount(0);
  await expect(page.locator('mat-progress-bar, mat-progress-spinner')).toHaveCount(0);
}

/** The document is as tall as the window: nothing to scroll. */
async function expectNoScroll(page: Page): Promise<void> {
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.evaluate(
      (theme) => document.documentElement.setAttribute('data-theme', theme),
      colorScheme,
    );
    const size = await page.evaluate(() => [document.documentElement.scrollHeight, innerHeight]);
    expect(size[0], `height of the document (${colorScheme})`).toBe(size[1]);
  }
}

test('the pages without a session: targets, and no scroll on "not found"', async () => {
  const { page } = session;
  const found: string[] = [];
  for (const path of ['/login', '/register']) {
    await page.goto(path);
    await expect(page.locator('h1')).toBeVisible();
    found.push(...(await smallTargets(page)).map((item) => `${path}: ${item}`));
  }
  for (const path of ['/404', '/403']) {
    await page.goto(path);
    await expect(page.locator('h1')).toBeVisible();
    await expectNoScroll(page);
    found.push(...(await smallTargets(page)).map((item) => `${path}: ${item}`));
  }
  expect(found, `targets below the limit:\n${found.join('\n')}`).toEqual([]);
});

test('every target of the pages of a team lead is large enough', async () => {
  const { page } = session;
  await ensureSignedIn(page);
  const found: string[] = [];
  for (const width of [1440, 800]) {
    await page.setViewportSize({ width, height: 900 });
    for (const [name, path] of PAGES) {
      await open(page, path());
      await expect(page.locator('main h1, main h2').first()).toBeVisible();
      await settled(page);
      found.push(...(await smallTargets(page)).map((item) => `${width} ${name}: ${item}`));
    }
  }
  console.log(`targets below the limit: ${found.length}\n${found.join('\n')}`);
  expect(found).toEqual([]);
});

test('the plate with "save" of a sprint plan stays in view and hides nothing for good', async () => {
  const { page } = session;
  await page.setViewportSize({ width: 1440, height: 900 });
  await ensureSignedIn(page);
  await menu(page, 'Планування спринту');
  await open(page, '/sprints/new');
  await page.getByRole('textbox', { name: 'Назва плану' }).fill('E2E layout');
  await page.getByRole('textbox', { name: /Ємність, год/ }).fill('45');
  await page.getByRole('button', { name: 'Додати', exact: true }).click();
  await page.getByRole('menuitem', { name: 'З моїх прогнозів' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('checkbox', { disabled: false }).first().check();
  await dialog.getByRole('button', { name: /^Додати/ }).click();
  await expect(page.locator('app-sprint-result')).toBeVisible();
  await settled(page);

  await expect(page.locator('.save-dock')).toHaveCSS('position', 'sticky');
  for (const width of [1440, 800]) {
    await page.setViewportSize({ width, height: 900 });
    const seen = await page.evaluate(async () => {
      const dock = document.querySelector<HTMLElement>('.save-dock')!;
      const scroller = dock.closest<HTMLElement>('mat-sidenav-content')!;
      const frame = (): Promise<unknown> =>
        new Promise((resolve) => requestAnimationFrame(resolve));
      const button = (): DOMRect => dock.querySelector('button')!.getBoundingClientRect();
      const others = [
        ...document.querySelectorAll<HTMLElement>(
          'app-sprint-editor-page :is(button, a[href], input, summary, table, canvas)',
        ),
      ].filter((element) => !dock.contains(element) && element.checkVisibility());
      const name = (element: Element): string =>
        `${element.tagName} ${element.getAttribute('aria-label') ?? ''}`;
      const under = (element: Element): boolean => {
        const box = element.getBoundingClientRect();
        return box.height > 0 && box.bottom > dock.getBoundingClientRect().top + 1;
      };

      // The button is in the window on opening and at every position, at the edge of the window.
      const away: number[] = [];
      const gaps: number[] = [];
      for (let top = 0; top < scroller.scrollHeight - scroller.clientHeight; top += 200) {
        scroller.scrollTop = top;
        await frame();
        if (button().top < 0 || button().bottom > innerHeight) away.push(top);
        const gap = scroller.getBoundingClientRect().bottom - dock.getBoundingClientRect().bottom;
        if (Math.abs(gap) > 1) gaps.push(gap);
      }
      // At the end of the page the strip lies over nothing.
      scroller.scrollTop = scroller.scrollHeight;
      await frame();
      const hiddenAtTheEnd = others.filter(under).map(name);
      // Whatever gets the focus is brought clear of the strip.
      const hiddenWithFocus: string[] = [];
      for (const element of others.filter((item) => item.matches('button, a, input, summary'))) {
        if (element.matches(':disabled')) continue;
        scroller.scrollTop = 0;
        await frame();
        element.focus();
        await frame();
        if (under(element)) hiddenWithFocus.push(name(element));
      }
      return { away, gaps, hiddenAtTheEnd, hiddenWithFocus };
    });
    expect(seen, `the strip with "save" at ${width} px`).toEqual({
      away: [],
      gaps: [],
      hiddenAtTheEnd: [],
      hiddenWithFocus: [],
    });
  }
});
