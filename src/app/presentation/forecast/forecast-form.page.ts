import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatCard } from '@angular/material/card';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { Router } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ForecastInputOptionsStore } from '../../application/forecasts/forecast-input-options.store';
import { ForecastFormStore } from '../../application/forecasts/forecast-form.store';
import { ProjectContextStore } from '../../application/projects/project-context.store';
import { ConfidentToggleComponent } from '../shared/confident-toggle/confident-toggle.component';
import { ErrorStateComponent } from '../shared/error-state/error-state.component';
import { ForecastFieldsComponent } from '../shared/forecast-fields/forecast-fields.component';

/** `/forecast`: the description of a new issue, and the button that asks for its forecast. */
@Component({
  selector: 'app-forecast-form-page',
  imports: [
    ConfidentToggleComponent,
    ErrorStateComponent,
    ForecastFieldsComponent,
    FormsModule,
    MatButton,
    MatCard,
    MatProgressSpinner,
    TranslocoPipe,
  ],
  providers: [ForecastFormStore],
  templateUrl: './forecast-form.page.html',
  styleUrl: './forecast-form.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ForecastFormPage {
  private readonly router = inject(Router);
  private readonly projects = inject(ProjectContextStore);
  private readonly optionsStore = inject(ForecastInputOptionsStore);
  protected readonly form = inject(ForecastFormStore);

  protected readonly optionsError = computed(() =>
    this.optionsStore.status() === 'error' ? this.optionsStore.error() : null,
  );

  constructor() {
    // Types and suggestions belong to the active project; a type chosen in another project
    // does not apply.
    effect(() => {
      const projectId = this.projects.activeProjectId();
      untracked(() => {
        this.form.clearIssueType();
        if (projectId !== null) {
          void this.optionsStore.load(projectId);
        }
      });
    });
  }

  protected reloadOptions(): void {
    const projectId = this.projects.activeProjectId();
    if (projectId !== null) {
      void this.optionsStore.load(projectId);
    }
  }

  protected async submit(): Promise<void> {
    const projectId = this.projects.activeProjectId();
    if (projectId === null) {
      return;
    }
    const forecast = await this.form.submit(projectId);
    if (forecast !== null) {
      await this.router.navigate(['/forecasts', forecast.id]);
    }
  }
}
