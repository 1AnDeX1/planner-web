import { Injectable, inject, signal } from '@angular/core';
import { AppError, asAppError } from '../../domain/common/app-error';
import { IssueDetails } from '../../domain/forecasts/issue';
import { IssuesPort } from './issues.port';

export type AnalogDetailEntry =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly details: IssueDetails }
  | { readonly status: 'error'; readonly error: AppError };

/**
 * Full descriptions of analogs for the side panel, fetched when first opened and kept for as long
 * as the forecast page is open (provided per page). An issue is fetched once; a failed fetch is
 * fetched again the next time it is asked for.
 */
@Injectable()
export class AnalogDetailStore {
  private readonly port = inject(IssuesPort);
  private readonly entriesState = signal<ReadonlyMap<string, AnalogDetailEntry>>(new Map());

  readonly entries = this.entriesState.asReadonly();

  async ensure(projectId: string, issueId: string): Promise<void> {
    const existing = this.entriesState().get(issueId);
    if (existing !== undefined && existing.status !== 'error') {
      return;
    }
    this.put(issueId, { status: 'loading' });
    try {
      const details = await this.port.get(projectId, issueId);
      this.put(issueId, { status: 'ready', details });
    } catch (error) {
      this.put(issueId, { status: 'error', error: asAppError(error) });
    }
  }

  private put(issueId: string, entry: AnalogDetailEntry): void {
    this.entriesState.update((entries) => new Map(entries).set(issueId, entry));
  }
}
