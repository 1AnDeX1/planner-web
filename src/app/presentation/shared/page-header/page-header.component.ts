import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** The title of a page and, under it, a line of context (such as the project name). Texts are already translated. */
@Component({
  selector: 'app-page-header',
  template: `
    <header>
      <h1>{{ title() }}</h1>
      @if (subtitle(); as text) {
        <p class="subtitle">{{ text }}</p>
      }
    </header>
  `,
  styles: `
    :host {
      display: block;
      margin-bottom: 24px;
    }

    h1 {
      margin: 0;
      font: var(--mat-sys-headline-medium);
    }

    .subtitle {
      margin: 4px 0 0;
      color: var(--mat-sys-on-surface-variant);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PageHeaderComponent {
  readonly title = input.required<string>();
  readonly subtitle = input<string | null>(null);
}
