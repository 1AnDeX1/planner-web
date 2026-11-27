import { Injectable, inject, signal } from '@angular/core';
import { AppError, asAppError } from '../../domain/common/app-error';
import {
  Connection,
  ConnectionCredentials,
  ConnectionTest,
  NewConnection,
} from '../../domain/projects/connection';
import { TrackerProject } from '../../domain/projects/tracker-project';
import { resetOnUserChange } from '../auth/reset-on-user-change';
import { SessionStore } from '../auth/session.store';
import { LoadStatus } from '../common/load-status';
import { Outcome } from '../common/outcome';
import { ConnectionsPort } from './connections.port';

/** The last check of a connection, kept for showing; a failure to ask at all is `ok: false` with its code. */
export interface TestResult {
  readonly ok: boolean;
  readonly errorCode: string | null;
  readonly checkedAt: Date | null;
}

/**
 * The user's connections. The secret is write-only: `create` and `replaceCredentials` take it as an
 * argument, hand it to the port and keep no copy (no signal, no field, no stored error: an
 * `AppError` holds a code and a status, never the request).
 */
@Injectable()
export class ConnectionsStore {
  private readonly port = inject(ConnectionsPort);
  private requestCounter = 0;
  private projectsCounter = 0;

  private readonly statusState = signal<LoadStatus>('idle');
  private readonly errorState = signal<AppError | null>(null);
  private readonly connectionsState = signal<readonly Connection[]>([]);
  private readonly busyIdState = signal<string | null>(null);
  private readonly savingState = signal(false);
  private readonly testsState = signal<ReadonlyMap<string, TestResult>>(new Map());
  private readonly projectsStatusState = signal<LoadStatus>('idle');
  private readonly projectsErrorState = signal<AppError | null>(null);
  private readonly trackerProjectsState = signal<readonly TrackerProject[]>([]);

  readonly status = this.statusState.asReadonly();
  readonly error = this.errorState.asReadonly();
  readonly connections = this.connectionsState.asReadonly();
  /** The connection an action (test, delete) is running for. */
  readonly busyId = this.busyIdState.asReadonly();
  /** A create or a credentials replacement is under way. */
  readonly saving = this.savingState.asReadonly();
  /** Result of the last test per connection id, kept while the page is open. */
  readonly lastTest = this.testsState.asReadonly();
  readonly projectsStatus = this.projectsStatusState.asReadonly();
  readonly projectsError = this.projectsErrorState.asReadonly();
  readonly trackerProjects = this.trackerProjectsState.asReadonly();

  constructor() {
    resetOnUserChange(inject(SessionStore), () => this.reset());
  }

  async load(): Promise<void> {
    const requestId = ++this.requestCounter;
    this.statusState.set('loading');
    this.errorState.set(null);
    try {
      const list = await this.port.list();
      if (requestId !== this.requestCounter) {
        return;
      }
      this.connectionsState.set(list);
      this.statusState.set('ready');
    } catch (error) {
      if (requestId !== this.requestCounter) {
        return;
      }
      this.errorState.set(asAppError(error));
      this.statusState.set('error');
    }
  }

  find(id: string): Connection | null {
    return this.connectionsState().find((item) => item.id === id) ?? null;
  }

  /** Creates a connection; the secret in `input` goes to the port and nowhere else. */
  async create(input: NewConnection): Promise<Outcome<Connection>> {
    this.savingState.set(true);
    try {
      const connection = await this.port.create(input);
      this.connectionsState.update((list) => [...list, connection]);
      return { ok: true, value: connection };
    } catch (error) {
      return { ok: false, error: asAppError(error) };
    } finally {
      this.savingState.set(false);
    }
  }

  /** Replaces the stored credentials; the new ones are not kept here. */
  async replaceCredentials(
    id: string,
    credentials: ConnectionCredentials,
  ): Promise<Outcome<Connection>> {
    this.savingState.set(true);
    try {
      const connection = await this.port.replaceCredentials(id, credentials);
      this.connectionsState.update((list) =>
        list.map((item) => (item.id === id ? connection : item)),
      );
      this.forgetTest(id);
      return { ok: true, value: connection };
    } catch (error) {
      return { ok: false, error: asAppError(error) };
    } finally {
      this.savingState.set(false);
    }
  }

  /** `connection.in_use` and the like come back as the failure. */
  async remove(id: string): Promise<Outcome<null>> {
    this.busyIdState.set(id);
    try {
      await this.port.remove(id);
      this.connectionsState.update((list) => list.filter((item) => item.id !== id));
      this.forgetTest(id);
      return { ok: true, value: null };
    } catch (error) {
      return { ok: false, error: asAppError(error) };
    } finally {
      this.busyIdState.set(null);
    }
  }

  /** Changes the owner's setting; `tracker.unsupported` and the like come back as the failure. */
  async setIssueCreation(id: string, allow: boolean): Promise<Outcome<Connection>> {
    this.busyIdState.set(id);
    try {
      const connection = await this.port.setIssueCreation(id, allow);
      this.connectionsState.update((list) =>
        list.map((item) => (item.id === id ? connection : item)),
      );
      return { ok: true, value: connection };
    } catch (error) {
      return { ok: false, error: asAppError(error) };
    } finally {
      this.busyIdState.set(null);
    }
  }

  /**
   * Asks the tracker through the server. A rejected check is `ok: false` with the tracker code;
   * a failure to ask at all (network, 404) is recorded with its own code. The result is kept per
   * connection, and the connection status and check time follow it.
   */
  async test(id: string): Promise<TestResult> {
    this.busyIdState.set(id);
    let result: TestResult;
    try {
      const test: ConnectionTest = await this.port.test(id);
      result = { ok: test.ok, errorCode: test.errorCode, checkedAt: test.checkedAt };
      this.connectionsState.update((list) =>
        list.map((item) =>
          item.id === id ? { ...item, status: test.status, lastCheckedAt: test.checkedAt } : item,
        ),
      );
    } catch (error) {
      result = { ok: false, errorCode: asAppError(error).code, checkedAt: null };
    } finally {
      this.busyIdState.set(null);
    }
    this.testsState.update((map) => new Map(map).set(id, result));
    return result;
  }

  /** Projects of the tracker behind a connection (the third step of the wizard). */
  async loadTrackerProjects(connectionId: string): Promise<void> {
    const requestId = ++this.projectsCounter;
    this.projectsStatusState.set('loading');
    this.projectsErrorState.set(null);
    this.trackerProjectsState.set([]);
    try {
      const projects = await this.port.listTrackerProjects(connectionId);
      if (requestId !== this.projectsCounter) {
        return;
      }
      this.trackerProjectsState.set(projects);
      this.projectsStatusState.set('ready');
    } catch (error) {
      if (requestId !== this.projectsCounter) {
        return;
      }
      this.projectsErrorState.set(asAppError(error));
      this.projectsStatusState.set('error');
    }
  }

  reset(): void {
    this.requestCounter++;
    this.projectsCounter++;
    this.statusState.set('idle');
    this.errorState.set(null);
    this.connectionsState.set([]);
    this.busyIdState.set(null);
    this.savingState.set(false);
    this.testsState.set(new Map());
    this.projectsStatusState.set('idle');
    this.projectsErrorState.set(null);
    this.trackerProjectsState.set([]);
  }

  private forgetTest(id: string): void {
    this.testsState.update((map) => {
      const next = new Map(map);
      next.delete(id);
      return next;
    });
  }
}
