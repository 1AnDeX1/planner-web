import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TeamReviewPort } from '../../application/analytics/team-review.port';
import { TeamReviewStore } from '../../application/analytics/team-review.store';
import { AuthPort } from '../../application/auth/auth.port';
import { SessionStore } from '../../application/auth/session.store';
import { ForecastStore } from '../../application/forecasts/forecast.store';
import { ForecastsPort } from '../../application/forecasts/forecasts.port';
import { UnitStoragePort } from '../../application/forecasts/unit-storage.port';
import { ActiveProjectStoragePort } from '../../application/projects/active-project-storage.port';
import { ProjectWorkdayPort } from '../../application/projects/project-workday.port';
import { DataCoverageReport } from '../../domain/analytics/data-coverage-report';
import { EstimationReport } from '../../domain/analytics/estimation-report';
import { TrustReport } from '../../domain/analytics/trust-report';
import { allByRole, getByRole, textOf } from '../../../testing/dom';
import { FakeAuthPort } from '../../../testing/fake-auth.port';
import { ME_DEVELOPER, TEST_PASSWORD } from '../../../testing/fixtures/auth';
import { render, Rendered } from '../../../testing/render';
import { MemoryActiveProjectStorage, MemoryUnitStorage, portOf } from '../../../testing/store-kit';
import { FALLBACK_CHART_COLORS } from '../shared/chart-colors';
import { AnalyticsStateComponent } from './analytics-state.component';
import { BarChartComponent } from './bar-chart.component';
import { buildEstimationChartOption, buildTrustChartOption } from './chart-options';
import { DataTabComponent } from './data-tab.component';
import { EstimationReportComponent } from './estimation-report.component';
import { TrustReportComponent } from './trust-report.component';

const HIDDEN = 'Приховано через малу кількість авторів/задач';

