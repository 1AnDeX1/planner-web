import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { MatTooltip } from '@angular/material/tooltip';
import { TranslocoService } from '@jsverse/transloco';

/** The terms that have an explanation in `terms.<term>` of uk.json. */
export type Term =
  | 'p15'
  | 'p50'
  | 'p85'
  | 'confidence'
  | 'targetTime'
  | 'similarity'
  | 'cluster'
  | 'risk'
  | 'coverage'
  | 'actualToP50'
  | 'actualToEstimate'
  | 'withinFactor'
  | 'hiddenGroups'
  | 'confidentInTask'
  | 'excludedElsewhere'
  | 'sprintIndependence'
  | 'sprintSum'
  | 'sprintShare'
  | 'syncInitiator';

/**
 * A term with a "what is this?" button next to it. The explanation opens on hover and on keyboard
 * focus; the term itself is the projected content.
 */
@Component({
  selector: 'app-term-tooltip',
  imports: [MatIcon, MatTooltip],
  template: `
    <span class="term">
      <ng-content />
      <button
        type="button"
        class="help"
        [matTooltip]="text()"
        matTooltipPosition="above"
        [attr.aria-label]="label()"
      >
        <mat-icon fontSet="material-symbols-outlined" aria-hidden="true">help</mat-icon>
      </button>
    </span>
  `,
  styles: `
    :host {
      display: inline-block;
    }

    .term {
      display: inline-flex;
      align-items: center;
      gap: 2px;
    }

    .help {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 24px;
      height: 24px;
      padding: 0;
      border: 0;
      border-radius: 50%;
      background: transparent;
      color: var(--mat-sys-on-surface-variant);
      cursor: help;
    }

    // On a screen the target is larger than the picture and takes no more room in the line; in the
    // header of a dense table 24 px is enough (WCAG 2.2).
    @media screen {
      .help {
        // Above the block that follows, which would else take the lower edge of the target.
        position: relative;
        z-index: 1;
        width: 44px;
        height: 44px;
        margin: -10px -8px;
      }

      :host-context(th) .help {
        width: 24px;
        height: 24px;
        margin: 0;
      }
    }

    .help:focus-visible {
      outline: 2px solid var(--mat-sys-primary);
      outline-offset: 1px;
    }

    .help mat-icon {
      width: 18px;
      height: 18px;
      font-size: 18px;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TermTooltipComponent {
  private readonly transloco = inject(TranslocoService);

  readonly term = input.required<Term>();
  /** Values for the placeholders of the explanation (e.g. the number of effective analogs). */
  readonly params = input<Record<string, string | number>>({});

  protected readonly text = computed(() =>
    this.transloco.translate(`terms.${this.term()}.text`, this.params()),
  );

  protected readonly label = computed(() =>
    this.transloco.translate('terms.help', {
      term: this.transloco.translate(`terms.${this.term()}.name`),
    }),
  );
}
