import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ErrorStateMatcher } from '@angular/material/core';
import { MatError, MatFormField, MatHint, MatLabel } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ForecastFormStore } from '../../../application/forecasts/forecast-form.store';
import { ForecastInputOptionsStore } from '../../../application/forecasts/forecast-input-options.store';
import { TagInputComponent } from '../../forecast/tag-input/tag-input.component';
import { describeFieldError } from '../error-message';

/**
 * The fields that describe a new issue, shared by the "new forecast" page and the "new task" dialog
 * of a sprint plan. The host provides `ForecastFormStore`, loads the options of the project, and
 * owns the `<form>`, the submit button and the errors that are not about a field.
 */
@Component({
  selector: 'app-forecast-fields',
  imports: [
    FormsModule,
    MatError,
    MatFormField,
    MatHint,
    MatIcon,
    MatInput,
    MatLabel,
    MatOption,
    MatSelect,
    TagInputComponent,
    TranslocoPipe,
  ],
  templateUrl: './forecast-fields.component.html',
  styleUrl: './forecast-fields.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ForecastFieldsComponent {
  private readonly transloco = inject(TranslocoService);
  private readonly options = inject(ForecastInputOptionsStore).options;
  protected readonly form = inject(ForecastFormStore);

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
}
