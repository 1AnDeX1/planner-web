import { Injectable, computed, inject, signal } from '@angular/core';
import { AuditFilters, AuditPage, NO_AUDIT_FILTERS } from '../../domain/admin/audit';
import { AppError, asAppError } from '../../domain/common/app-error';
import { LoadStatus } from '../common/load-status';
import { AuditPort } from './audit.port';

export const AUDIT_PAGE_SIZE = 20;

/** The journal of one project: a page at a time, with filters. A late answer to an old request is ignored. */
@Injectable()
export class AuditStore {
  private readonly port = inject(AuditPort);
  private requestCounter = 0;
  private projectId: string | null = null;

  private readonly statusState = signal<LoadStatus>('idle');
  private readonly errorState = signal<AppError | null>(null);
  private readonly pageState = signal<AuditPage | null>(null);
  private readonly filtersState = signal<AuditFilters>(NO_AUDIT_FILTERS);

  readonly status = this.statusState.asReadonly();
  readonly error = this.errorState.asReadonly();
  readonly page = this.pageState.asReadonly();
  readonly filters = this.filtersState.asReadonly();

  readonly entries = computed(() => this.pageState()?.items ?? []);
  readonly totalCount = computed(() => this.pageState()?.totalCount ?? 0);
  readonly pageNumber = computed(() => this.pageState()?.page ?? 1);
  readonly pageCount = computed(() => {
    const page = this.pageState();
    return page === null ? 1 : Math.max(1, Math.ceil(page.totalCount / page.pageSize));
  });
  /** There are no entries at all for the filters. */
  readonly empty = computed(() => this.statusState() === 'ready' && this.totalCount() === 0);

  /** Opens the journal of a project from the first page, with no filters. */
  async open(projectId: string): Promise<void> {
    this.projectId = projectId;
    this.filtersState.set(NO_AUDIT_FILTERS);
    this.pageState.set(null);
    await this.fetch(1);
  }

  async setFilters(filters: AuditFilters): Promise<void> {
    this.filtersState.set(filters);
    await this.fetch(1);
  }

  async goToPage(page: number): Promise<void> {
    if (page >= 1 && page <= this.pageCount()) {
      await this.fetch(page);
    }
  }

  /** Reads the current page again (after an error). */
  async retry(): Promise<void> {
    await this.fetch(this.pageNumber());
  }

  private async fetch(page: number): Promise<void> {
    const projectId = this.projectId;
    if (projectId === null) {
      return;
    }
    const requestId = ++this.requestCounter;
    this.statusState.set('loading');
    this.errorState.set(null);
    try {
      const result = await this.port.list(projectId, this.filtersState(), page, AUDIT_PAGE_SIZE);
      if (requestId !== this.requestCounter) {
        return;
      }
      this.pageState.set(result);
      this.statusState.set('ready');
    } catch (error) {
      if (requestId !== this.requestCounter) {
        return;
      }
      this.errorState.set(asAppError(error));
      this.statusState.set('error');
    }
  }
}
