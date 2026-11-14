import { Injectable, computed, inject, signal } from '@angular/core';
import {
  ComplexityMapping,
  RuleDraft,
  addRule,
  draftFromRules,
  isDirty,
  removeRule,
  ruleProblems,
  rulesOf,
  setRule,
} from '../../domain/admin/complexity-mapping';
import { AppError, asAppError } from '../../domain/common/app-error';
import { LoadStatus } from '../common/load-status';
import { Outcome } from '../common/outcome';
import { ComplexityPort } from './complexity.port';

const CONFLICT = 'common.concurrency_conflict';

/** The mapping of story points to complexity of one project and the rows being edited. */
@Injectable()
export class ComplexityStore {
  private readonly port = inject(ComplexityPort);
  private requestCounter = 0;
  private projectId: string | null = null;

  private readonly statusState = signal<LoadStatus>('idle');
  private readonly errorState = signal<AppError | null>(null);
  private readonly savedState = signal<ComplexityMapping | null>(null);
  private readonly draftState = signal<readonly RuleDraft[]>([]);
  private readonly savingState = signal(false);
  private readonly saveErrorState = signal<AppError | null>(null);
  private readonly serverCodesState = signal<readonly string[]>([]);
  private readonly savedOnceState = signal(false);

  readonly status = this.statusState.asReadonly();
  readonly error = this.errorState.asReadonly();
  readonly saved = this.savedState.asReadonly();
  readonly draft = this.draftState.asReadonly();
  readonly saving = this.savingState.asReadonly();
  /** A save failed (a field error is in `serverCodes` as well). */
  readonly saveError = this.saveErrorState.asReadonly();
  /** Codes the server put on the field `rules` (all the problems of the rules come there). */
  readonly serverCodes = this.serverCodesState.asReadonly();
  readonly savedOnce = this.savedOnceState.asReadonly();

  readonly dirty = computed(() => {
    const saved = this.savedState();
    return saved !== null && isDirty(saved.rules, this.draftState());
  });

  /** What is wrong with each row, by the key of the row. */
  readonly problems = computed(() => ruleProblems(this.draftState()));

  /** At least one rule is needed: complexity cannot be switched off. */
  readonly empty = computed(() => this.draftState().length === 0);

  readonly valid = computed(() => !this.empty() && this.problems().size === 0);

  async load(projectId: string): Promise<void> {
    const requestId = ++this.requestCounter;
    this.projectId = projectId;
    this.statusState.set('loading');
    this.errorState.set(null);
    this.saveErrorState.set(null);
    this.serverCodesState.set([]);
    this.savedOnceState.set(false);
    try {
      const mapping = await this.port.get(projectId);
      if (requestId !== this.requestCounter) {
        return;
      }
      this.apply(mapping);
      this.statusState.set('ready');
    } catch (error) {
      if (requestId !== this.requestCounter) {
        return;
      }
      this.errorState.set(asAppError(error));
      this.statusState.set('error');
    }
  }

  addRow(): void {
    this.edit(addRule(this.draftState()));
  }

  removeRow(key: number): void {
    this.edit(removeRule(this.draftState(), key));
  }

  setRow(key: number, patch: Partial<Pick<RuleDraft, 'from' | 'to' | 'level'>>): void {
    this.edit(setRule(this.draftState(), key, patch));
  }

  /** Throws away the edits. */
  reset(): void {
    const saved = this.savedState();
    this.draftState.set(saved === null ? [] : draftFromRules(saved.rules));
    this.serverCodesState.set([]);
    this.saveErrorState.set(null);
  }

  /**
   * Saves the rules. When someone changed the mapping in the meantime (a conflict) the page is
   * loaded again, so the user sees what is stored now, and the conflict is reported.
   */
  async save(): Promise<Outcome<null>> {
    const projectId = this.projectId;
    const rules = rulesOf(this.draftState());
    if (projectId === null || rules === null || !this.valid()) {
      return { ok: false, error: asAppError(null) };
    }
    this.savingState.set(true);
    this.saveErrorState.set(null);
    try {
      const mapping = await this.port.save(projectId, rules);
      this.apply(mapping);
      this.serverCodesState.set([]);
      this.savedOnceState.set(true);
      return { ok: true, value: null };
    } catch (error) {
      const appError = asAppError(error);
      if (appError.code === CONFLICT) {
        await this.load(projectId);
      }
      this.serverCodesState.set(appError.fieldErrors['rules'] ?? []);
      this.saveErrorState.set(appError);
      return { ok: false, error: appError };
    } finally {
      this.savingState.set(false);
    }
  }

  private edit(draft: readonly RuleDraft[]): void {
    this.draftState.set(draft);
    this.serverCodesState.set([]);
    this.saveErrorState.set(null);
  }

  private apply(mapping: ComplexityMapping): void {
    this.savedState.set(mapping);
    this.draftState.set(draftFromRules(mapping.rules));
  }
}
