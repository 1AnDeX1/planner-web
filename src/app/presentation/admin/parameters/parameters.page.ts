import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  untracked,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  ForecastParametersStore,
  ParameterRow,
} from '../../../application/admin/forecast-parameters.store';
import { ParameterValue } from '../../../domain/admin/forecast-parameters';
import { formatNumber } from '../../../domain/common/number-format';
import { describeError, describeFieldError, translateIfKnown } from '../../shared/error-message';
import { ErrorStateComponent } from '../../shared/error-state/error-state.component';
import { PageHeaderComponent } from '../../shared/page-header/page-header.component';
import { TermTooltipComponent } from '../../shared/term-tooltip/term-tooltip.component';
import { HasUnsavedChanges } from '../../shared/unsaved-changes.guard';
import { followActiveProject, projectNameOf, routeProjectId } from '../project-route';

/**
 * `/admin/projects/:projectId/parameters`: the forecast parameters of one project. The page
 * shows what the server answers and the codes it reports beside the parameter; it does not check
 * the relations between parameters (a lower threshold below the higher one, ...): that is the
 * server's job.
 */
@Component({
  selector: 'app-parameters-page',
  imports: [
    ErrorStateComponent,
    MatButton,
    MatFormField,
    MatIcon,
    MatInput,
    MatProgressSpinner,
    PageHeaderComponent,
    TermTooltipComponent,
    TranslocoPipe,
  ],
  providers: [ForecastParametersStore],
  templateUrl: './parameters.page.html',
  styleUrl: './parameters.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ParametersPage implements HasUnsavedChanges {
  private readonly transloco = inject(TranslocoService);
  protected readonly store = inject(ForecastParametersStore);
  private readonly projectId = routeProjectId();
  protected readonly projectName = projectNameOf(this.projectId);

  constructor() {
    effect(() => {
      this.projectId();
      untracked(() => this.load());
    });
    followActiveProject(this.projectId);
  }

  /** The engine as people name it; an engine the interface does not know is shown as the server names it. */
  protected readonly engineName = computed(() => {
    const engine = this.store.engine();
    return engine === null
      ? ''
      : (translateIfKnown(this.transloco, `parameters.engineName.${engine}`) ?? engine);
  });

  /** A problem of the save that is not beside a parameter (the network, a conflict, an unknown key). */
  protected readonly saveMessage = computed(() => {
    const error = this.store.saveError();
    if (error === null) {
      return null;
    }
    return Object.keys(error.fieldErrors).length > 0
      ? this.transloco.translate('parameters.problem')
      : describeError(this.transloco, error).text;
  });

  protected readonly generalMessages = computed(() =>
    this.store.generalCodes().map((code) => describeFieldError(this.transloco, code)),
  );

  hasUnsavedChanges(): boolean {
    return this.store.dirty();
  }

  protected load(): void {
    const id = this.projectId();
    if (id !== null) {
      void this.store.load(id);
    }
  }

  protected title(key: string): string {
    return translateIfKnown(this.transloco, `parameters.item.${key}.title`) ?? key;
  }

  protected hint(key: string): string | null {
    return translateIfKnown(this.transloco, `parameters.item.${key}.hint`);
  }

  protected isKnown(key: string): boolean {
    return translateIfKnown(this.transloco, `parameters.item.${key}.title`) !== null;
  }

  protected defaultText(value: ParameterValue | undefined): string {
    if (value === undefined) {
      return '';
    }
    return this.transloco.translate('parameters.defaultValue', {
      value: value === null ? this.transloco.translate('parameters.noDecay') : formatNumber(value),
    });
  }

  protected errorText(code: string): string {
    return describeFieldError(this.transloco, code);
  }

  /** The native `min` attribute: only for an inclusive lower bound (an exclusive one is text). */
  protected minAttr(row: ParameterRow): number | null {
    const bounds = row.bounds;
    return bounds !== undefined && !bounds.minExclusive ? bounds.min : null;
  }

  /** The native `max` attribute: only for an inclusive upper bound. */
  protected maxAttr(row: ParameterRow): number | null {
    const bounds = row.bounds;
    return bounds !== undefined && !bounds.maxExclusive ? bounds.max : null;
  }

  /**
   * The limits an inclusive `min`/`max` attribute cannot say: an exclusive end ("more than N"),
   * and the two cross-field rules named by another parameter. Hints only: the server decides.
   */
  protected boundHints(row: ParameterRow): readonly string[] {
    const bounds = row.bounds;
    if (bounds === undefined) {
      return [];
    }
    const hints: string[] = [];
    if (bounds.minExclusive) {
      hints.push(
        this.transloco.translate('parameters.bounds.moreThan', { value: formatNumber(bounds.min) }),
      );
    }
    if (bounds.maxExclusive) {
      hints.push(
        this.transloco.translate('parameters.bounds.lessThan', { value: formatNumber(bounds.max) }),
      );
    }
    if (bounds.mustBeLessThan !== null) {
      hints.push(
        this.transloco.translate('parameters.bounds.mustBeLessThan', {
          name: this.title(bounds.mustBeLessThan),
        }),
      );
    }
    if (bounds.mustNotExceed !== null) {
      hints.push(
        this.transloco.translate('parameters.bounds.mustNotExceed', {
          name: this.title(bounds.mustNotExceed),
        }),
      );
    }
    return hints;
  }

  /** A number field gives '' when it is empty and when what is typed is not a number. */
  protected edit(key: string, input: HTMLInputElement): void {
    if (input.validity.badInput) {
      return;
    }
    const text = input.value.trim();
    this.store.setValue(key, text === '' ? null : Number(text));
  }

  protected save(): void {
    void this.store.save();
  }
}
