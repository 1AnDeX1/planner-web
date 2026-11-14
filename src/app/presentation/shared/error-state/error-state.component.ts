import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { AppError } from '../../../domain/common/app-error';
import { describeError } from '../error-message';

/** Inline error with a "try again" button. The text comes from `errors.<code>` in uk.json. */
@Component({
  selector: 'app-error-state',
  imports: [MatButton, MatIcon, TranslocoPipe],
  templateUrl: './error-state.component.html',
  styleUrl: './error-state.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ErrorStateComponent {
  private readonly transloco = inject(TranslocoService);

  readonly error = input<AppError | null>(null);
  readonly retry = output<void>();

  private readonly description = computed(() => describeError(this.transloco, this.error()));

  readonly message = computed(() => this.description().text);

  /** For an unknown code the trace id is the only handle support has. */
  readonly traceId = computed(() => this.description().traceId);
}
