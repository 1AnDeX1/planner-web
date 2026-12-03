import AxeBuilder from '@axe-core/playwright';
import { Page, TestInfo, expect, test } from '@playwright/test';
import { LEAD_EMAIL } from '../helpers/accounts';
import { chooseProject, demoData, open, signIn, useSession } from '../helpers/app';

const session = useSession({ serial: false });
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'];

/**
 * The check is of the colours a user sees once a theme is applied, not of a colour half way
 * through a transition: without this, text can be measured in the colour of the previous theme.
 */
async function showThemeAtOnce(page: Page, colorScheme: 'light' | 'dark'): Promise<void> {
  await page.addStyleTag({
    content: '*, *::before, *::after { transition: none !important; animation: none !important; }',
  });
  await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
  // The theme is the attribute on <html> (light unless chosen); the system setting alone no longer
  // changes it, so both themes are put there for the check.
  await page.evaluate(
    (theme) => document.documentElement.setAttribute('data-theme', theme),
    colorScheme,
  );
  await expect(page.locator('html')).toHaveCSS('color-scheme', colorScheme);
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
}

/** No critical or serious violation of WCAG 2.2 AA, in the light and in the dark theme. */
async function expectAccessible(page: Page, info: TestInfo): Promise<void> {
  await expect(page.locator('app-skeleton')).toHaveCount(0);
  await expect(page.locator('mat-progress-bar, mat-progress-spinner')).toHaveCount(0);
  for (const colorScheme of ['light', 'dark'] as const) {
    await showThemeAtOnce(page, colorScheme);
    const result = await new AxeBuilder({ page }).withTags(TAGS).analyze();
    const found = result.violations.map((violation) => ({
      theme: colorScheme,
      id: violation.id,
      impact: violation.impact,
      targets: violation.nodes.slice(0, 5).map((node) => node.target.join(' ')),
      why: violation.nodes[0]?.failureSummary,
    }));
    if (found.length > 0) {
      await info.attach(`axe-${colorScheme}.json`, {
        body: JSON.stringify(found, null, 2),
        contentType: 'application/json',
      });
      for (const item of found) {
        // Lesser findings do not fail the test, but they are not silent either.
        info.annotations.push({ type: 'axe', description: JSON.stringify(item) });
      }
    }
    // No rule and no element is exempt.
    const blocking = found.filter(
      (item) => item.impact === 'critical' || item.impact === 'serious',
    );
    expect(blocking, `critical and serious violations (${colorScheme})`).toEqual([]);
  }
}

test('[UC-08] the login page has no serious violation', async ({}, info) => {
  await session.page.goto('/login');
  await expect(session.page.getByRole('button', { name: 'Увійти' })).toBeVisible();

  await expectAccessible(session.page, info);
});

const PAGES: readonly (readonly [string, string, () => string])[] = [
  ['', 'overview', () => '/overview'],
  ['[UC-02]', 'new forecast', () => '/forecast'],
  ['[UC-03]', 'forecast with analogs', () => `/forecasts/${demoData().forecastId}`],
  ['[UC-04]', 'my forecasts', () => '/forecasts'],
  ['[UC-11]', 'sprint plans', () => '/sprints'],
  ['[UC-11]', 'new sprint plan', () => '/sprints/new'],
  ['[UC-07]', 'can it be trusted', () => '/analytics?tab=trust'],
  ['[UC-07]', 'calibration', () => '/analytics?tab=calibration'],
  ['[UC-06]', 'team estimation', () => '/analytics?tab=estimation'],
  ['[UC-06]', 'data coverage', () => '/analytics?tab=data'],
  ['[UC-05]', 'profile', () => '/profile'],
  ['[UC-01]', 'connections', () => '/admin/connections'],
  ['[UC-01]', 'new project wizard', () => '/admin/projects/new'],
  ['[UC-09]', 'forecast parameters', () => `/admin/projects/${demoData().projectId}/parameters`],
  ['[UC-09]', 'synchronisation', () => `/admin/projects/${demoData().projectId}/sync`],
  ['[UC-08]', 'members', () => `/admin/projects/${demoData().projectId}/members`],
];

/** One sign-in for all pages; again only after a failure has replaced the browser context. */
async function ensureSignedIn(): Promise<void> {
  if ((await session.page.locator('mat-sidenav').count()) === 0) {
    await signIn(session.page, LEAD_EMAIL);
    await chooseProject(session.page, 'Demo Shop');
  }
}

for (const [useCase, name, path] of PAGES) {
  const label = `${useCase} the page "${name}" has no serious violation`.trim();
  test(label, async ({}, info) => {
    await ensureSignedIn();
    await open(session.page, path());
    await expect(session.page.locator('main h1, main h2').first()).toBeVisible();

    await expectAccessible(session.page, info);
  });
}
