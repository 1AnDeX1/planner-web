import { expect, test } from '@playwright/test';
import { DEVELOPER_EMAIL } from '../helpers/accounts';
import { chooseProject, demoData, menu, open, signIn, useSession } from '../helpers/app';

const session = useSession();

test('[UC-08] a developer sees no settings of the project in the menu', async () => {
  const { page } = session;
  await signIn(page, DEVELOPER_EMAIL);
  await chooseProject(page, 'Demo Shop');

  const sidenav = page.locator('mat-sidenav');
  await expect(sidenav.getByRole('link', { name: 'Прогноз', exact: true })).toBeVisible();
  await expect(sidenav.getByText('Налаштування проєкту')).toHaveCount(0);
  for (const name of ['Учасники', 'Параметри прогнозу', 'Журнал змін', 'Синхронізація']) {
    await expect(sidenav.getByRole('link', { name })).toHaveCount(0);
  }
});

test('[UC-09] a developer is not offered the parameters, the schedule or the journal', async () => {
  const { page } = session;
  const sidenav = page.locator('mat-sidenav');
  await menu(page, 'Огляд');
  await expect(page.locator('app-skeleton')).toHaveCount(0);

  for (const name of ['Параметри прогнозу', 'Синхронізація', 'Журнал змін']) {
    await expect(sidenav.getByRole('link', { name })).toHaveCount(0);
  }
  // The overview shows how the imports stand, with no way to start or schedule one.
  await expect(page.getByText('Останній успішний імпорт')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Синхронізувати зараз' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Запуски й розклад' })).toHaveCount(0);
});

/** The settings pages of UC-09 among all the settings of a project. */
const SETTINGS_OF_UC09 = ['sync', 'parameters', 'audit'];

for (const section of ['data-quality', 'sync', 'members', 'parameters', 'audit', 'settings']) {
  const tags = SETTINGS_OF_UC09.includes(section) ? '[UC-08] [UC-09]' : '[UC-08]';
  test(`${tags} the address of the settings "${section}" leads a developer to "no access"`, async () => {
    const { page } = session;
    // Back from the error page of the previous test, still inside the application.
    if (page.url().endsWith('/403')) {
      await open(page, '/overview');
    }

    await open(page, `/admin/projects/${demoData().projectId}/${section}`);

    await expect(page).toHaveURL(/\/403$/);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  });
}

test('[UC-08] the forecast of another user looks like one that does not exist', async () => {
  const { page } = session;
  await open(page, '/overview');

  await open(page, `/forecasts/${demoData().forecastId}`);

  await expect(page).toHaveURL(/\/404$/);
  await expect(page.locator('body')).toContainText('Прогноз не знайдено');
  await expect(page.locator('body')).not.toContainText(demoData().title);
});

test('[UC-08] the list of a developer does not hold forecasts of others', async () => {
  const { page } = session;
  await open(page, '/forecasts');

  await expect(page.locator('app-skeleton')).toHaveCount(0);
  await expect(page.locator(`a[href$="${demoData().forecastId}"]`)).toHaveCount(0);
});

test('[UC-06] the team pages of the analytics are not offered to a developer', async () => {
  const { page } = session;
  await menu(page, 'Аналітика');

  await expect(page.getByRole('tab', { name: 'Чи можна довіряти' })).toBeVisible();
  for (const name of ['Оцінювання в команді', 'Дані', 'Система проти людини']) {
    await expect(page.getByRole('tab', { name })).toHaveCount(0);
  }
});
