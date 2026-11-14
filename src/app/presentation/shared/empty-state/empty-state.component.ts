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
      color: var(--mat-sys-on-surface-variant);
    }

    .empty-state mat-icon {
      width: 48px;
      height: 48px;
      font-size: 48px;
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
