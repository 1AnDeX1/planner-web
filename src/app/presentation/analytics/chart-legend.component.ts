import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** What a legend entry looks like; each differs in shape, not only in colour. */
export type LegendMark = 'solid' | 'lowData' | 'line' | 'dot' | 'whisker';

export interface LegendItem {
  readonly mark: LegendMark;
  /** Already translated. */
  readonly label: string;
}

/**
 * The legend of an analytics chart, as text under it (a canvas legend is not readable by a screen
 * reader). The marks repeat what the chart draws: a full bar, a pale bar with a dashed edge, a
 * dashed line, a dot, a whisker.
 */
@Component({
  selector: 'app-chart-legend',
  template: `
    <ul class="legend">
      @for (item of items(); track item.label) {
        <li>
          <span class="mark" [class]="'mark ' + item.mark" aria-hidden="true"></span>
          {{ item.label }}
        </li>
      }
    </ul>
  `,
  styles: `
    :host {
      display: block;
    }

    .legend {
      display: flex;
      flex-wrap: wrap;
      gap: 4px 20px;
      margin: 4px 0 0;
      padding: 0;
      list-style: none;
      font: var(--mat-sys-body-small);
      color: var(--mat-sys-on-surface-variant);
    }

    li {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }

    .mark {
      box-sizing: border-box;
      width: 16px;
      height: 12px;
    }

    .solid {
      background: var(--mat-sys-primary);
    }

    .lowData {
      border: 2px dashed var(--mat-sys-primary);
      background: var(--mat-sys-primary-container);
    }

    .line {
      height: 0;
      border-top: 2px dashed var(--mat-sys-on-surface);
    }

    .dot {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: var(--mat-sys-primary);
    }

    .whisker {
      height: 10px;
      border-inline: 2px solid var(--mat-sys-primary);
      background: linear-gradient(var(--mat-sys-primary), var(--mat-sys-primary)) center / 100% 2px
        no-repeat;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChartLegendComponent {
  readonly items = input.required<readonly LegendItem[]>();
}
