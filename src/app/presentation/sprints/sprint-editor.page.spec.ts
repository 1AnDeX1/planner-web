import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import { AuthPort } from '../../application/auth/auth.port';
import { SessionStore } from '../../application/auth/session.store';
import { ForecastStore } from '../../application/forecasts/forecast.store';
import { ForecastsPort } from '../../application/forecasts/forecasts.port';
import { UnitStoragePort } from '../../application/forecasts/unit-storage.port';
import { ActiveProjectStoragePort } from '../../application/projects/active-project-storage.port';
import { ProjectWorkdayPort } from '../../application/projects/project-workday.port';
import { BacklogPort } from '../../application/sprints/backlog.port';
import { SprintEditorStore } from '../../application/sprints/sprint-editor.store';
import { SprintPlansPort } from '../../application/sprints/sprint-plans.port';
import { SprintTasksStore } from '../../application/sprints/sprint-tasks.store';
import { AppError } from '../../domain/common/app-error';
import { SprintPlan } from '../../domain/sprints/sprint-plan';
import { allByRole, getByRole, queryByRole, textOf, typeInto } from '../../../testing/dom';
import { FakeAuthPort } from '../../../testing/fake-auth.port';
import { FakeForecastsPort } from '../../../testing/fake-forecasts.port';
import { FakeSprintPlansPort } from '../../../testing/fake-sprint-plans.port';
import { TEST_PASSWORD } from '../../../testing/fixtures/auth';
import { PROJECT_ID, forecastInput, okForecast } from '../../../testing/fixtures/forecast';
import { sprintPlan, sprintResult } from '../../../testing/fixtures/sprint';
import { render, Rendered } from '../../../testing/render';
import { MemoryActiveProjectStorage, MemoryUnitStorage, portOf } from '../../../testing/store-kit';
import { SprintChartComponent } from './sprint-chart.component';
import { SprintEditorPage } from './sprint-editor.page';
import { SprintResultComponent } from './sprint-result.component';

