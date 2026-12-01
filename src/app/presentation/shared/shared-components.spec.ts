import { Component, model, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { AppError } from '../../domain/common/app-error';
import { ResultKind } from '../../domain/feedback/outcome';
import { Confidence, RiskLevel } from '../../domain/forecasts/forecast';
import { accessibleName, allByRole, getByRole, textOf } from '../../../testing/dom';
import { render } from '../../../testing/render';
import { ConfidenceBadgeComponent } from './confidence-badge/confidence-badge.component';
import { ConfidentToggleComponent } from './confident-toggle/confident-toggle.component';
import { ConfirmDialog } from './confirm-dialog/confirm-dialog.component';
import { EmptyStateComponent } from './empty-state/empty-state.component';
import { ErrorStateComponent } from './error-state/error-state.component';
import { OutcomeChipComponent } from './outcome-chip/outcome-chip.component';
import { RangeBarComponent } from './range-bar/range-bar.component';
import { RetryCountdownComponent } from './retry-countdown/retry-countdown.component';
import { RiskIndicatorComponent } from './risk-indicator/risk-indicator.component';

describe('[UC-02] range bar', () => {
  const range = { p15Minutes: 240, p50Minutes: 480, p85Minutes: 960 };
  const rows = (element: HTMLElement) =>
    [...element.querySelectorAll('tr')].map((row) => textOf(row));

  it('describes the range in words for a screen reader', async () => {
    const view = await render(RangeBarComponent, { inputs: { range } });

    const name = getByRole(view.element, 'img').getAttribute('aria-label');
    expect(name).toContain('4 год');
    expect(name).toContain('16 год');
    expect(name).toContain('8 год');
  });

  it('gives the same numbers as a table', async () => {
    const view = await render(RangeBarComponent, { inputs: { range } });

    expect(rows(view.element)).toEqual(['P154 год', 'P508 год', 'P8516 год']);
  });

  it('adds the own estimate, the actual time and the capacity when given', async () => {
    const view = await render(RangeBarComponent, {
      inputs: {
        range,
        estimateMinutes: 600,
        actualMinutes: 1200,
        actualOutcome: 'above',
        capacityMinutes: 720,
      },
    });

    expect(rows(view.element)).toHaveLength(6);
    expect(rows(view.element).join()).toContain('20 год');
    const name = getByRole(view.element, 'img').getAttribute('aria-label') ?? '';
    expect(name).toContain('10 год');
    expect(name).toContain('Вище діапазону');
    expect(name).toContain('12 год');
    // The direction is carried by an arrow too, not only by colour or place.
    expect(view.element.querySelector('text.actual')?.textContent).toContain('▶');
  });

  it('keeps a fact far outside the range on the edge of the bar', async () => {
    const view = await render(RangeBarComponent, {
      inputs: { range, actualMinutes: 100_000, actualOutcome: 'above' },
    });

    expect(view.element.querySelector('line.marker-actual')?.getAttribute('x1')).toBe('100%');
  });

  it('draws no marker for what is not given', async () => {
    const view = await render(RangeBarComponent, { inputs: { range } });

    expect(view.element.querySelector('.marker-estimate')).toBeNull();
    expect(view.element.querySelector('.marker-actual')).toBeNull();
    expect(view.element.querySelector('.marker-capacity')).toBeNull();
  });

  it('follows the chosen unit', async () => {
    const view = await render(RangeBarComponent, {
      inputs: { range, unit: 'days', workdayMinutes: 480 },
    });

    expect(rows(view.element)).toEqual(['P150,5 дня', 'P501 день', 'P852 дні']);
  });
});

describe('[UC-02] confidence, risk and outcome', () => {
  it.each<[Confidence, string]>([
    ['high', 'check_circle'],
    ['medium', 'info'],
    ['low', 'warning'],
  ])('shows the confidence "%s" as text and an icon', async (confidence, icon) => {
    const view = await render(ConfidenceBadgeComponent, { inputs: { confidence } });

    expect(view.text()).not.toBe('');
    expect(view.element.querySelector('mat-icon')?.textContent?.trim()).toBe(icon);
    expect(view.element.querySelector('mat-icon')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('gives the three confidence levels three different texts', async () => {
    const view = await render(ConfidenceBadgeComponent, { inputs: { confidence: 'high' } });
    const texts = new Set([view.text()]);
    for (const level of ['medium', 'low']) {
      await view.setInput('confidence', level);
      texts.add(view.text());
    }

    expect(texts.size).toBe(3);
  });

  it.each<RiskLevel>(['low', 'medium', 'high'])('names the risk "%s" in words', async (level) => {
    const view = await render(RiskIndicatorComponent, { inputs: { level } });

    expect(view.text()).not.toContain('shared.risk');
    expect(view.text()).not.toBe('');
  });

  it.each<[ResultKind, string]>([
    ['within', 'У межах діапазону'],
    ['below', 'Нижче діапазону'],
    ['above', 'Вище діапазону'],
    ['noFact', 'Факту не буде'],
  ])('[UC-04] labels the outcome "%s"', async (kind, label) => {
    const view = await render(OutcomeChipComponent, { inputs: { kind } });

    expect(view.text()).toBe(label);
  });
});

describe('[UC-02] switch "I am confident in the task"', () => {
  @Component({
    imports: [ConfidentToggleComponent],
    template: `<app-confident-toggle [(checked)]="checked" />`,
  })
  class Host {
    readonly checked = model(false);
  }

  it('is off by default and tells the host what the user chose', async () => {
    const view = await render(Host);
    const toggle = getByRole(view.element, 'switch', 'Я впевнений у задачі');
    expect(toggle.getAttribute('aria-checked')).toBe('false');

    toggle.click();
    await view.stable();

    expect(view.component.checked()).toBe(true);
    expect(toggle.getAttribute('aria-checked')).toBe('true');
  });

  it('explains itself to a screen reader', async () => {
    const view = await render(Host);

    const toggle = getByRole(view.element, 'switch');
    const id = toggle.getAttribute('aria-describedby') ?? '';
    expect(view.element.querySelector(`#${id}`)?.textContent).toContain('кінцевим описом');
  });

  it('offers the explanation to everyone through a "?" button', async () => {
    const view = await render(Host);

    const help = allByRole(view.element, 'button', /Я впевнений у задачі/).filter(
      (button) => button.getAttribute('role') !== 'switch',
    );
    expect(help).toHaveLength(1);
    expect(accessibleName(help[0])).not.toBe('Я впевнений у задачі');
  });
});

describe('empty and error states', () => {
  it('shows an icon and the message', async () => {
    const view = await render(EmptyStateComponent, { inputs: { message: 'Тут поки порожньо' } });

    expect(view.text()).toBe('Тут поки порожньо');
  });

  it('[UC-08] announces the error and offers to try again', async () => {
    const view = await render(ErrorStateComponent, {
      inputs: { error: new AppError({ status: 0, code: 'network.unavailable' }) },
    });
    /** Spy on the output of the component. */
    const retry = vi.fn();
    view.component.retry.subscribe(retry);

    expect(getByRole(view.element, 'alert')).toBeTruthy();
    expect(view.text()).not.toContain('network.unavailable');
    getByRole(view.element, 'button', 'Спробувати ще раз').click();

    expect(retry).toHaveBeenCalledOnce();
  });

  it('shows the trace id only for an unknown code', async () => {
    const view = await render(ErrorStateComponent, {
      inputs: { error: new AppError({ status: 500, code: 'x.new', traceId: 'trace-42' }) },
    });

    expect(view.text()).toContain('trace-42');
    await view.setInput(
      'error',
      new AppError({ status: 404, code: 'project.not_found', traceId: 'trace-43' }),
    );
    expect(view.text()).not.toContain('trace-43');
  });
});

describe('retry countdown', () => {
  it('counts the seconds of Retry-After down and says when it is over', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const view = await render(RetryCountdownComponent, { inputs: { seconds: 2 } });
    const finished = vi.fn();
    view.component.finished.subscribe(finished);
    const timer = getByRole(view.element, 'timer');
    expect(timer.textContent).toContain('2');

    vi.advanceTimersByTime(1000);
    await view.stable();
    expect(timer.textContent).toContain('1');
    expect(finished).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(finished).toHaveBeenCalledOnce();

    // The interval is gone: more time brings no further ticks.
    vi.advanceTimersByTime(5000);
    expect(finished).toHaveBeenCalledOnce();
  });

  it('is over at once for zero seconds', async () => {
    const finished = vi.fn();
    const view = await render(RetryCountdownComponent, { inputs: { seconds: 5 } });
    view.component.finished.subscribe(finished);

    await view.setInput('seconds', 0);

    expect(finished).toHaveBeenCalledOnce();
  });
});

describe('confirmation dialog', () => {
  @Component({ template: '' })
  class Page {
    readonly ready = signal(true);
  }

  const request = {
    titleKey: 'link.unlinkConfirm.title',
    messageKey: 'link.unlinkConfirm.message',
    confirmKey: 'link.unlinkConfirm.confirm',
    params: { key: 'DEMO-7' },
  };

  const open = async () => {
    const view = await render(Page);
    const answer = TestBed.inject(ConfirmDialog).confirm(request);
    await view.stable();
    return { view, answer, dialog: getByRole(document.body, 'dialog') };
  };

  it('[UC-04] asks with the key and answers yes only when confirmed', async () => {
    const { view, answer, dialog } = await open();
    expect(textOf(dialog)).toContain('DEMO-7');

    getByRole(dialog, 'button', "Відв'язати").click();
    await view.stable();

    await expect(answer).resolves.toBe(true);
  });

  it('answers no when the user cancels', async () => {
    const { view, answer, dialog } = await open();

    getByRole(dialog, 'button', 'Скасувати').click();
    await view.stable();

    await expect(answer).resolves.toBe(false);
  });

  it('answers no when the dialog is dismissed', async () => {
    const { view, answer } = await open();

    TestBed.inject(MatDialog).closeAll();
    await view.stable();

    await expect(answer).resolves.toBe(false);
  });
});
