import { BreakpointObserver } from '@angular/cdk/layout';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { AuthPort } from '../../application/auth/auth.port';
import { SessionStore } from '../../application/auth/session.store';
import { ActiveProjectStoragePort } from '../../application/projects/active-project-storage.port';
import { ThemeStoragePort } from '../../application/theme/theme-storage.port';
import { Me } from '../../domain/auth/credentials';
import { accessibleName, allByRole, textOf } from '../../../testing/dom';
import { FakeAuthPort } from '../../../testing/fake-auth.port';
import { ME_DEVELOPER, ME_LEAD, TEST_PASSWORD } from '../../../testing/fixtures/auth';
import { render } from '../../../testing/render';
import { MemoryActiveProjectStorage, portOf } from '../../../testing/store-kit';
import { ShellComponent } from './shell.component';

const MAIN = ['Огляд', 'Прогноз', 'Мої прогнози', 'Планування спринту', 'Аналітика', 'Профіль'];
const SETTINGS = [
  'Якість даних',
  'Синхронізація',
  'Учасники',
  'Параметри прогнозу',
  'Журнал змін',
  'Налаштування',
];
const PROJECTS = ['Підключення', 'Новий проєкт'];

async function open(me: Me) {
  const auth = new FakeAuthPort();
  auth.me = me;
  const view = await render(ShellComponent, {
    providers: [
      { provide: AuthPort, useValue: auth },
      { provide: ActiveProjectStoragePort, useValue: new MemoryActiveProjectStorage() },
      portOf(ThemeStoragePort, { read: () => null, write: () => undefined }),
      portOf(BreakpointObserver, {
        isMatched: () => true,
        observe: () => of({ matches: true, breakpoints: {} }),
      }),
    ],
  });
  await TestBed.inject(SessionStore).login({ email: 'x', password: TEST_PASSWORD });
  await view.stable();
  return view;
}

const menuLinks = (element: HTMLElement) =>
  allByRole(element.querySelector('mat-sidenav') as HTMLElement, 'link').map((link) =>
    textOf(link),
  );

describe('[UC-08] shell', () => {
  it('names every item of the menu of a team lead, in order', async () => {
    const view = await open(ME_LEAD);

    expect(menuLinks(view.element)).toEqual([...MAIN, ...SETTINGS, ...PROJECTS]);
  });

  it('offers a developer no project settings', async () => {
    const view = await open(ME_DEVELOPER);

    expect(menuLinks(view.element)).toEqual([...MAIN, ...PROJECTS]);
  });

  it('keeps the decoration and the initials away from assistive technology', async () => {
    const view = await open(ME_LEAD);

    expect(view.element.querySelector('app-backdrop')?.getAttribute('aria-hidden')).toBe('true');
    expect(view.element.querySelector('.avatar')?.textContent?.trim()).toBe('LU');
    const user = view.element.querySelector('.user-button') as HTMLElement;
    expect(accessibleName(user)).toBe('Lead User');
  });
});
