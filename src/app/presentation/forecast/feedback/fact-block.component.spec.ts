import { Component, input } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { ForecastLinkStore } from '../../../application/feedback/forecast-link.store';
import { IssueCreationStore } from '../../../application/feedback/issue-creation.store';
import { TrackerIssuePort } from '../../../application/feedback/tracker-issue.port';
import { ForecastInputOptionsPort } from '../../../application/forecasts/forecast-input-options.port';
import { ForecastStore } from '../../../application/forecasts/forecast.store';
import { ForecastsPort } from '../../../application/forecasts/forecasts.port';
import { UnitStoragePort } from '../../../application/forecasts/unit-storage.port';
import { ProjectWorkdayPort } from '../../../application/projects/project-workday.port';
import { AuthPort } from '../../../application/auth/auth.port';
import { AppError } from '../../../domain/common/app-error';
import { CreatedTrackerIssue, IssueCreationAccess } from '../../../domain/feedback/tracker-issue';
import { Forecast } from '../../../domain/forecasts/forecast';
import { deferred } from '../../../../testing/deferred';
import { getByRole, queryByRole, textOf } from '../../../../testing/dom';
import { FakeAuthPort } from '../../../../testing/fake-auth.port';
import { FakeForecastsPort } from '../../../../testing/fake-forecasts.port';
import {
  PROJECT_ID,
  abstainedForecast,
  completedLink,
  forecastInput,
  forecastLink,
  okForecast,
} from '../../../../testing/fixtures/forecast';
import { render, Rendered } from '../../../../testing/render';
import { MemoryUnitStorage, portOf } from '../../../../testing/store-kit';
import { FactBlockComponent } from './fact-block.component';

/** The block as the forecast page uses it: it always shows the forecast the store holds. */
@Component({
  imports: [FactBlockComponent],
  providers: [ForecastLinkStore],
  template: `
    @if (shown(); as forecast) {
      <app-fact-block [forecast]="forecast" />
    }
  `,
})
class Host {
  readonly initial = input.required<Forecast>();
  private readonly store = TestBed.inject(ForecastStore);

  protected shown(): Forecast {
    return this.store.current() ?? this.initial();
  }
}