/** Stub of the chart: jsdom has no canvas; the text alternative is what a test can read. */
@Component({
  selector: 'app-bar-chart',
  template: `<div role="img" [attr.aria-label]="ariaLabel()"></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class BarChartStub {
  readonly options = input.required<unknown>();
  readonly ariaLabel = input.required<string>();
  readonly height = input(320);
}

const trust: TrustReport = {
  nominalCoverage: 0.7,
  windowMonths: 6,
  overall: {
    forecastCount: 12,
    authorCount: 4,
    withinRangeShare: 0.75,
    medianActualToP50: 1.1,
    lowData: false,
  },
  groups: [
    { key: '2026-08', hidden: true },
    {
      key: '2026-09',
      hidden: false,
      forecastCount: 12,
      authorCount: 4,
      withinRangeShare: 0.75,
      medianActualToP50: 1.1,
      lowData: false,
    },
  ],
  historicalCoverage: {
    status: 'insufficientData',
    sampleSize: 4,
    evaluated: 4,
    refused: 0,
    coverage: null,
    nominal: 0.7,
  },
  overallExcludesHiddenGroups: true,
  hiddenGroupCount: 1,
};

const estimation: EstimationReport = {
  groupBy: 'type',
  factor: 1.5,
  groups: [
    { key: 'Bug', hidden: true },
    {
      key: 'Story',
      hidden: false,
      lowData: true,
      issueCount: 20,
      personCount: 5,
      medianActualToEstimate: 1.25,
      withinFactorShare: 0.6,
      overrunShare: 0.55,
      systematicUnderestimation: true,
    },
  ],
  systematicUnderestimation: null,
};

const withChartStub = (component: typeof TrustReportComponent | typeof EstimationReportComponent) =>
  TestBed.overrideComponent(component, {
    remove: { imports: [BarChartComponent] },
    add: { imports: [BarChartStub] },
  });

const rowsOf = (element: HTMLElement) =>
  allByRole(element, 'row').map((row) => [...row.children].map(textOf));

const expectNoFakeNumbers = (text: string) => {
  expect(text).not.toContain('NaN');
  expect(text).not.toContain('null');
  expect(text).not.toContain('undefined');
  expect(text).not.toContain('—%');
};

describe('[UC-07] hidden months of "Can it be trusted"', () => {
  let view: Rendered<TrustReportComponent>;

  beforeEach(async () => {
    withChartStub(TrustReportComponent);
    view = await render(TrustReportComponent, { inputs: { report: trust } });
  });

  it('says a hidden month is hidden, with no number in its row, not even a zero', () => {
    const hidden = rowsOf(view.element).find((cells) => cells[0] === 'серпень 2026');

    expect(hidden).toEqual(['серпень 2026', HIDDEN]);
    expectNoFakeNumbers(view.text());
  });

  it('keeps the hidden month out of the description of the chart', () => {
    const chart = view.element.querySelector('app-bar-chart') as HTMLElement;
    const label = getByRole(chart, 'img').getAttribute('aria-label') ?? '';

    expect(label).toContain('вересень 2026');
    expect(label).not.toContain('серпень');
  });

  it('explains how many months are hidden and that the total leaves them out', () => {
    const notes = [...view.element.querySelectorAll('.note')].map(textOf);

    expect(notes).toHaveLength(2);
    expect(notes[0]).toContain('1');
  });

  it('shows no figure and no chart when every month is hidden', async () => {
    await view.setInput('report', {
      ...trust,
      overall: null,
      groups: [{ key: '2026-08', hidden: true }],
    } satisfies TrustReport);

    expect(view.element.querySelector('app-bar-chart')).toBeNull();
    const overall = view.element.querySelector('[data-test="overall"]') as HTMLElement;
    expect(textOf(overall)).not.toMatch(/\d+\s*%/);
    expectNoFakeNumbers(view.text());
  });

  it('says there is too little data for the backtest instead of a share', () => {
    const backtest = view.element.querySelector('[data-test="backtest"]') as HTMLElement;

    expect(textOf(backtest)).not.toContain('%');
  });
});

describe('[UC-06] hidden groups of the estimates', () => {
  let view: Rendered<EstimationReportComponent>;

  beforeEach(async () => {
    withChartStub(EstimationReportComponent);
    view = await render(EstimationReportComponent, { inputs: { report: estimation } });
  });

  it('shows the name of a hidden group and the words only', () => {
    const hidden = rowsOf(view.element).find((cells) => cells[0] === 'Bug');

    expect(hidden).toEqual(['Bug', HIDDEN]);
    expectNoFakeNumbers(view.text());
  });

  it('explains that some groups are hidden, without saying how many', () => {
    const note = view.element.querySelector('[data-test="hidden-note"]') as HTMLElement;

    expect(textOf(note)).toContain('Частину груп приховано');
    expect(textOf(note)).not.toMatch(/\d/);
  });

  it('shows no verdict about a team it has none for', () => {
    expect(view.element.querySelector('[data-test="team-underestimate"]')).toBeNull();
  });

  it('keeps a hidden group out of the chart', () => {
    const texts = {
      series: 's',
      axisX: 'x',
      axisY: 'y',
      lowData: 'low',
      percent: String,
      tooltip: () => '',
    };

    const option = JSON.stringify(
      buildEstimationChartOption(estimation, FALLBACK_CHART_COLORS, texts),
    );

    expect(option).toContain('Story');
    expect(option).not.toContain('Bug');
  });

  it('[UC-07] keeps a hidden month out of the trust chart', () => {
    const texts = {
      series: 's',
      axisX: 'x',
      axisY: 'y',
      lowData: 'low',
      nominal: 'n',
      month: (key: string) => key,
      percent: String,
      tooltip: () => '',
    };

    const option = JSON.stringify(buildTrustChartOption(trust, FALLBACK_CHART_COLORS, texts));

    expect(option).toContain('2026-09');
    expect(option).not.toContain('2026-08');
  });
});

describe('[UC-06] states of an analytics section', () => {
  const inputs = (state: string) => ({
    state,
    emptyText: 'Порожньо',
    forbiddenText: 'Лише для тімліда',
    insufficientText: 'Замало задач',
  });

  it('shows the same words for any withheld page, with no number', async () => {
    const view = await render(AnalyticsStateComponent, { inputs: inputs('hidden') });

    expect(view.text()).toContain(HIDDEN);
    expect(view.text()).not.toMatch(/\d/);
  });

  it.each([
    ['empty', 'Порожньо'],
    ['forbidden', 'Лише для тімліда'],
    ['insufficient', 'Замало задач'],
  ])('shows the text of the state "%s"', async (state, text) => {
    const view = await render(AnalyticsStateComponent, { inputs: inputs(state) });

    expect(view.text()).toContain(text);
  });

  it('offers to try again after an error', async () => {
    const view = await render(AnalyticsStateComponent, { inputs: inputs('error') });
    const retry = vi.fn();
    view.component.retry.subscribe(retry);

    getByRole(view.element, 'button', 'Спробувати ще раз').click();

    expect(retry).toHaveBeenCalledOnce();
  });
});

describe('[UC-06] the tab "data" of a team lead', () => {
  const coverage: DataCoverageReport = {
    status: 'ok',
    types: [
      {
        type: 'Spike',
        eligibleCount: 3,
        time: { kind: 'hidden' },
        refusals: { kind: 'hidden' },
      },
    ],
  };

  const mount = async (lead: boolean) => {
    const getDataCoverage = vi.fn(async () => coverage);
    const auth = new FakeAuthPort();
    if (!lead) {
      auth.me = ME_DEVELOPER;
    }
    const view = await render(DataTabComponent, {
      providers: [
        TeamReviewStore,
        { provide: AuthPort, useValue: auth },
        { provide: ActiveProjectStoragePort, useValue: new MemoryActiveProjectStorage() },
        { provide: UnitStoragePort, useValue: new MemoryUnitStorage() },
        portOf(ProjectWorkdayPort, { getWorkdayMinutes: async () => 480 }),
        // Dummy: ForecastStore cannot be built without this port, and no method of it is called.
        portOf(ForecastsPort, {}),
        ForecastStore,
        portOf(TeamReviewPort, { getDataCoverage }),
      ],
    });
    await TestBed.inject(SessionStore).login({ email: 'x', password: TEST_PASSWORD });
    await view.stable();
    return { view, getDataCoverage };
  };

  it('writes "hidden" in place of the numbers of a withheld type', async () => {
    const { view } = await mount(true);

    const row = rowsOf(view.element).find((cells) => cells[0] === 'Spike');

    expect(row).toEqual(['Spike', '3', HIDDEN, HIDDEN]);
    expectNoFakeNumbers(view.text());
  });

  it('asks the server nothing for a developer and says the page is for a team lead', async () => {
    const { view, getDataCoverage } = await mount(false);

    expect(getDataCoverage).not.toHaveBeenCalled();
    expect(view.element.querySelector('table')).toBeNull();
    expect(view.text()).toContain('тімлід');
  });
});
