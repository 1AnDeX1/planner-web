import {
  ChangeDetectionStrategy,
  Component,
  effect,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { TranslocoPipe } from '@jsverse/transloco';

/**
 * Counts down the `Retry-After` of a 429 answer, one tick per second, and emits `finished` at
 * zero. A new `seconds` value restarts it. `role="timer"` keeps screen readers from announcing
 * every tick.
 */
@Component({
  selector: 'app-retry-countdown',
  imports: [MatIcon, TranslocoPipe],
  template: `
    <div class="countdown">
      <mat-icon fontSet="material-symbols-outlined" aria-hidden="true">schedule</mat-icon>
      <p role="timer">
        {{ 'shared.retryCountdown.message' | transloco: { seconds: remaining() } }}
      </p>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .countdown {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 12px 16px;
      border-inline-start: 4px solid var(--pl-warning-text);
      border-radius: var(--pl-radius-field);
      background: var(--pl-warning-bg);
      color: var(--pl-warning-text);
    }

    p {
      margin: 0;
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
