// The size of the small controls, read from the styles of the components: the "?" of a term and the
// control that unfolds a table or the calculator are 44 px; in a table header 24 px is enough.
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { AnalogCardComponent } from '../forecast/analogs/analog-card.component';
import { AccuracyMeterComponent } from '../profile/accuracy-meter.component';
import { SprintExcludedComponent } from '../sprints/sprint-excluded.component';
import { SprintParamsComponent } from '../sprints/sprint-params.component';
import { SprintTaskTableComponent } from '../sprints/sprint-task-table.component';
import { analog } from '../../../testing/fixtures/forecast';
import { render } from '../../../testing/render';
import { RangeBarComponent } from './range-bar/range-bar.component';
import { TermTooltipComponent } from './term-tooltip/term-tooltip.component';

@Component({
  imports: [TermTooltipComponent],
  template: `
    <p><app-term-tooltip term="p50">P50</app-term-tooltip></p>
    <table>
      <thead>
        <tr>
          <th scope="col"><app-term-tooltip term="sprintShare">%</app-term-tooltip></th>
        </tr>
      </thead>
    </table>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class TooltipHost {}

const summaryOf = (element: HTMLElement): CSSStyleDeclaration => {
  const summary = element.querySelector('summary');
  if (summary === null) {
    throw new Error('no summary');
  }
  return getComputedStyle(summary);
};

describe('click targets', () => {
  it('gives the "what is this?" button 44 px, and 24 px in the header of a table', async () => {
    const view = await render(TooltipHost);

    const [alone, inHeader] = [...view.element.querySelectorAll('button')].map((button) =>
      getComputedStyle(button),
    );
    expect([alone.width, alone.height]).toEqual(['44px', '44px']);
    expect([inHeader.width, inHeader.height]).toEqual(['24px', '24px']);
  });

  it('gives "show as a table" of the range 44 px', async () => {
    const view = await render(RangeBarComponent, {
      inputs: { range: { p15Minutes: 60, p50Minutes: 120, p85Minutes: 240 } },
    });

    expect(summaryOf(view.element).minHeight).toBe('44px');
  });

  it('gives "show as a table" of the accuracy meter 44 px', async () => {
    const view = await render(AccuracyMeterComponent, {
      inputs: { share: 0.6, nominalCoverage: 0.7 },
    });

    expect(summaryOf(view.element).minHeight).toBe('44px');
  });

  it('gives the title that opens an analog 44 px', async () => {
    const view = await render(AnalogCardComponent, { inputs: { analog: analog() } });

    const title = view.element.querySelector('button.title') as HTMLElement;
    expect(getComputedStyle(title).minHeight).toBe('44px');
  });

  it('gives the calculator of the capacity 44 px', async () => {
    const view = await render(SprintParamsComponent, {
      inputs: {
        name: 'Plan',
        capacityMinutes: 600,
        confidence: 0.85,
        unit: 'hours',
        workdayMinutes: 480,
      },
    });

    expect(summaryOf(view.element).minHeight).toBe('44px');
  });

  it('gives the key of an analog, which leads to the tracker, 44 px', async () => {
    const view = await render(AnalogCardComponent, { inputs: { analog: analog() } });

    const key = view.element.querySelector('a.key') as HTMLElement;
    expect(getComputedStyle(key).minHeight).toBe('44px');
  });

  it('gives the links of a task left out of a plan 44 px', async () => {
    const view = await render(SprintExcludedComponent, {
      inputs: {
        excluded: [{ forecastId: 'f-1', reason: 'sampleUnavailable', abstainReason: null }],
        names: new Map(),
        unnamed: 'Task',
      },
    });

    const links = [...view.element.querySelectorAll('a')];
    expect(links.map((link) => getComputedStyle(link).minHeight)).toEqual(['44px', '44px']);
  });

  it('gives the name of a task in the table of a plan 24 px, and keeps numbers with units', async () => {
    const view = await render(SprintTaskTableComponent, {
      inputs: {
        rows: [
          {
            id: 'f-1',
            title: 'Task',
            issueKey: null,
            range: '12 год – 30 год',
            p50: '20 год',
            estimate: null,
            share: '100 %',
            pending: false,
          },
        ],
        boundary: null,
      },
    });

    const link = view.element.querySelector('td.task a') as HTMLElement;
    expect(getComputedStyle(link).minHeight).toBe('24px');
    const parts = [...view.element.querySelectorAll('.range-part')] as HTMLElement[];
    expect(parts.map((part) => part.textContent?.trim())).toEqual(['12 год –', '30 год']);
    expect(parts.map((part) => getComputedStyle(part).whiteSpace)).toEqual(['nowrap', 'nowrap']);
  });
});
