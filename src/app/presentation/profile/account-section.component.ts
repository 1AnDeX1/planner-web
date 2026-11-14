import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatButtonToggle, MatButtonToggleGroup } from '@angular/material/button-toggle';
import { MatCard } from '@angular/material/card';
import { TranslocoPipe } from '@jsverse/transloco';
import { SessionStore } from '../../application/auth/session.store';
import { UnitPreferenceStore } from '../../application/forecasts/unit-preference.store';
import { ThemeService } from '../../application/theme/theme.service';
import { DurationUnit } from '../../domain/common/duration';
import { ThemeMode } from '../../domain/common/theme-mode';

/**
 * The signed-in user (the API gives a name and nothing else, no e-mail) and the two preferences
 * kept in the browser: the theme and the unit of durations.
 */
@Component({
  selector: 'app-account-section',
  imports: [MatButtonToggle, MatButtonToggleGroup, MatCard, TranslocoPipe],
  template: `
    <mat-card appearance="outlined" class="section">
      <h2 class="title">{{ 'profile.account.title' | transloco }}</h2>
      <dl class="facts">
        <dt>{{ 'profile.account.name' | transloco }}</dt>
        <dd class="name">{{ name() }}</dd>
        <dt>{{ 'profile.account.theme' | transloco }}</dt>
        <dd>
          <mat-button-toggle-group
            [value]="theme.mode()"
            [aria-label]="'profile.account.theme' | transloco"
            (change)="setTheme($event.value)"
          >
            @for (mode of modes; track mode) {
              <mat-button-toggle [value]="mode">{{
                'shell.theme.' + mode | transloco
              }}</mat-button-toggle>
            }
          </mat-button-toggle-group>
        </dd>
        <dt>{{ 'profile.account.units' | transloco }}</dt>
        <dd>
          <mat-button-toggle-group
            [value]="units.unit()"
            [aria-label]="'units.toggle.label' | transloco"
            (change)="setUnit($event.value)"
          >
            <mat-button-toggle value="hours">{{
              'units.toggle.hours' | transloco
            }}</mat-button-toggle>
            <mat-button-toggle value="days">{{
              'units.toggle.days' | transloco
            }}</mat-button-toggle>
          </mat-button-toggle-group>
        </dd>
      </dl>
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
      margin: 0 0 16px;
      font: var(--mat-sys-title-large);
    }

    .facts {
      display: grid;
      grid-template-columns: max-content 1fr;
      gap: 12px 24px;
      align-items: center;
      margin: 0;
    }

    .facts dt {
      color: var(--mat-sys-on-surface-variant);
    }

    .facts dd {
      margin: 0;
    }

    .name {
      overflow-wrap: anywhere;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccountSectionComponent {
  private readonly session = inject(SessionStore);
  protected readonly theme = inject(ThemeService);
  protected readonly units = inject(UnitPreferenceStore);

  protected readonly modes: readonly ThemeMode[] = ['system', 'light', 'dark'];
  protected readonly name = computed(() => this.session.user()?.displayName ?? '');

  protected setTheme(mode: ThemeMode): void {
    this.theme.setMode(mode);
  }

  protected setUnit(unit: DurationUnit): void {
    this.units.setUnit(unit);
  }
}
