import { expect, test } from '@playwright/test';
import { LEAD_EMAIL } from '../helpers/accounts';
import { chooseProject, expectNoBrokenValues, menu, signIn, useSession } from '../helpers/app';

const session = useSession();
const planName = 'E2E sprint plan';
const result = () => session.page.locator('app-sprint-result');
const capacity = () => session.page.getByRole('textbox', { name: /Ємність, год/ });
const preview = () =>
  session.page.waitForResponse((response) => response.url().endsWith('/sprint-plans/preview'));

test('[UC-12] tasks come from the backlog of the tracker and get forecasts', async () => {
  const { page } = session;
  await signIn(page, LEAD_EMAIL);
  await chooseProject(page, 'Demo Shop');
  await menu(page, 'Планування спринту');
  await page.getByRole('link', { name: 'Новий план' }).first().click();
  await page.getByRole('textbox', { name: 'Назва плану' }).fill(planName);
  await capacity().fill('200');

  await page.getByRole('button', { name: 'Додати', exact: true }).click();
  await page.getByRole('menuitem', { name: 'З беклогу Jira' }).click();
  const dialog = page.getByRole('dialog');
  const boxes = dialog.getByRole('list').getByRole('checkbox');
  await expect(boxes.first()).toBeVisible();
  for (let index = 0; index < 3; index++) {
    await boxes.nth(index).check();
  }
  await expect(dialog).toContainText('Вибрано 3 із');
  await dialog.getByRole('button', { name: 'Створити прогнози (3)' }).click();

  await expect(dialog).toContainText(/Додано в план: \d+ із 3\./);
  await dialog.getByRole('button', { name: 'Готово' }).click();
  await expect(dialog).toBeHidden();
});

test('[UC-11] the plan gives the chance of fitting and a recommendation', async () => {
  const { page } = session;

  await expect(result()).toContainText(/З імовірністю .+ задачі вкладуться в ємність\./);
  await expect(result()).toContainText('Для впевненості ≥');
  await expect(page.locator('app-sprint-task-table tbody tr').first()).toBeVisible();
  await expectNoBrokenValues(page.locator('main'));
});

test('[UC-11] a smaller capacity asks the server again and changes the answer', async () => {
  const answer = result().locator('.answer');
  const before = await answer.innerText();

  const asked = preview();
  await capacity().fill('1');
  expect((await asked).status()).toBe(200);

  await expect(answer).not.toHaveText(before, { useInnerText: true });
  await expect(result()).toContainText('не вистачає навіть на першу задачу');
});

test('[UC-11] the saved plan is in the list and keeps its capacity', async () => {
  const { page } = session;
  const asked = preview();
  await capacity().fill('120');
  await asked;

  await page.getByRole('button', { name: 'Зберегти план' }).click();

  await expect(page).toHaveURL(/\/sprints\/[0-9a-f-]{36}$/);
  await expect(page.getByText('Усі зміни збережено.')).toBeVisible();
  await menu(page, 'Планування спринту');
  const row = page.getByRole('row').filter({ hasText: planName });
  await expect(row).toContainText('120 год');
  await row.getByRole('link', { name: planName, exact: true }).click();
  await expect(capacity()).toHaveValue('120');
  await expect(result()).toContainText('З імовірністю');
});