/** Stub of the chart: jsdom has no canvas. */
@Component({
  selector: 'app-sprint-chart',
  template: `<div role="img" [attr.aria-label]="ariaLabel()"></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class SprintChartStub {
  readonly options = input.required<unknown>();
  readonly ariaLabel = input.required<string>();
  readonly height = input(300);
}

describe('[UC-11] the editor of a sprint plan', () => {
  let plans: FakeSprintPlansPort;

  const forecasts = () =>
    new FakeForecastsPort(
      ['First', 'Second', 'Third'].map((title, index) =>
        okForecast({ id: `forecast-${index + 1}`, input: forecastInput({ title }) }),
      ),
    );

  const mount = async (
    plan: SprintPlan = sprintPlan({
      forecastIds: ['forecast-1', 'forecast-2', 'forecast-3'],
      result: sprintResult(['forecast-1', 'forecast-2', 'forecast-3'], { recommendedCount: 2 }),
    }),
    id: string | null = plan.id,
  ): Promise<Rendered<SprintEditorPage>> => {
    plans = new FakeSprintPlansPort([plan]);
    TestBed.overrideComponent(SprintResultComponent, {
      remove: { imports: [SprintChartComponent] },
      add: { imports: [SprintChartStub] },
    });
    const paramMap = convertToParamMap(id === null ? {} : { id });
    const view = await render(SprintEditorPage, {
      providers: [
        SprintEditorStore,
        SprintTasksStore,
        ForecastStore,
        { provide: AuthPort, useValue: new FakeAuthPort() },
        { provide: ActiveProjectStoragePort, useValue: new MemoryActiveProjectStorage(PROJECT_ID) },
        { provide: UnitStoragePort, useValue: new MemoryUnitStorage() },
        { provide: SprintPlansPort, useValue: plans },
        { provide: ForecastsPort, useValue: forecasts() },
        portOf(ProjectWorkdayPort, { getWorkdayMinutes: async () => 480 }),
        portOf(BacklogPort, {
          getAccess: async () => ({ supportsBacklog: true, supportsSprints: true }),
        }),
        {
          provide: ActivatedRoute,
          useValue: { paramMap: of(paramMap), snapshot: { paramMap } },
        },
      ],
    });
    await TestBed.inject(SessionStore).login({ email: 'x', password: TEST_PASSWORD });
    await view.stable();
    return view;
  };

  const taskNames = (element: HTMLElement) =>
    [...element.querySelectorAll('app-sprint-task-table tbody tr td.task a')].map(textOf);
  /** The debounce of the preview is 400 ms of real time here. */
  const afterPreview = async (view: Rendered<SprintEditorPage>) => {
    await vi.waitFor(() => expect(plans.previews.length).toBeGreaterThan(0), { timeout: 2000 });
    await view.stable();
  };
  const button = (element: ParentNode, name: string | RegExp) =>
    getByRole<HTMLButtonElement>(element, 'button', name);

  it('lists the tasks in the order of priority with their numbers', async () => {
    const view = await mount();

    expect(taskNames(view.element)).toEqual(['First', 'Second', 'Third']);
    const firstRow = textOf(view.element.querySelector('tbody tr') as Element);
    expect(firstRow).toContain('4 год – 16 год');
  });

  it('marks up to where the recommendation goes and says it in words', async () => {
    const view = await mount();

    const rows = [...view.element.querySelectorAll('app-sprint-task-table tbody tr')];
    expect(textOf(rows[1])).toContain('Межа рекомендації');
    expect(textOf(rows[0])).not.toContain('Межа рекомендації');
    expect(view.text()).toContain('беріть перші 2 із 3 задач');
    expect(view.text()).toContain('85 %');
  });

  it('says that even the first task does not fit', async () => {
    const view = await mount(
      sprintPlan({
        result: sprintResult(['forecast-1', 'forecast-2'], { recommendedCount: 0, pFit: 0.1 }),
      }),
    );

    expect(view.text()).toContain('не вистачає навіть на першу задачу');
    expect(view.text()).toContain('навіть перша задача не вкладається');
  });

  it('moves a task with the buttons, announces it and asks the server again', async () => {
    const view = await mount();

    button(view.element, 'Перемістити «Second» вгору').click();
    await view.stable();

    expect(taskNames(view.element)).toEqual(['Second', 'First', 'Third']);
    const table = view.element.querySelector('app-sprint-task-table') as HTMLElement;
    expect(table.querySelector('[aria-live="polite"]')?.textContent).toContain(
      '«Second»: позиція 1 з 3.',
    );
    await afterPreview(view);
    expect(plans.previews[0].forecastIds).toEqual(['forecast-2', 'forecast-1', 'forecast-3']);
  });

  it('cannot move the first task up or the last one down', async () => {
    const view = await mount();

    expect(button(view.element, 'Перемістити «First» вгору').disabled).toBe(true);
    expect(button(view.element, 'Перемістити «Third» вниз').disabled).toBe(true);
  });

  it('saves only changes, and shows that everything is saved', async () => {
    const view = await mount();
    const save = () => button(view.element, 'Зберегти план');
    expect(save().disabled).toBe(true);
    expect(view.text()).toContain('Усі зміни збережено');

    button(view.element, 'Прибрати «Third» з плану').click();
    await view.stable();
    expect(view.text()).toContain('Є незбережені зміни');
    expect(view.component.hasUnsavedChanges()).toBe(true);
    save().click();
    await view.stable();

    expect((await plans.get(PROJECT_ID, 'plan-1')).forecastIds).toEqual([
      'forecast-1',
      'forecast-2',
    ]);
    expect(view.text()).toContain('Усі зміни збережено');
    expect(view.component.hasUnsavedChanges()).toBe(false);
  });

  it('asks for what a new plan lacks and opens the saved plan', async () => {
    const view = await mount(sprintPlan(), null);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    button(view.element, 'Зберегти план').click();
    await view.stable();
    expect(view.text()).toContain('Додайте хоча б одну задачу.');
    expect(navigate).not.toHaveBeenCalled();

    typeInto(getByRole(view.element, 'textbox', /Назва/), 'Sprint 2');
    typeInto(allByRole(view.element, 'textbox', /Ємність/)[0], '80');
    TestBed.inject(SprintEditorStore).addTasks(['forecast-1']);
    await view.stable();
    button(view.element, 'Зберегти план').click();
    await view.stable();

    expect(navigate).toHaveBeenCalledExactlyOnceWith(['/sprints', 'plan-new-1'], {
      replaceUrl: true,
    });
  });

  it('shows no numbers without a capacity', async () => {
    const view = await mount(sprintPlan(), null);

    expect(view.text()).toContain('Вкажіть ємність і додайте хоча б одну задачу');
    expect(view.element.querySelector('app-sprint-result')).toBeNull();
  });

  it('warns that a plan is stale and recalculates it', async () => {
    const view = await mount(sprintPlan({ isStale: true }));
    expect(view.text()).toContain('збережений результат застарів');
    const recompute = vi.spyOn(plans, 'recompute');

    button(view.element, 'Перерахувати').click();
    await view.stable();

    expect(recompute).toHaveBeenCalledExactlyOnceWith(PROJECT_ID, 'plan-1');
    expect(view.text()).not.toContain('застарів');
  });

  it('lists the tasks that take no part, with the reason', async () => {
    const view = await mount(
      sprintPlan({
        result: sprintResult(['forecast-1'], {
          excluded: [
            {
              forecastId: 'forecast-2',
              position: 2,
              reason: 'refused',
              abstainReason: 'tooFewIssues',
            },
          ],
        }),
      }),
    );

    expect(taskNames(view.element)).toEqual(['First']);
    const excluded = view.element.querySelector('app-sprint-excluded') as HTMLElement;
    expect(textOf(excluded)).toContain('Second');
    expect(queryByRole(excluded, 'link', 'Second')).not.toBeNull();
  });

  it('shows a taken name beside the field', async () => {
    const view = await mount();
    vi.spyOn(plans, 'update').mockRejectedValue(
      new AppError({ status: 409, code: 'sprint_plan.name_taken' }),
    );

    typeInto(getByRole(view.element, 'textbox', /Назва/), 'Taken');
    await view.stable();
    button(view.element, 'Зберегти план').click();
    await view.stable();

    expect(getByRole(view.element, 'textbox', /Назва/).getAttribute('aria-invalid')).toBe('true');
  });

  it('sends a missing plan to the "not found" page without saying whose it was', async () => {
    const navigate = vi.spyOn(Router.prototype, 'navigateByUrl').mockResolvedValue(true);

    await mount(sprintPlan(), 'someone-elses');

    expect(navigate).toHaveBeenCalledWith('/404', expect.objectContaining({ replaceUrl: true }));
  });
});
