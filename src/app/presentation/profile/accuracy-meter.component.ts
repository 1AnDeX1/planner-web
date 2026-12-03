import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { formatPercent } from '../../domain/common/percent';

let nextId = 0;

/**
 * The share of forecasts whose actual time fell inside the range, as a bar, with the share the
 * range is meant to hold marked on it. Both values are the API's (0..1); the component only turns
 * them into positions. A text alternative (aria-label and a table) is always present.
 */
@Component({
  selector: 'app-accuracy-meter',
  imports: [TranslocoPipe],
  template: `
    <figure class="meter">
      <svg role="img" width="100%" height="22" [attr.aria-label]="ariaLabel()" focusable="false">
        <defs>
          <linearGradient [attr.id]="gradientId">
            <stop class="from" offset="0" />
            <stop class="to" offset="1" />
          </linearGradient>
        </defs>
        <rect class="track" x="0" y="5" width="100%" height="12" rx="6" />
        <rect
          [attr.fill]="'url(#' + gradientId + ')'"
          x="0"
          y="5"
          [attr.width]="fill() + '%'"
          height="12"
          rx="6"
        />
        <line
          class="nominal"
          [attr.x1]="nominal() + '%'"
          [attr.x2]="nominal() + '%'"
          y1="0"
          y2="22"
        />
      </svg>
      <details class="table-toggle">
        <summary>{{ 'accuracy.meter.showTable' | transloco }}</summary>
        <table>
          <caption class="visually-hidden">
            {{
              'accuracy.meter.tableCaption' | transloco
            }}
          </caption>
          <tbody>
            <tr>
              <th scope="row">{{ 'accuracy.meter.hits' | transloco }}</th>
              <td>{{ shareText() }}</td>
            </tr>
            <tr>
              <th scope="row">{{ 'accuracy.meter.nominal' | transloco }}</th>
              <td>{{ nominalText() }}</td>
            </tr>
          </tbody>
        </table>
      </details>
    </figure>
  `,
  styles: `
    :host {
      display: block;
    }

    .meter {
      margin: 0;
    }

    .track {
      fill: var(--pl-track);
    }

    .from {
      stop-color: var(--pl-range-to);
    }

    .to {
      stop-color: var(--pl-success-text);
    }

    .nominal {
      stroke: var(--pl-text);
      stroke-width: 2;
    }

    .table-toggle {
      margin-top: 8px;
      font: var(--mat-sys-body-small);
      color: var(--mat-sys-on-surface-variant);
    }

    .table-toggle summary {
      // Above the target of what follows, which reaches a little beyond its own box.
      position: relative;
      z-index: 1;
      box-sizing: border-box;
      width: fit-content;
      min-height: 44px;
      padding-block: 12px;
      line-height: 20px;
      cursor: pointer;
    }

    .table-toggle table {
      margin-top: 8px;
      border-collapse: collapse;
    }

    .table-toggle th,
    .table-toggle td {
      padding: 4px 16px 4px 0;
      text-align: left;
      font-weight: 400;
    }

    .visually-hidden {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccuracyMeterComponent {
  /** Unique in the document: each bar is filled with its own gradient. */
  protected readonly gradientId = `accuracy-fill-${nextId++}`;

  private readonly transloco = inject(TranslocoService);

  /** Share of forecasts inside the range, 0..1. */
  readonly share = input.required<number>();
  /** The share the range is meant to hold, 0..1. */
  readonly nominalCoverage = input.required<number>();

  protected readonly fill = computed(() => clampPercent(this.share()));
  protected readonly nominal = computed(() => clampPercent(this.nominalCoverage()));
  protected readonly shareText = computed(() => formatPercent(this.share()));
  protected readonly nominalText = computed(() => formatPercent(this.nominalCoverage()));
  protected readonly ariaLabel = computed(() =>
    this.transloco.translate('accuracy.meter.ariaLabel', {
      hits: this.shareText(),
      nominal: this.nominalText(),
    }),
  );
}

function clampPercent(share: number): number {
  return Math.min(100, Math.max(0, share * 100));
}
