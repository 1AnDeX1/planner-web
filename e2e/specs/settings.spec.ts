import { expect, test } from '@playwright/test';
import { LEAD_EMAIL } from '../helpers/accounts';
import { chooseProject, menu, signIn, useSession } from '../helpers/app';

/*
 * The settings of a project that only a team lead has. The parameter changed here is the number of
 * analogs a forecast page shows: it changes no forecast, so the other files are not affected. Both
 * settings are put back at the end. What a developer sees is checked in developer.spec.ts.
 */
const session = useSession();
const PARAMETER = 'Скільки аналогів показувати';
let before = '';
let after = '';

const field = () => session.page.getByRole('spinbutton', { name: PARAMETER });
const schedule = () => session.page.getByRole('radiogroup', { name: 'Як часто імпортувати' });
/** The newest entry of the journal for an action (the journal lists the newest first). */
const entry = (action: string) => session.page.getByRole('row').filter({ hasText: action }).first();

async function saveParameters(): Promise<void> {
  await session.page.getByRole('button', { name: 'Зберегти', exact: true }).click();
  await expect(session.page.getByText('Параметри збережено.')).toBeVisible();
}

async function saveSchedule(mode: string): Promise<void> {
  await schedule().getByRole('radio', { name: mode }).click();
  await session.page.getByRole('button', { name: 'Зберегти розклад' }).click();
  await expect(session.page.getByText('Розклад збережено.')).toBeVisible();
}

test('[UC-09] a team lead changes a forecast parameter and it stays', async () => {
  const { page } = session;
  await signIn(page, LEAD_EMAIL);
  await chooseProject(page, 'Demo Shop');
  await menu(page, 'Параметри прогнозу');
  // The sum of the weights is announced as it changes.
  await expect(page.getByRole('status').filter({ hasText: 'Сума ваг: 1.' })).toBeVisible();
  before = await field().inputValue();
  after = String(Number(before) + 1);

  await field().fill(after);
  await saveParameters();
  await menu(page, 'Огляд');
  await menu(page, 'Параметри прогнозу');

  await expect(field()).toHaveValue(after);
});

test('[UC-09] a team lead changes the schedule of the imports and it stays', async () => {
  const { page } = session;
  await menu(page, 'Синхронізація');
  await expect(schedule().getByRole('radio', { name: 'Вимкнено' })).toBeChecked();

  await saveSchedule('Щодня');
  await menu(page, 'Огляд');
  await menu(page, 'Синхронізація');

  await expect(schedule().getByRole('radio', { name: 'Щодня' })).toBeChecked();
  await expect(page.locator('app-sync-schedule')).not.toContainText('не заплановано');
});

test('[UC-09] both changes are written in the journal of the project', async () => {
  const { page } = session;

  await menu(page, 'Журнал змін');

  const parameters = entry('Змінено параметри прогнозу');
  await expect(parameters).toContainText(`${PARAMETER}: ${before} → ${after}`);
  await expect(parameters).toContainText('Demo Team Lead');
  const imports = entry('Змінено розклад синхронізації');
  await expect(imports).toContainText('вимкнено');
  await expect(imports).toContainText('щодня');
  await expect(imports).toContainText('Demo Team Lead');
});

test('[UC-09] the default values come back, and that is written too', async () => {
  const { page } = session;
  await menu(page, 'Параметри прогнозу');
  await page.getByRole('button', { name: `Скинути до типового: ${PARAMETER}` }).click();
  await expect(field()).toHaveValue(before);
  await saveParameters();
  await menu(page, 'Синхронізація');
  await saveSchedule('Вимкнено');

  await menu(page, 'Журнал змін');

  await expect(entry('Змінено параметри прогнозу')).toContainText(
    `${PARAMETER}: ${after} → ${before}`,
  );
  await expect(entry('Змінено розклад синхронізації')).toContainText(/щодня[\s\S]*вимкнено/);
});
