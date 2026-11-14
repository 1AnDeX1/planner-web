import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ErrorStateMatcher } from '@angular/material/core';
import { MatError, MatFormField, MatHint, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { formatEstimateHours, parseEstimateHours } from '../../../domain/forecasts/estimate-input';
import { describeFieldError } from '../../shared/error-message';

/**
 * "My estimate" in hours, editable on the result. A valid value (or an empty field) is reported
 * upward; an invalid text only shows the field error and asks for nothing.
 */
@Component({
  selector: 'app-estimate-field',
  imports: [FormsModule, MatError, MatFormField, MatHint, MatInput, MatLabel, TranslocoPipe],
  template: `
    <mat-form-field class="field" subscriptSizing="dynamic">
      <mat-label>{{ 'recalc.estimate.label' | transloco }}</mat-label>
      <input
        matInput
        type="text"
        inputmode="decimal"
        autocomplete="off"
        [ngModel]="text()"
        [ngModelOptions]="standalone"
        [errorStateMatcher]="matcher"
        (ngModelChange)="typed($event)"
      />
      @if (errorText(); as message) {
        <mat-error>{{ message }}</mat-error>
      } @else {
        <mat-hint>{{ 'recalc.estimate.hint' | transloco }}</mat-hint>
      }
    </mat-form-field>
  `,
  styles: `
    :host {
      display: block;
    }

    .field {
      width: 280px;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EstimateFieldComponent {
  private readonly transloco = inject(TranslocoService);

  /** The estimate the page currently wants, in minutes. */
  readonly minutes = input<number | null>(null);
  readonly changed = output<number | null>();

  protected readonly standalone = { standalone: true };
  protected readonly text = signal('');
  private readonly invalidCode = signal<string | null>(null);
  /** The control has no validators: the field is in error exactly when the text did not parse. */
  protected readonly matcher: ErrorStateMatcher = {
    isErrorState: () => this.invalidCode() !== null,
  };

  protected readonly errorText = computed(() => {
    const code = this.invalidCode();
    return code === null ? null : describeFieldError(this.transloco, code);
  });

  constructor() {
    // Undoing an action (or a failed request) changes the wanted estimate from outside: the text
    // follows, but a value the user is still typing is left alone.
    effect(() => {
      const minutes = this.minutes();
      untracked(() => {
        const parsed = parseEstimateHours(this.text());
        const same =
          (parsed.kind === 'ok' && parsed.minutes === minutes) ||
          (parsed.kind === 'empty' && minutes === null);
        if (!same) {
          this.text.set(formatEstimateHours(minutes));
          this.invalidCode.set(null);
        }
      });
    });
  }

  protected typed(value: string): void {
    this.text.set(value);
    const parsed = parseEstimateHours(value);
    if (parsed.kind === 'invalid') {
      this.invalidCode.set(parsed.code);
      return;
    }
    this.invalidCode.set(null);
    this.changed.emit(parsed.kind === 'ok' ? parsed.minutes : null);
  }
}
