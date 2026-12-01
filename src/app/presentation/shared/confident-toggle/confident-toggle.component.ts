import { ChangeDetectionStrategy, Component, model } from '@angular/core';
import { MatSlideToggle } from '@angular/material/slide-toggle';
import { TranslocoPipe } from '@jsverse/transloco';
import { TermTooltipComponent } from '../term-tooltip/term-tooltip.component';

let nextId = 0;

/**
 * The switch "I am confident in the task" with its explanation. It only holds the choice
 * (`confidentInTask` of the contract): what the choice changes is the server's business. Off unless
 * the host says otherwise.
 */
@Component({
  selector: 'app-confident-toggle',
  imports: [MatSlideToggle, TermTooltipComponent, TranslocoPipe],
  template: `
    <div class="row">
      <mat-slide-toggle
        [checked]="checked()"
        [aria-describedby]="descriptionId"
        (change)="checked.set($event.checked)"
      >
        {{ 'forecast.confident.label' | transloco }}
      </mat-slide-toggle>
      <app-term-tooltip term="confidentInTask" />
    </div>
    <p class="hint" aria-hidden="true">{{ 'forecast.confident.hint' | transloco }}</p>
    <!-- The whole explanation for a screen reader; the "?" button shows it to everyone else. -->
    <span class="visually-hidden" [id]="descriptionId">{{
      'terms.confidentInTask.text' | transloco
    }}</span>
  `,
  styles: `
    :host {
      display: block;
      position: relative;
    }

    .row {
      display: flex;
      align-items: center;
      gap: 4px;
    }

    /* Material marks keyboard focus with a faint halo only; the ring matches the "?" button. */
    mat-slide-toggle.cdk-keyboard-focused {
      border-radius: var(--mat-sys-corner-extra-small);
      outline: 2px solid var(--mat-sys-primary);
      outline-offset: 4px;
    }

    .hint {
      margin: 4px 0 0;
      color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-body-small);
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
export class ConfidentToggleComponent {
  readonly checked = model(false);

  /** Unique on the page: the form and a dialog above it may both hold the switch. */
  protected readonly descriptionId = `confident-in-task-${nextId++}`;
}
