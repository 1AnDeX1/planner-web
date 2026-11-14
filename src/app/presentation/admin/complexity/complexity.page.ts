import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  untracked,
} from '@angular/core';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { MatOption, MatSelect } from '@angular/material/select';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ComplexityStore } from '../../../application/admin/complexity.store';
import { COMPLEXITY_LEVELS, RuleDraft } from '../../../domain/admin/complexity-mapping';
import { formatDate } from '../../../domain/common/date-format';
import { describeError, describeFieldError } from '../../shared/error-message';
import { ErrorStateComponent } from '../../shared/error-state/error-state.component';
import { PageHeaderComponent } from '../../shared/page-header/page-header.component';
import { HasUnsavedChanges } from '../../shared/unsaved-changes.guard';
import { followActiveProject, projectNameOf, routeProjectId } from '../project-route';

/** `/admin/projects/:projectId/complexity`: story points → complexity level of one project. */
@Component({
  selector: 'app-complexity-page',
  imports: [
    ErrorStateComponent,
    MatButton,
    MatFormField,
    MatIcon,
    MatIconButton,
    MatInput,
    MatOption,
    MatProgressSpinner,
    MatSelect,
    PageHeaderComponent,
    TranslocoPipe,
  ],
  providers: [ComplexityStore],
  templateUrl: './complexity.page.html',
  styleUrl: './complexity.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ComplexityPage implements HasUnsavedChanges {
  private readonly transloco = inject(TranslocoService);
  protected readonly store = inject(ComplexityStore);
  private readonly projectId = routeProjectId();
  protected readonly projectName = projectNameOf(this.projectId);

  protected readonly levels = COMPLEXITY_LEVELS;

  protected readonly builtAt = computed(() => {
    const builtAt = this.store.saved()?.builtAt ?? null;
    return builtAt === null ? null : formatDate(builtAt);
  });

  /** The codes the server put on the field `rules`, as text. */
  protected readonly serverMessages = computed(() =>
    this.store.serverCodes().map((code) => describeFieldError(this.transloco, code)),
  );

  /** A failure of the save that is not a field error (the network, a conflict). */
  protected readonly saveMessage = computed(() => {
    const error = this.store.saveError();
    return error === null || Object.keys(error.fieldErrors).length > 0
      ? null
      : describeError(this.transloco, error).text;
  });

  constructor() {
    effect(() => {
      this.projectId();
      untracked(() => this.load());
    });
    followActiveProject(this.projectId);
  }

  hasUnsavedChanges(): boolean {
    return this.store.dirty();
  }

  protected load(): void {
    const id = this.projectId();
    if (id !== null) {
      void this.store.load(id);
    }
  }

  protected problemText(row: RuleDraft): string | null {
    const problem = this.store.problems().get(row.key);
    return problem === undefined ? null : this.transloco.translate(`complexity.problem.${problem}`);
  }

  /** '' is a missing number; a text that is not a number never reaches here (the field gives ''). */
  protected number(input: HTMLInputElement): number | null {
    if (input.validity.badInput || input.value.trim() === '') {
      return null;
    }
    const value = Number(input.value);
    return Number.isFinite(value) ? value : null;
  }

  protected save(): void {
    void this.store.save();
  }
}
