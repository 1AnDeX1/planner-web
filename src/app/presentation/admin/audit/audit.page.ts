import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  untracked,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { MatOption, MatSelect } from '@angular/material/select';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { AuditStore } from '../../../application/admin/audit.store';
import {
  AUDIT_ACTIONS,
  AuditEntry,
  DetailLine,
  NO_AUDIT_FILTERS,
  renderableDetails,
} from '../../../domain/admin/audit';
import { formatDateTime } from '../../../domain/common/date-format';
import { formatNumber } from '../../../domain/common/number-format';
import { EmptyStateComponent } from '../../shared/empty-state/empty-state.component';
import { ErrorStateComponent } from '../../shared/error-state/error-state.component';
import { PageHeaderComponent } from '../../shared/page-header/page-header.component';
import { followActiveProject, projectNameOf, routeProjectId } from '../project-route';

interface AuditRowView {
  readonly id: number;
  readonly time: string;
  readonly actor: string;
  readonly action: string;
  readonly target: string;
  /** Plain text lines: what the white list of the action allows, nothing else. */
  readonly details: readonly string[];
}

/** The filter value of "all actions" (a select option cannot have `null` as a value). */
const ALL = '';

/**
 * `/admin/projects/:projectId/audit`: the administrative actions of one project. The details of an
 * entry come only through `renderableDetails` (a white list) and are printed as text, never as HTML.
 */
@Component({
  selector: 'app-audit-page',
  imports: [
    EmptyStateComponent,
    ErrorStateComponent,
    MatButton,
    MatFormField,
    MatInput,
    MatLabel,
    MatOption,
    MatProgressSpinner,
    MatSelect,
    PageHeaderComponent,
    TranslocoPipe,
  ],
  providers: [AuditStore],
  templateUrl: './audit.page.html',
  styleUrl: './audit.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuditPage {
  private readonly transloco = inject(TranslocoService);
  protected readonly store = inject(AuditStore);
  private readonly projectId = routeProjectId();
  protected readonly projectName = projectNameOf(this.projectId);

  protected readonly all = ALL;
  protected readonly actions = AUDIT_ACTIONS;

  protected readonly rows = computed<readonly AuditRowView[]>(() =>
    this.store.entries().map((entry) => this.view(entry)),
  );

  protected readonly filtered = computed(() => {
    const filters = this.store.filters();
    return filters.action !== null || filters.fromDate !== null || filters.toDate !== null;
  });

  constructor() {
    effect(() => {
      this.projectId();
      untracked(() => this.open());
    });
    followActiveProject(this.projectId);
  }

  protected open(): void {
    const id = this.projectId();
    if (id !== null) {
      void this.store.open(id);
    }
  }

  protected actionText(action: string): string {
    return this.known(`audit.action.${action}`) ?? this.transloco.translate('audit.action.unknown');
  }

  protected setAction(value: string): void {
    void this.store.setFilters({ ...this.store.filters(), action: value === ALL ? null : value });
  }

  protected setFrom(value: string): void {
    void this.store.setFilters({ ...this.store.filters(), fromDate: value === '' ? null : value });
  }

  protected setTo(value: string): void {
    void this.store.setFilters({ ...this.store.filters(), toDate: value === '' ? null : value });
  }

  protected resetFilters(): void {
    void this.store.setFilters(NO_AUDIT_FILTERS);
  }

  protected previous(): void {
    void this.store.goToPage(this.store.pageNumber() - 1);
  }

  protected next(): void {
    void this.store.goToPage(this.store.pageNumber() + 1);
  }

  protected retry(): void {
    void this.store.retry();
  }

  private view(entry: AuditEntry): AuditRowView {
    return {
      id: entry.id,
      time: formatDateTime(entry.at),
      actor: entry.actor?.displayName ?? this.transloco.translate('audit.actorGone'),
      action: this.actionText(entry.action),
      target:
        this.known(`audit.target.${entry.targetType}`) ??
        this.transloco.translate('audit.target.unknown'),
      details: renderableDetails(entry).map((line) => this.lineText(line)),
    };
  }

  private lineText(line: DetailLine): string {
    switch (line.kind) {
      case 'value': {
        const label = this.transloco.translate(`audit.detail.${line.key}`);
        const value = line.translated
          ? this.transloco.translate(`audit.value.${String(line.value)}`)
          : typeof line.value === 'number'
            ? formatNumber(line.value)
            : line.value;
        return `${label}: ${value}`;
      }
      case 'parameter':
        return this.transloco.translate('audit.detail.parameterChange', {
          name: this.known(`parameters.item.${line.parameter}.title`) ?? line.parameter,
          from: this.parameterValue(line.from),
          to: this.parameterValue(line.to),
        });
      case 'role':
        return this.transloco.translate('audit.detail.roleChange', {
          from: this.transloco.translate(`audit.value.${line.from}`),
          to: this.transloco.translate(`audit.value.${line.to}`),
        });
    }
  }

  private parameterValue(value: number | null): string {
    return value === null ? this.transloco.translate('audit.value.none') : formatNumber(value);
  }

  /** A translation that exists and is a text (not a branch of the translation tree). */
  private known(key: string): string | null {
    const text: unknown = this.transloco.translate(key);
    return typeof text === 'string' && text !== '' && text !== key ? text : null;
  }
}
