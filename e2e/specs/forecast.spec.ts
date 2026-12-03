import { expect, test } from '@playwright/test';
import { LEAD_EMAIL } from '../helpers/accounts';
import {
  chooseProject,
  createForecast,
  demoData,
  expectNoBrokenValues,
  signIn,
  useSession,
} from '../helpers/app';

const session = useSession();
const main = () => session.page.locator('main');
const cards = () => session.page.locator('app-analogs-section ul.list[aria-labelledby] > li');
const excludedPanel = () => session.page.locator('mat-expansion-panel.excluded-panel');
const rangeTable = () => session.page.locator('app-range-bar table').first();

test('[UC-02] a new task gets a range with its confidence and risk', async () => {
  const { page } = session;
  await signIn(page, LEAD_EMAIL);
  await chooseProject(page, 'Demo Shop');

  await createForecast(page, demoData().title, demoData().issueType);

  await expect(page.locator('app-range-bar svg[role="img"]')).toHaveAttribute('aria-label', /год/);
  for (const bound of ['P15', 'P50', 'P85']) {
    await expect(rangeTable()).toContainText(bound);
  }
  await expect(page.locator('app-confidence-badge')).toBeVisible();
  await expect(page.locator('app-risk-indicator')).toBeVisible();
  await expect(cards().first()).toBeVisible();
  await expectNoBrokenValues(main());
});

test('[UC-02] a printed forecast leaves out the tiles that repeat the bar', async () => {
  const { page } = session;
  const tiles = page.locator('app-range-bar .metrics');
  await expect(tiles).toBeVisible();

  await page.emulateMedia({ media: 'print' });
  await expect(tiles).toBeHidden();
  await expect(page.locator('app-range-bar svg[role="img"]')).toBeVisible();
  await page.emulateMedia({ media: 'screen' });
});

test('[UC-02] durations can be read in working days', async () => {
  const { page } = session;
  const units = page.getByRole('radiogroup', { name: 'Одиниці часу' });

  await units.getByRole('radio', { name: 'Робочі дні' }).click();
  await expect(rangeTable()).toContainText(/дн|ден/);
  await units.getByRole('radio', { name: 'Години' }).click();

  await expect(rangeTable()).toContainText('год');
});

test('[UC-03] excluding an analog recalculates the forecast, and restoring brings it back', async () => {
  const { page } = session;
  const before = await cards().count();
  const first = cards().first();
  const key = await first.locator('[data-key]').getAttribute('data-key');
  expect(key).toBeTruthy();

  await first.getByRole('button', { name: 'Не підходить' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('button', { name: 'Виключити' })).toBeDisabled();
  await dialog.getByRole('radio', { name: 'Аномалія' }).check();
  const recalculated = page.waitForResponse(
    (response) => response.url().endsWith('/recalculate') && response.status() === 200,
  );
  await dialog.getByRole('button', { name: 'Виключити' }).click();
  await recalculated;

  await expect(excludedPanel()).toContainText('Виключені (1)');
  await expect(cards().locator(`[data-key="${key}"]`)).toHaveCount(0);
  await expectNoBrokenValues(main());

  await excludedPanel().getByText('Виключені (1)').click();
  const restored = page.waitForResponse(
    (response) => response.url().endsWith('/recalculate') && response.status() === 200,
  );
  await excludedPanel().getByRole('button', { name: 'Повернути' }).click();
  await restored;

  await expect(excludedPanel()).toHaveCount(0);
  await expect(cards()).toHaveCount(before);
  await expect(cards().locator(`[data-key="${key}"]`)).toHaveCount(1);
});

test('[UC-02] the new forecast is in "My forecasts"', async () => {
  const { page } = session;

  await page.locator('mat-sidenav').getByRole('link', { name: 'Мої прогнози' }).click();

  await expect(page.getByRole('table')).toContainText(demoData().title);
});
