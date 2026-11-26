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
import { ErrorStateMatcher } from '@angular/material/core';
import { MatError, MatFormField, MatHint, MatLabel } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { MatOption, MatSelect } from '@angular/material/select';
import { Router } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ForecastInputOptionsStore } from '../../application/forecasts/forecast-input-options.store';
import { ForecastFormStore } from '../../application/forecasts/forecast-form.store';
import { ProjectContextStore } from '../../application/projects/project-context.store';
import { ErrorStateComponent } from '../shared/error-state/error-state.component';
import { describeFieldError } from '../shared/error-message';
import { TagInputComponent } from './tag-input/tag-input.component';

/** `/forecast`: the description of a new issue, and the button that asks for its forecast. */
@Component({
  selector: 'app-forecast-form-page',
  imports: [
    ErrorStateComponent,
    FormsModule,
    MatButton,
    MatCard,
    MatError,
    MatFormField,
    MatHint,
    MatIcon,
    MatInput,
    MatLabel,
    MatOption,
    MatProgressSpinner,
    MatSelect,
    TagInputComponent,
    TranslocoPipe,
  ],
  providers: [ForecastFormStore],
  templateUrl: './forecast-form.page.html',
  styleUrl: './forecast-form.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ForecastFormPage {
  private readonly router = inject(Router);
  private readonly transloco = inject(TranslocoService);
  private readonly projects = inject(ProjectContextStore);
  private readonly optionsStore = inject(ForecastInputOptionsStore);
  protected readonly form = inject(ForecastFormStore);

  protected readonly options = this.optionsStore.options;
  protected readonly optionsError = computed(() =>
    this.optionsStore.status() === 'error' ? this.optionsStore.error() : null,
  );

  protected readonly issueTypes = computed(() => this.options()?.types ?? []);
  protected readonly componentSuggestions = computed(
    () => this.options()?.components.map((item) => item.name) ?? [],
  );
  protected readonly labelSuggestions = computed(
    () => this.options()?.labels.map((item) => item.name) ?? [],
  );

  /** The chosen type has too little history: the form says so before the forecast is refused. */
  protected readonly typeThin = computed(() => {
    const chosen = this.form.issueType();
    return (
      chosen !== null &&
      this.issueTypes().some((item) => item.name === chosen && !item.forecastable)
    );
  });

  /** Every control is an `ngModel` outside the form group: Material shows a control's errors only when it has a NgControl. */
  protected readonly standalone = { standalone: true };

  private readonly matchers = new Map<string, ErrorStateMatcher>();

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

  protected fieldMessages(field: string): readonly string[] {
    const codes = this.form.fieldErrors()[field] ?? [];
    return codes.map((code) => describeFieldError(this.transloco, code));
  }

  /** Makes a Material control look invalid while the store holds errors for the field. */
  protected matcher(field: string): ErrorStateMatcher {
    let matcher = this.matchers.get(field);
    if (matcher === undefined) {
      matcher = { isErrorState: () => (this.form.fieldErrors()[field] ?? []).length > 0 };
      this.matchers.set(field, matcher);
    }
    return matcher;
  }

  protected hintText(key: string): string {
    return this.transloco.translate(key);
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