describe('the "Actual result" block and the "Create in Jira" dialog', () => {
  const getAccess = vi.fn<TrackerIssuePort['getAccess']>();
  const create = vi.fn<TrackerIssuePort['create']>();
  let forecasts: FakeForecastsPort;

  beforeEach(() => {
    getAccess.mockReset().mockResolvedValue('allowed');
    create.mockReset();
  });

  const mount = async (
    forecast: Forecast,
    access: IssueCreationAccess = 'allowed',
  ): Promise<Rendered<Host>> => {
    getAccess.mockResolvedValue(access);
    forecasts = new FakeForecastsPort([forecast]);
    const view = await render(Host, {
      inputs: { initial: forecast },
      providers: [
        IssueCreationStore,
        { provide: AuthPort, useValue: new FakeAuthPort() },
        { provide: ForecastsPort, useValue: forecasts },
        { provide: UnitStoragePort, useValue: new MemoryUnitStorage() },
        portOf(ProjectWorkdayPort, { getWorkdayMinutes: async () => 480 }),
        portOf(TrackerIssuePort, { getAccess, create }),
        portOf(ForecastInputOptionsPort, {
          get: async () => ({
            types: [
              { name: 'Story', eligibleCount: 10, forecastable: true },
              { name: 'Bug', eligibleCount: 10, forecastable: true },
            ],
            components: [],
            labels: [],
          }),
        }),
      ],
    });
    await TestBed.inject(ForecastStore).load(PROJECT_ID, forecast.id);
    await view.stable();
    return view;
  };

  const button = (name: string | RegExp, root: ParentNode = document.body) =>
    queryByRole(root, 'button', name) as HTMLButtonElement | null;

  describe('[UC-04] the four states of the fact', () => {
    it('only explains a refusal: there is nothing to link', async () => {
      const view = await mount(abstainedForecast());

      expect(view.text()).toContain('порівнювати факт нема з чим');
      expect(view.element.querySelectorAll('button')).toHaveLength(0);
      expect(getAccess).not.toHaveBeenCalled();
    });

    it('offers to link or create an issue while nothing is linked', async () => {
      const view = await mount(okForecast());

      expect(button("Прив'язати задачу", view.element)).not.toBeNull();
      expect(button('Створити в Jira', view.element)).not.toBeNull();
    });

    it('waits for an open issue and lets the user unlink it', async () => {
      const view = await mount(
        okForecast({ link: forecastLink({ issueKey: 'DEMO-7' }), actualStatus: 'pending' }),
      );

      expect(view.text()).toContain("Прив'язано до задачі DEMO-7");
      expect(button("Відв'язати", view.element)).not.toBeNull();
      expect(button('Створити в Jira', view.element)).toBeNull();
    });

    it('shows the fact of a completed issue and no way to change the link', async () => {
      const view = await mount(
        okForecast({ link: completedLink(1200, false), actualStatus: 'available' }),
      );

      expect(view.text()).toContain('Факт: 20 год — вище за верхню межу діапазону');
      expect(view.text()).toContain('Вище діапазону');
      expect(view.text()).toContain("прив'язку змінити не можна");
      expect(view.element.querySelectorAll('button')).toHaveLength(0);
    });

    it.each([
      ['noWorklog' as const, 'немає журналу робіт'],
      ['notUsable' as const, 'не можна використати для факту'],
    ])('says why a completed issue gives no fact (%s)', async (reason, text) => {
      const view = await mount(
        okForecast({
          link: forecastLink({ actualStatus: 'unavailable', unavailableReason: reason }),
        }),
      );

      expect(view.text()).toContain(text);
      expect(view.text()).not.toContain('Факт:');
      expect(button("Відв'язати", view.element)).not.toBeNull();
    });

    it('opens the issue of the tracker in a new tab without giving it the page', async () => {
      const view = await mount(okForecast({ link: forecastLink() }));

      const link = getByRole(view.element, 'link', 'DEMO-701');
      expect(link.getAttribute('rel')).toBe('noopener noreferrer');
      expect(link.getAttribute('target')).toBe('_blank');
    });

    it('unlinks only after a confirmation', async () => {
      const view = await mount(okForecast({ link: forecastLink({ issueKey: 'DEMO-7' }) }));
      const unlink = vi.spyOn(forecasts, 'unlink');

      button("Відв'язати", view.element)?.click();
      await view.stable();
      button('Скасувати', getByRole(document.body, 'dialog'))?.click();
      await view.stable();

      expect(unlink).not.toHaveBeenCalled();
    });
  });

  describe('[UC-10] who may create an issue', () => {
    it.each<[IssueCreationAccess, string]>([
      ['ownerCanEnable', 'Його можна дозволити'],
      ['ownerUnsupported', 'не вміє створювати задачі'],
      ['ownerOnly', 'Власник підключення може дозволити'],
    ])('shows a hint instead of the button for "%s"', async (access, hint) => {
      const view = await mount(okForecast(), access);

      expect(button('Створити в Jira', view.element)).toBeNull();
      expect(view.text()).toContain(hint);
    });
  });

  describe('[UC-10] the dialog', () => {
    const openDialog = async (forecast: Forecast = okForecast()) => {
      const view = await mount(forecast);
      button('Створити в Jira', view.element)?.click();
      await view.stable();
      const dialog = getByRole(document.body, 'dialog');
      const submit = () => button('Створити задачу', dialog) as HTMLButtonElement;
      const boxes = () => [...dialog.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')];
      return { view, dialog, submit, boxes };
    };

    const answer = (overrides: Partial<CreatedTrackerIssue> = {}): CreatedTrackerIssue => ({
      key: 'DEMO-900',
      url: 'https://demo.fake.local/browse/DEMO-900',
      forecast: okForecast({ link: forecastLink({ issueKey: 'DEMO-900', issueUrl: null }) }),
      skippedComponents: [],
      sanitizedLabels: [],
      estimateSkipped: false,
      ...overrides,
    });

    it('leaves every private field unticked by default', async () => {
      const { boxes } = await openDialog();

      expect(boxes()).toHaveLength(2);
      expect(boxes().map((box) => box.checked)).toEqual([false, false]);
    });

    it('offers no estimate box for a forecast without an estimate', async () => {
      const without = okForecast({ input: forecastInput({ userEstimateMinutes: null }) });

      const { boxes } = await openDialog(without);

      expect(boxes()).toHaveLength(1);
    });

    it('creates with all defaults as an empty request', async () => {
      create.mockResolvedValue(answer());
      const { view, submit } = await openDialog();

      submit().click();
      await view.stable();

      expect(create).toHaveBeenCalledExactlyOnceWith(PROJECT_ID, 'forecast-1', {});
      expect(queryByRole(document.body, 'dialog')).toBeNull();
      expect(view.text()).toContain('DEMO-900');
    });

    it('sends a private field only when the user ticked it', async () => {
      create.mockResolvedValue(answer());
      const { view, submit, boxes } = await openDialog();

      boxes()[1].click();
      await view.stable();
      submit().click();
      await view.stable();

      expect(create.mock.calls[0][2]).toEqual({ includeForecastRange: true });
    });

    it('blocks the buttons while the request runs', async () => {
      const pending = deferred<CreatedTrackerIssue>();
      create.mockReturnValue(pending.promise);
      const { view, dialog, submit, boxes } = await openDialog();

      submit().click();
      await view.stable();

      expect(submit().disabled).toBe(true);
      expect(button('Скасувати', dialog)?.disabled).toBe(true);
      expect(boxes().every((box) => box.disabled)).toBe(true);
      expect(textOf(dialog)).toContain('Створюємо задачу');
      submit().click();
      expect(create).toHaveBeenCalledOnce();
      pending.resolve(answer());
    });

    it('does not allow an empty title', async () => {
      const { view, dialog, submit } = await openDialog();
      const title = dialog.querySelector('input[matinput]') as HTMLInputElement;

      title.value = '   ';
      title.dispatchEvent(new Event('input'));
      await view.stable();

      expect(submit().disabled).toBe(true);
    });

    it('reports the components and labels that did not reach the tracker', async () => {
      create.mockResolvedValue(
        answer({
          skippedComponents: ['Payments', 'Search'],
          sanitizedLabels: ['two_words'],
          estimateSkipped: true,
        }),
      );
      const { view, submit } = await openDialog();

      submit().click();
      await view.stable();

      expect(view.text()).toContain('не додано: Payments, Search');
      expect(view.text()).toContain('two_words');
      expect(view.text()).toContain('Вашу оцінку в задачу не записано');
    });

    it('offers no second try after an unclear outcome, and keeps warning about it', async () => {
      create.mockRejectedValue(new AppError({ status: 502, code: 'tracker.unavailable' }));
      const { view, dialog, submit } = await openDialog();

      submit().click();
      await view.stable();

      expect(textOf(dialog)).toContain('результат невідомий');
      expect(submit().disabled).toBe(true);
      button('Закрити', dialog)?.click();
      await view.stable();
      expect(view.text()).toContain('Результат попередньої спроби');
    });

    it('after an unclear outcome asks the user to confirm that they checked', async () => {
      create.mockRejectedValue(new AppError({ status: 502, code: 'tracker.unavailable' }));
      const { view, dialog, submit } = await openDialog();
      submit().click();
      await view.stable();
      button('Закрити', dialog)?.click();
      await view.stable();

      button('Створити в Jira', view.element)?.click();
      await view.stable();
      const again = getByRole(document.body, 'dialog');
      const retry = () => button('Створити задачу', again) as HTMLButtonElement;
      expect(retry().disabled).toBe(true);
      const checked = [...again.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')].at(
        -1,
      );
      checked?.click();
      await view.stable();

      expect(retry().disabled).toBe(false);
    });

    it('lets the user ask again when nothing was sent', async () => {
      create.mockRejectedValue(new AppError({ status: 502, code: 'tracker.request_not_sent' }));
      const { view, dialog, submit } = await openDialog();

      submit().click();
      await view.stable();

      expect(textOf(dialog)).toContain('нічого не створено');
      expect(submit().disabled).toBe(false);
    });

    it('offers to link an issue that was created but not linked', async () => {
      create.mockRejectedValue(
        new AppError({
          status: 500,
          code: 'forecast.issue_created_not_linked',
          issueKey: 'DEMO-901',
        }),
      );
      const { view, dialog, submit } = await openDialog();

      submit().click();
      await view.stable();

      expect(button('Створити задачу', dialog)).toBeNull();
      button("Прив'язати задачу DEMO-901", dialog)?.click();
      await view.stable();
      expect(forecasts.current('forecast-1').link?.issueKey).toBe('DEMO-901');
    });

    it('closes the dialog service entirely after success', async () => {
      create.mockResolvedValue(answer());
      const { view, submit } = await openDialog();
      /** Spy on the dialogs that are still open. */
      const dialogs = TestBed.inject(MatDialog);

      submit().click();
      await view.stable();

      expect(dialogs.openDialogs).toHaveLength(0);
    });
  });
});
