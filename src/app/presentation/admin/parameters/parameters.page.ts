import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  untracked,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { MatButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatInput } from '@angular/material/input';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  ForecastParametersStore,
  ParameterRow,
} from '../../../application/admin/forecast-parameters.store';
import { ParameterValue } from '../../../domain/admin/forecast-parameters';
import { TextMode } from '../../../domain/forecasts/forecast';
import { formatNumber } from '../../../domain/common/number-format';
import { ConfirmDialog } from '../../shared/confirm-dialog/confirm-dialog.component';
import { describeError, describeFieldError, translateIfKnown } from '../../shared/error-message';
import { ErrorStateComponent } from '../../shared/error-state/error-state.component';
import { PageHeaderComponent } from '../../shared/page-header/page-header.component';
import { HasUnsavedChanges } from '../../shared/unsaved-changes.guard';
import { followActiveProject, projectNameOf, routeProjectId } from '../project-route';
import { SkeletonComponent } from '../../shared/skeleton/skeleton.component';

/**
 * `/admin/projects/:projectId/parameters`: the forecast parameters of one project. The page
 * shows what the server answers and the codes it reports beside the parameter; it does not check
 * the relations between parameters (a lower threshold below the higher one, ...): that is the
 * server's job.
 */
@Component({
  selector: 'app-parameters-page',
  imports: [
    SkeletonComponent,
    ErrorStateComponent,
    MatButton,
    MatFormField,
    MatExpansionModule,
    MatIcon,
    MatInput,
    NgTemplateOutlet,
    PageHeaderComponent,
    TranslocoPipe,
  ],
  providers: [ForecastParametersStore],
  templateUrl: './parameters.page.html',
  styleUrl: './parameters.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ParametersPage implements HasUnsavedChanges {
  private readonly transloco = inject(TranslocoService);
  private readonly confirmDialog = inject(ConfirmDialog);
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
    return value === undefined
      ? ''
      : this.transloco.translate('parameters.defaultValue', { value: formatNumber(value) });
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
   * and the cross-field rule named by another parameter. Hints only: the server decides.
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
    return hints;
  }

  /** A number field gives '' when it is empty and when what is typed is not a number. */
  protected edit(key: string, input: HTMLInputElement): void {
    if (input.validity.badInput) {
      return;
    }
    const text = input.value.trim();
    if (text !== '') {
      this.store.setValue(key, Number(text));
    }
  }

  protected save(): void {
    void this.store.save();
  }

  protected readonly modes: readonly TextMode[] = ['words', 'claude'];

  /** The sum of the three weights, as people read it; the server wants it to be 1. */
  protected weightSumText(): string | null {
    const sum = this.store.weightSum();
    return sum === null ? null : formatNumber(sum);
  }

  protected modeName(mode: TextMode): string {
    return this.transloco.translate(`parameters.text.mode.${mode}`);
  }

  protected canUse(mode: TextMode): boolean {
    return this.store.availableTextModes().includes(mode);
  }

  /** The error of a refused switch (for example no key on the server), as text. */
  protected readonly modeMessage = computed(() => {
    const error = this.store.modeError();
    return error === null ? null : describeError(this.transloco, error).text;
  });

  /** `claude` sends the texts of issues to a third party, so it is switched on only after a yes. */
  protected async chooseMode(mode: TextMode): Promise<void> {
    if (mode === this.store.textMode() || this.store.savingMode()) {
      return;
    }
    if (mode === 'claude') {
      const confirmed = await this.confirmDialog.confirm({
        titleKey: 'parameters.text.confirm.title',
        messageKey: 'parameters.text.confirm.message',
        confirmKey: 'parameters.text.confirm.yes',
      });
      if (!confirmed) {
        return;
      }
    }
    await this.store.setTextMode(mode);
  }
}
