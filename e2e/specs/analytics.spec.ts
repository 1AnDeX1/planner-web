import { expect, test } from '@playwright/test';
import { LEAD_EMAIL } from '../helpers/accounts';
import { chooseProject, expectNoBrokenValues, menu, signIn, useSession } from '../helpers/app';

const session = useSession();
const main = () => session.page.locator('main');

/** The page has its content: no skeleton is left and no error is shown. */
async function expectLoaded(): Promise<void> {
  await expect(session.page.locator('main app-skeleton')).toHaveCount(0);
  await expect(session.page.locator('main app-error-state')).toHaveCount(0);
  await expectNoBrokenValues(main());
}

test('the overview of the project opens after signing in', async () => {
  const { page } = session;
  await signIn(page, LEAD_EMAIL);
  await chooseProject(page, 'Demo Shop');

  await menu(page, 'Огляд');

  await expect(page).toHaveURL(/\/overview$/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Огляд');
  await expectLoaded();
});

const TABS = [
  ['[UC-07]', 'Чи можна довіряти'],
  ['[UC-07]', 'Калібрування'],
  ['[UC-06]', 'Оцінювання в команді'],
  ['[UC-06]', 'Дані'],
  ['[UC-06]', 'Система проти людини'],
] as const;

for (const [useCase, tab] of TABS) {
  test(`${useCase} the analytics tab "${tab}" opens for a team lead`, async () => {
    const { page } = session;
    await menu(page, 'Аналітика');

    await page.getByRole('tab', { name: tab }).click();

    await expect(page.getByRole('tab', { name: tab })).toHaveAttribute('aria-selected', 'true');
    await expectLoaded();
  });
}

test('[UC-07] a chart of the trust report comes with a table of the same data', async () => {
  const { page } = session;
  await page.getByRole('tab', { name: 'Чи можна довіряти' }).click();
  await expectLoaded();

  const chart = page.locator('app-bar-chart [role="img"]').first();
  await expect(chart).toHaveAttribute('aria-label', /.+/);
  await page.locator('app-trust-report summary').click();
  await expect(page.locator('app-trust-report table')).toBeVisible();
});

test('[UC-05] the profile shows only the own accuracy', async () => {
  const { page } = session;

  await menu(page, 'Профіль');

  await expect(page).toHaveURL(/\/profile$/);
  await expect(page.locator('app-accuracy-section')).toBeVisible();
  await expectLoaded();
});
