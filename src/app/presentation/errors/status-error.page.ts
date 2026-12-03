import { Location } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';

/** Texts a navigation may ask for through its `state.messageKey` (nothing else is accepted). */
export const FORECAST_NOT_FOUND_MESSAGE_KEY = 'errorPages.forecastNotFound.message';
export const PLAN_NOT_FOUND_MESSAGE_KEY = 'errorPages.planNotFound.message';
const STATE_MESSAGE_KEYS: readonly string[] = [
  FORECAST_NOT_FOUND_MESSAGE_KEY,
  PLAN_NOT_FOUND_MESSAGE_KEY,
];

/** `/403` ("No access") and `/404` ("Not found"): the texts come from the route data. */
@Component({
  selector: 'app-status-error-page',
  imports: [MatButton, MatIcon, RouterLink, TranslocoPipe],
  template: `
    <main class="status-error">
      <mat-icon fontSet="material-symbols-outlined" aria-hidden="true">{{ icon }}</mat-icon>
      <h1>{{ titleKey | transloco }}</h1>
      <p>{{ messageKey | transloco }}</p>
      <a mat-flat-button routerLink="/">{{ 'errorPages.home' | transloco }}</a>
    </main>
  `,
  styles: `
    // The margins of the card stay inside the page, so the page is no taller than the window.
    :host {
      display: flow-root;
    }

    .status-error {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 16px;
      max-width: 480px;
      margin: 96px auto;
      padding: 40px 28px;
      border: 1px solid var(--pl-border);
      border-radius: var(--pl-radius-card);
      background: var(--pl-surface);
      box-shadow: var(--pl-halo);
      text-align: center;
    }

    @media (max-width: 543px) {
      .status-error {
        margin: 48px 16px;
      }
    }

    mat-icon {
      width: 64px;
      height: 64px;
      font-size: 64px;
      color: var(--mat-sys-on-surface-variant);
    }

    h1 {
      margin: 0;
      font: var(--mat-sys-headline-medium);
    }

    p {
      margin: 0;
      color: var(--mat-sys-on-surface-variant);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StatusErrorPage {
  protected readonly titleKey: string;
  protected readonly messageKey: string;
  protected readonly icon: string;

  constructor() {
    const data = inject(ActivatedRoute).snapshot.data;
    const state: unknown = inject(Location).getState();
    const stateKey =
      typeof state === 'object' && state !== null
        ? (state as Record<string, unknown>)['messageKey']
        : undefined;
    this.titleKey =
      typeof data['titleKey'] === 'string' ? data['titleKey'] : 'errorPages.notFound.title';
    // A page that sends the user here may pick a more specific text, but only from this list.
    this.messageKey =
      typeof stateKey === 'string' && STATE_MESSAGE_KEYS.includes(stateKey)
        ? stateKey
        : typeof data['messageKey'] === 'string'
          ? data['messageKey']
          : 'errorPages.notFound.message';
    this.icon = typeof data['icon'] === 'string' ? data['icon'] : 'search_off';
  }
}
