import { expect, test } from '@playwright/test';
import { LEAD_EMAIL } from '../helpers/accounts';
import { chooseProject, createForecast, demoData, menu, signIn, useSession } from '../helpers/app';

const session = useSession();
const fact = () => session.page.locator('#fact');
const title = `E2E: ${demoData().title ?? 'tracker issue'}`;
let issueKey = '';

test('[UC-10] the owner of the connection allows creating issues', async () => {
  const { page } = session;
  await signIn(page, LEAD_EMAIL);
  await chooseProject(page, 'Demo Shop');
  await menu(page, 'Підключення');
  // The connection of the demo project: project-setup.spec.ts makes another one.
  const toggle = page
    .getByRole('row')
    .filter({ hasText: 'https://demo.fake.local' })
    .getByRole('switch', { name: /Створення задач через підключення/ });

  await expect(toggle).toHaveAttribute('aria-checked', 'false');
  await toggle.click();
  await page.getByRole('dialog').getByRole('button', { name: 'Дозволити' }).click();

  await expect(toggle).toHaveAttribute('aria-checked', 'true');
});

test('[UC-10] an issue is created from a forecast and linked to it', async () => {
  const { page } = session;
  await createForecast(page, title, demoData().issueType);

  await fact().getByRole('button', { name: 'Створити в Jira' }).click();
  const dialog = page.getByRole('dialog');
  // Nothing private goes to the tracker unless the user ticks it.
  const boxes = dialog.getByRole('checkbox');
  await expect(boxes).toHaveCount(2);
  for (const box of await boxes.all()) {
    await expect(box).not.toBeChecked();
  }
  const answer = page.waitForResponse((response) => response.url().endsWith('/tracker-issue'));
  await dialog.getByRole('button', { name: 'Створити задачу' }).click();
  expect((await answer).status()).toBe(201);

  await expect(dialog).toBeHidden();
  await expect(fact()).toContainText(/Прив'язано до задачі DEMO-\d+/);
  issueKey = /DEMO-\d+/.exec(await fact().innerText())?.[0] ?? '';
  expect(issueKey).not.toBe('');
  await expect(fact().getByRole('button', { name: 'Створити в Jira' })).toHaveCount(0);
});

test('[UC-04] the list of forecasts shows the linked issue', async () => {
  const { page } = session;

  await menu(page, 'Мої прогнози');

  await expect(page.getByRole('row').filter({ hasText: issueKey })).toContainText(title);
});

test('[UC-04] the link of an open issue can be taken away', async () => {
  const { page } = session;
  await page.getByRole('row').filter({ hasText: issueKey }).getByRole('link').first().click();
  await expect(fact()).toContainText(issueKey);

  await fact().getByRole('button', { name: "Відв'язати" }).click();
  await page.getByRole('dialog').getByRole('button', { name: "Відв'язати" }).click();

  await expect(fact().getByRole('button', { name: "Прив'язати задачу" })).toBeVisible();
});

test('[UC-04] linking a completed issue shows the actual time, which is then final', async () => {
  const { page } = session;
  await fact().getByRole('button', { name: "Прив'язати задачу" }).click();
  const dialog = page.getByRole('dialog');

  const key = demoData().loggedKey;

  await dialog.getByRole('searchbox').fill(key);
  await dialog
    .getByRole('list', { name: 'Знайдені задачі' })
    // The key at the start of the row: "DEMO-12" must not pick "DEMO-120".
    .getByRole('button', { name: new RegExp(`^${key}(?![0-9])`) })
    .click();

  await expect(dialog).toBeHidden();
  await expect(fact()).toContainText(/Факт: .+ — .+ діапазону/);
  await expect(fact()).toContainText("прив'язку змінити не можна");
  await expect(fact().getByRole('button', { name: "Відв'язати" })).toHaveCount(0);
  await expect(page.locator('app-range-bar text.actual')).toBeAttached();
});
