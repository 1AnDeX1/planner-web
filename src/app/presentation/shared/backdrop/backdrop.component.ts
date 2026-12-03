import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * The thin curved lines behind a page: decoration only. It is hidden from assistive technology,
 * catches no pointer, does not move and is not printed.
 */
@Component({
  selector: 'app-backdrop',
  host: { 'aria-hidden': 'true' },
  template: `
    <svg viewBox="0 0 1440 940" preserveAspectRatio="none" focusable="false">
      <path d="M-40 700C250 520 420 900 760 760S1200 560 1500 640" stroke-opacity=".35" />
      <path d="M-40 730C250 550 420 930 760 790S1200 590 1500 670" stroke-opacity=".28" />
      <path d="M-40 760C250 580 420 960 760 820S1200 620 1500 700" stroke-opacity=".2" />
    </svg>
  `,
  styles: `
    :host {
      position: absolute;
      z-index: -1;
      inset: 0;
      overflow: hidden;
      pointer-events: none;
    }

    svg {
      display: block;
      width: 100%;
      height: 100%;
      fill: none;
      stroke: var(--pl-wave);
      stroke-width: 1.2;
    }

    path {
      vector-effect: non-scaling-stroke;
    }

    @media print {
      :host {
        display: none;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BackdropComponent {}
