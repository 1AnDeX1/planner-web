import { COMMA, ENTER } from '@angular/cdk/keycodes';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  model,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ErrorStateMatcher } from '@angular/material/core';
import { MatAutocomplete, MatAutocompleteTrigger, MatOption } from '@angular/material/autocomplete';
import {
  MatChipGrid,
  MatChipInput,
  MatChipInputEvent,
  MatChipRemove,
  MatChipRow,
} from '@angular/material/chips';
import { MatError, MatFormField, MatLabel } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { TranslocoService } from '@jsverse/transloco';

const MAX_SUGGESTIONS = 50;

/**
 * A list of free-text values (components, labels) typed as chips, with suggestions from the
 * project's history. Any value may be typed; Enter or a comma adds it.
 */
@Component({
  selector: 'app-tag-input',
  imports: [
    FormsModule,
    MatAutocomplete,
    MatAutocompleteTrigger,
    MatChipGrid,
    MatChipInput,
    MatChipRemove,
    MatChipRow,
    MatError,
    MatFormField,
    MatIcon,
    MatLabel,
    MatOption,
  ],
  templateUrl: './tag-input.component.html',
  styleUrl: './tag-input.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TagInputComponent {
  private readonly transloco = inject(TranslocoService);
  private readonly inputElement = viewChild.required<ElementRef<HTMLInputElement>>('textInput');

  /** Already translated label of the field. */
  readonly label = input.required<string>();
  readonly values = model<readonly string[]>([]);
  readonly suggestions = input<readonly string[]>([]);
  /** Already translated error messages; any makes the field look invalid. */
  readonly errors = input<readonly string[]>([]);

  /** The grid needs an `NgControl` to show its errors; its value is not used (the chips are drawn from `values`). */
  protected readonly standalone = { standalone: true };
  protected readonly separators = [ENTER, COMMA];
  protected readonly query = signal('');

  protected readonly errorMatcher: ErrorStateMatcher = {
    isErrorState: () => this.errors().length > 0,
  };

  protected readonly filtered = computed(() => {
    const needle = this.query().trim().toLowerCase();
    const chosen = new Set(this.values());
    return this.suggestions()
      .filter((item) => !chosen.has(item) && item.toLowerCase().includes(needle))
      .slice(0, MAX_SUGGESTIONS);
  });

  protected removeLabel(value: string): string {
    return this.transloco.translate('forecast.form.removeValue', { value });
  }

  protected onInput(event: Event): void {
    const target = event.target;
    if (target instanceof HTMLInputElement) {
      this.query.set(target.value);
    }
  }

  protected addTyped(event: MatChipInputEvent): void {
    this.add(event.value);
    event.chipInput.clear();
    this.query.set('');
  }

  protected addSuggested(value: string): void {
    this.add(value);
    this.inputElement().nativeElement.value = '';
    this.query.set('');
  }

  protected remove(value: string): void {
    this.values.update((current) => current.filter((item) => item !== value));
  }

  private add(text: string): void {
    const value = text.trim();
    if (value.length > 0 && !this.values().includes(value)) {
      this.values.update((current) => [...current, value]);
    }
  }
}
