import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** The title of a page and, under it, a line of context (such as the project name). Texts are already translated. */
@Component({
  selector: 'app-page-header',
  template: `
    <header>
      <div class="titles">
        <h1>{{ title() }}</h1>
        @if (subtitle(); as text) {
          <p class="subtitle">{{ text }}</p>
        }
      </div>
      <div class="actions"><ng-content /></div>
    </header>
  `,
  styles: `
    :host {
      display: block;
      margin-bottom: 24px;
    }

    header {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      gap: 12px 16px;
    }

    .titles {
      flex: 1;
      min-width: 0;
    }

    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
    }

    .actions:empty {
      display: none;
    }

    h1 {
      margin: 0;
      font: var(--mat-sys-headline-medium);
    }

    .subtitle {
      margin: 4px 0 0;
      color: var(--pl-text-muted);
      font-size: 15px;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PageHeaderComponent {
  readonly title = input.required<string>();
  readonly subtitle = input<string | null>(null);
}
