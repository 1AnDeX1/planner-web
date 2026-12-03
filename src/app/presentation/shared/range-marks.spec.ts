// The rings round the marks of the range bar, and what of the bar is left out of a printed forecast.
import { ForecastPrintStylesComponent } from '../forecast/forecast-print-styles.component';
import { TestBed } from '@angular/core/testing';
import { render } from '../../../testing/render';
import { RangeBarComponent } from './range-bar/range-bar.component';

const INPUTS = {
  range: { p15Minutes: 60, p50Minutes: 120, p85Minutes: 480 },
  estimateMinutes: 180,
  actualMinutes: 240,
  capacityMinutes: 300,
  showMetrics: true,
};

/** The style rules that apply on paper only. */
function printRules(): CSSStyleRule[] {
  const inside = (rules: CSSRuleList, print: boolean): CSSStyleRule[] =>
    [...rules].flatMap((rule) => {
      if (rule instanceof CSSMediaRule) {
        return inside(rule.cssRules, print || rule.media.mediaText.includes('print'));
      }
      return print && rule instanceof CSSStyleRule ? [rule] : [];
    });
  return [...document.styleSheets].flatMap((sheet) => inside(sheet.cssRules, false));
}

describe('range bar', () => {
  it.each(['estimate', 'actual', 'capacity'])(
    'puts the edge ring and the surface ring under the %s mark',
    async (name) => {
      const view = await render(RangeBarComponent, { inputs: INPUTS });

      const mark = view.element.querySelector(`.marker-${name}`) as SVGElement;
      const gap = mark.previousElementSibling as SVGElement;
      expect(gap.classList).toContain('casing-gap');
      expect(gap.previousElementSibling?.classList).toContain('casing-edge');
      expect(gap.getAttribute('x1')).toBe(mark.getAttribute('x1'));
    },
  );

  it('prints a forecast without the tiles that repeat the numbers of the bar', async () => {
    const view = await render(RangeBarComponent, { inputs: INPUTS });
    TestBed.createComponent(ForecastPrintStylesComponent).detectChanges();
    // The rules of the print styles reach the bar through the view of a forecast.
    const host = document.createElement('app-forecast-view');
    const bar = document.createElement('app-range-bar');
    bar.append(...view.element.childNodes);
    host.append(bar);
    document.body.append(host);

    const metrics = bar.querySelector('.metrics') as HTMLElement;
    const hiding = printRules().filter(
      (rule) => rule.style.display === 'none' && metrics.matches(rule.selectorText),
    );
    expect(hiding.length).toBeGreaterThan(0);
    host.remove();
  });
});
