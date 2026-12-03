import {
  ChangeDetectionStrategy,
  Component,
  booleanAttribute,
  computed,
  inject,
  input,
} from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { DurationUnit } from '../../../domain/common/duration';
import { ForecastRange } from '../../../domain/forecasts/forecast';
import { Outcome, outcomeLabelKey } from '../../../domain/feedback/outcome';
import { computeScale, placeMarker, positionOf } from '../../../domain/forecasts/range-geometry';
import { DurationText } from '../duration-text';

let nextId = 0;

/** The text of a marker near an end of the bar is anchored inwards so it does not leave the bar. */
function anchorOf(position: number | null): 'start' | 'middle' | 'end' {
  if (position === null) {
    return 'middle';
  }
  return position > 85 ? 'end' : position < 15 ? 'start' : 'middle';
}

/**
 * The forecast range as an SVG bar: P15-P85 as the band, P50 as a marker, the user's own estimate
 * (when given) as a dashed line. Positions are percentages of the width, so the text keeps its
 * size at any width. A text alternative (aria-label and a table) is always present.
 */
@Component({
  selector: 'app-range-bar',
  imports: [TranslocoPipe],
  templateUrl: './range-bar.component.html',
  styleUrl: './range-bar.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RangeBarComponent {
  /** Unique in the document: the band of each bar is filled with its own gradient. */
  protected readonly gradientId = `range-band-${nextId++}`;

  /** Three tiles with P15, P50 and P85 over the bar. */
  readonly showMetrics = input(false, { transform: booleanAttribute });
  private readonly durations = inject(DurationText);
  private readonly transloco = inject(TranslocoService);

  readonly range = input.required<ForecastRange>();
  /** The user's own estimate, in minutes; `null` draws no estimate marker. */
  readonly estimateMinutes = input<number | null>(null);
  /**
   * The actual time once the linked issue is done, in minutes; `null` draws no fact marker. The
   * marker stays inside the bar: a fact beyond the axis sits on its edge.
   */
  readonly actualMinutes = input<number | null>(null);
  /** How the fact relates to the range (the API's verdict); only sets the arrow of the marker. */
  readonly actualOutcome = input<Outcome | null>(null);
  /**
   * The capacity the range is set against (a sprint plan), in minutes; `null` draws no line. The
   * axis is widened to hold it.
   */
  readonly capacityMinutes = input<number | null>(null);
  readonly unit = input<DurationUnit>('hours');
  readonly workdayMinutes = input<number | undefined>(undefined);

  private readonly scale = computed(() => {
    const { p15Minutes, p50Minutes, p85Minutes } = this.range();
    return computeScale(
      p15Minutes,
      p50Minutes,
      p85Minutes,
      this.estimateMinutes(),
      this.capacityMinutes(),
    );
  });
  private readonly actualPlacement = computed(() => {
    const minutes = this.actualMinutes();
    return minutes === null ? null : placeMarker(minutes, this.scale());
  });

  protected readonly p15 = computed(() => positionOf(this.range().p15Minutes, this.scale()));
  protected readonly p50 = computed(() => positionOf(this.range().p50Minutes, this.scale()));
  protected readonly p85 = computed(() => positionOf(this.range().p85Minutes, this.scale()));
  protected readonly estimate = computed(() => {
    const minutes = this.estimateMinutes();
    return minutes === null ? null : positionOf(minutes, this.scale());
  });

  protected readonly actual = computed(() => this.actualPlacement()?.position ?? null);
  protected readonly actualAnchor = computed(() => anchorOf(this.actual()));
  /** A pointer for a fact outside the range, as text: colour and position are not the only carriers. */
  protected readonly actualArrow = computed(() => {
    switch (this.actualOutcome()) {
      case 'above':
        return '▶';
      case 'below':
        return '◀';
      default:
        return '';
    }
  });

  protected readonly capacity = computed(() => {
    const minutes = this.capacityMinutes();
    return minutes === null ? null : positionOf(minutes, this.scale());
  });
  protected readonly capacityAnchor = computed(() => anchorOf(this.capacity()));

  /** Whether a mark besides P15, P50 and P85 is drawn. */
  protected readonly marked = computed(
    () => this.estimate() !== null || this.actualText() !== null || this.capacity() !== null,
  );

  /** A ring is for a mark that lies on the band: on the bare axis it would look like a second line. */
  protected onBand(position: number): boolean {
    return position >= this.p15() && position <= this.p85();
  }

  private readonly hasEstimate = computed(() => this.estimateMinutes() !== null);
  private readonly hasActual = computed(() => this.actualMinutes() !== null);
  private readonly hasCapacity = computed(() => this.capacityMinutes() !== null);
  protected readonly height = computed(
    () =>
      100 +
      (this.hasEstimate() ? 28 : 0) +
      (this.hasActual() ? 28 : 0) +
      (this.hasCapacity() ? 28 : 0),
  );
  /** Rows of the labels below the bar: the estimate first, the fact and the capacity under it. */
  protected readonly estimateRow = 118;
  protected readonly actualRow = computed(() => (this.hasEstimate() ? 146 : 118));
  protected readonly capacityRow = computed(
    () => 118 + (this.hasEstimate() ? 28 : 0) + (this.hasActual() ? 28 : 0),
  );

  protected readonly p15Text = computed(() => this.text(this.range().p15Minutes));
  protected readonly p50Text = computed(() => this.text(this.range().p50Minutes));
  protected readonly p85Text = computed(() => this.text(this.range().p85Minutes));
  protected readonly estimateText = computed(() => {
    const minutes = this.estimateMinutes();
    return minutes === null ? null : this.text(minutes);
  });

  protected readonly actualText = computed(() => {
    const minutes = this.actualMinutes();
    return minutes === null ? null : this.text(minutes);
  });

  protected readonly capacityText = computed(() => {
    const minutes = this.capacityMinutes();
    return minutes === null ? null : this.text(minutes);
  });

  protected readonly ariaLabel = computed(() => {
    const params = { from: this.p15Text(), to: this.p85Text(), likely: this.p50Text() };
    const estimate = this.estimateText();
    const base =
      estimate === null
        ? this.transloco.translate('shared.rangeBar.ariaLabel', params)
        : this.transloco.translate('shared.rangeBar.ariaLabelWithEstimate', {
            ...params,
            estimate,
          });
    const parts = [base];
    const actual = this.actualText();
    if (actual !== null) {
      const outcome = this.actualOutcome();
      const verdict = outcome === null ? '' : this.transloco.translate(outcomeLabelKey(outcome));
      parts.push(
        this.transloco.translate('shared.rangeBar.actualPart', { actual, outcome: verdict }),
      );
    }
    const capacity = this.capacityText();
    if (capacity !== null) {
      parts.push(this.transloco.translate('shared.rangeBar.capacityPart', { capacity }));
    }
    return parts.join('. ');
  });

  private text(minutes: number): string {
    return this.durations.format(minutes, this.unit(), this.workdayMinutes());
  }
}
