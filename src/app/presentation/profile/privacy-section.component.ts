import { ChangeDetectionStrategy, Component } from '@angular/core';
import { MatCard } from '@angular/material/card';
import { TranslocoPipe } from '@jsverse/transloco';

/** The items of "What the system keeps about you", in the order they are shown (texts: `profile.privacy.items.*`). */
export const PRIVACY_ITEMS = [
  'forecasts',
  'actual',
  'trackerIssue',
  'concepts',
  'account',
  'search',
  'accuracy',
  'journal',
] as const;

/**
 * What the system keeps about the user, in plain words: what, what for, who sees it, for how long.
 * The text follows contract/docs/privacy.md and lives in uk.json (`profile.privacy.*`).
 */
@Component({
  selector: 'app-privacy-section',
  imports: [MatCard, TranslocoPipe],
  template: `
    <mat-card appearance="outlined" class="section">
      <h2 class="title">{{ 'profile.privacy.title' | transloco }}</h2>
      <p class="muted">{{ 'profile.privacy.intro' | transloco }}</p>
      <ul class="items">
        @for (item of items; track item) {
          <li class="item" [attr.data-item]="item">
            <h3>{{ key(item, 'title') | transloco }}</h3>
            <dl>
              <dt>{{ 'profile.privacy.what' | transloco }}</dt>
              <dd>{{ key(item, 'what') | transloco }}</dd>
              <dt>{{ 'profile.privacy.why' | transloco }}</dt>
              <dd>{{ key(item, 'why') | transloco }}</dd>
              <dt>{{ 'profile.privacy.who' | transloco }}</dt>
              <dd>{{ key(item, 'who') | transloco }}</dd>
              <dt>{{ 'profile.privacy.keep' | transloco }}</dt>
              <dd>{{ key(item, 'keep') | transloco }}</dd>
            </dl>
          </li>
        }
      </ul>
      <p class="muted">{{ 'profile.privacy.note' | transloco }}</p>
    </mat-card>
  `,
  styles: `
    :host {
      display: block;
    }

    .section {
      padding: 16px 24px 24px;
    }

    .title {
      margin: 0 0 8px;
      font: var(--mat-sys-title-large);
    }

    .muted {
      margin: 0 0 12px;
      color: var(--mat-sys-on-surface-variant);
    }

    .items {
      display: flex;
      flex-direction: column;
      gap: 16px;
      margin: 0 0 12px;
      padding: 0;
      list-style: none;
    }

    h3 {
      margin: 0 0 8px;
      font: var(--mat-sys-title-medium);
    }

    dl {
      display: grid;
      grid-template-columns: max-content 1fr;
      gap: 4px 24px;
      margin: 0;
    }

    dt {
      color: var(--mat-sys-on-surface-variant);
    }

    dd {
      margin: 0;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PrivacySectionComponent {
  protected readonly items = PRIVACY_ITEMS;

  /** The translation key of one part of an item (built here so the keys stay checkable). */
  protected key(item: string, part: string): string {
    return `profile.privacy.items.${item}.${part}`;
  }
}
