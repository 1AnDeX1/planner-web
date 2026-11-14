import { Injectable, computed, inject, signal } from '@angular/core';
import { AppError, asAppError } from '../../domain/common/app-error';
import { Meta } from '../../domain/system/meta';
import { LoadStatus } from '../common/load-status';
import { MetaPort } from './meta.port';

@Injectable({ providedIn: 'root' })
export class MetaStore {
  private readonly port = inject(MetaPort);
  private requestCounter = 0;

  private readonly statusState = signal<LoadStatus>('idle');
  private readonly errorState = signal<AppError | null>(null);
  private readonly metaState = signal<Meta | null>(null);

  readonly status = this.statusState.asReadonly();
  readonly error = this.errorState.asReadonly();
  readonly meta = this.metaState.asReadonly();
  /** Registration is treated as open only when the server said so. */
  readonly registrationOpen = computed(() => this.metaState()?.registrationEnabled === true);

  /** Loads the metadata; an answer to an older request is ignored when a newer one was started. */
  async load(): Promise<void> {
    const requestId = ++this.requestCounter;
    this.statusState.set('loading');
    this.errorState.set(null);
    try {
      const meta = await this.port.getMeta();
      if (requestId !== this.requestCounter) {
        return;
      }
      this.metaState.set(meta);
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
