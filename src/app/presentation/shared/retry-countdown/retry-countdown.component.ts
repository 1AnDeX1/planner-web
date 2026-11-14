import {
  ChangeDetectionStrategy,
  Component,
  effect,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

/**
 * Counts down the `Retry-After` of a 429 answer, one tick per second, and emits `finished` at
 * zero. A new `seconds` value restarts it. `role="timer"` keeps screen readers from announcing
 * every tick.
 */
@Component({
  selector: 'app-retry-countdown',
  imports: [TranslocoPipe],
  template: `
    <p class="countdown" role="timer">
      {{ 'shared.retryCountdown.message' | transloco: { seconds: remaining() } }}
    </p>
  `,
  styles: `
    :host {
      display: block;
    }

    .countdown {
      margin: 0;
      padding: 12px 16px;
      border-radius: var(--mat-sys-corner-medium);
      background: var(--mat-sys-tertiary-container);
      color: var(--mat-sys-on-tertiary-container);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RetryCountdownComponent {
  readonly seconds = input.required<number>();
  readonly finished = output<void>();

  protected readonly remaining = signal(0);

  constructor() {
    effect((onCleanup) => {
      let left = Math.max(0, Math.ceil(this.seconds()));
      this.remaining.set(left);
      if (left === 0) {
        untracked(() => this.finished.emit());
        return;
      }
      const timer = setInterval(() => {
        left -= 1;
        this.remaining.set(left);
        if (left <= 0) {
          clearInterval(timer);
          this.finished.emit();
        }
      }, 1000);
      onCleanup(() => clearInterval(timer));
    });
  }
}
