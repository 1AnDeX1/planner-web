import { expect, test } from '@playwright/test';
import { LEAD_EMAIL } from '../helpers/accounts';
import { expectNoBrokenValues, menu, signIn, useSession } from '../helpers/app';

/*
 * The whole "new project" wizard on the demo tracker. The demo tracker has two projects only (DEMO
 * and SMALL) and the seed has connected both through its own connection, so the wizard makes a new
 * connection of its own and takes SMALL through it. A second "Demo Shop" would make the project
 * switcher of the other files ambiguous.
 */
const session = useSession();
const SEEDED_ADDRESS = 'demo.fake.local';
// A new address at every run: a second connection to the same address is refused.
const connectionName = `E2E wizard ${Date.now()}`;
const connectionAddress = `https://wizard-${Date.now()}.fake.local`;
/** What the demo tracker holds for SMALL (planner-api, docs/trackers.md). */
const COMPLETED_ISSUES = '15';
let readinessText = '';

/**
 * One step of the wizard. The steps already passed stay in the page (folded), each with its own
 * "next" button, so everything is looked for inside the step it belongs to.
 */
const step = (name: string) => session.page.getByRole('region', { name: new RegExp(`${name}$`) });
const next = (name: string) => step(name).getByRole('button', { name: 'Далі' });
const report = () => session.page.locator('app-data-quality-report');
const completedTile = () =>
  report().locator('.tile').filter({ hasText: 'Усього завершених задач' }).locator('dd');

test('[UC-01] the projects the seed connected cannot be connected again', async () => {
  const { page } = session;
  await signIn(page, LEAD_EMAIL);
  await menu(page, 'Новий проєкт');

  await step('Тип трекера').getByRole('radio', { name: 'Демонстраційний трекер' }).check();
  await next('Тип трекера').click();
  const connection = step('Підключення');
  await connection.getByRole('radio', { name: new RegExp(SEEDED_ADDRESS) }).check();
  await expect(next('Підключення')).toBeDisabled();
  await connection.getByRole('button', { name: 'Перевірити' }).click();
  await next('Підключення').click();

  for (const key of ['DEMO', 'SMALL']) {
    const project = step('Проєкт у трекері').getByRole('radio', {
      name: new RegExp(`^${key} .*Уже підключено`),
    });
    await expect(project).toBeDisabled();
  }
  await expect(next('Проєкт у трекері')).toBeDisabled();
  await step('Проєкт у трекері').getByRole('button', { name: 'Назад' }).click();
});

test('[UC-01] a new connection is checked before the wizard goes on', async () => {
  const connection = step('Підключення');

  await connection.getByRole('button', { name: 'Нове підключення' }).click();
  await connection.getByRole('textbox', { name: 'Назва підключення' }).fill(connectionName);
  await connection.getByRole('textbox', { name: 'Адреса трекера' }).fill(connectionAddress);
  await connection.getByRole('button', { name: 'Зберегти підключення' }).click();

  await expect(connection.getByRole('radio', { name: new RegExp(connectionName) })).toBeChecked();
  await expect(next('Підключення')).toBeDisabled();
  await connection.getByRole('button', { name: 'Перевірити' }).click();
  await expect(next('Підключення')).toBeEnabled();
  await next('Підключення').click();
});

test('[UC-01] the team lead creates a project from a project of the tracker', async () => {
  const { page } = session;

  await step('Проєкт у трекері')
    .getByRole('radio', { name: /^SMALL Small Project$/ })
    .check();
  await next('Проєкт у трекері').click();
  await step('Проєкт у системі').getByRole('button', { name: 'Створити проєкт' }).click();

  await expect(page.getByText('Проєкт створено. Ви — тімлід цього проєкту.')).toBeVisible();
  await expect(page.locator('.project-select mat-select')).toContainText('Small Project');
  await next('Проєкт у системі').click();
});

test('[UC-01] the import brings the history of the project', async () => {
  await step('Імпорт').getByRole('button', { name: 'Запустити імпорт' }).click();

  const run = step('Імпорт').getByRole('row').filter({ hasText: 'Повний імпорт' });
  await expect(run).toContainText('Завершено', { timeout: 90_000 });
  await next('Імпорт').click();
  await expect(completedTile()).toHaveText(COMPLETED_ISSUES);
});

test('[UC-01] the overview of the new project shows what was imported', async () => {
  const { page } = session;

  await menu(page, 'Огляд');

  await expect(page.locator('.project-select mat-select')).toContainText('Small Project');
  await expect(page.locator('app-skeleton')).toHaveCount(0);
  const data = page.locator('mat-card').filter({ hasText: 'Готовність даних' });
  const counts = data.getByText(/Придатних задач: \d+, потрібно щонайменше \d+\./);
  await expect(counts).toBeVisible();
  readinessText = (await counts.innerText()).trim();
  await expect(page.getByText('Дані проєкту ще не імпортовано')).toHaveCount(0);
  const sync = page.locator('mat-card').filter({ hasText: 'Останній успішний імпорт' });
  await expect(sync).not.toContainText('ще не було');
  await expectNoBrokenValues(page.locator('main'));
});

test('[UC-01] the data quality page shows the same readiness', async () => {
  const { page } = session;

  await menu(page, 'Якість даних');

  await expect(page).toHaveURL(/\/data-quality$/);
  await expect(completedTile()).toHaveText(COMPLETED_ISSUES);
  await expect(report().getByRole('status')).toContainText(readinessText);
  await expectNoBrokenValues(page.locator('main'));
});
