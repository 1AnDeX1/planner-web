import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MatIcon } from '@angular/material/icon';

/** A friendly "nothing here" block; the call to action (a button) is projected as content. */
@Component({
  selector: 'app-empty-state',
  imports: [MatIcon],
  template: `
    <div class="empty-state">
      <mat-icon fontSet="material-symbols-outlined" aria-hidden="true">{{ icon() }}</mat-icon>
      <p class="message">{{ message() }}</p>
      <ng-content />
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .empty-state {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 16px;
      padding: 48px 16px;
      text-align: center;
      color: var(--pl-text-muted);
    }

    .empty-state mat-icon {
      box-sizing: content-box;
      width: 40px;
      height: 40px;
      padding: 16px;
      border-radius: var(--pl-radius-pill);
      background: var(--pl-surface-soft);
      color: var(--pl-primary);
      font-size: 40px;
    }

    .message {
      margin: 0;
      max-width: 480px;
      font: var(--mat-sys-body-large);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EmptyStateComponent {
  readonly icon = input('inbox');
  /** Already translated text. */
  readonly message = input.required<string>();
}
