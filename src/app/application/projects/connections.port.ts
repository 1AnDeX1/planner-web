import {
  Connection,
  ConnectionCredentials,
  ConnectionTest,
  NewConnection,
} from '../../domain/projects/connection';
import { TrackerProject } from '../../domain/projects/tracker-project';

/**
 * Connections to trackers. Every method rejects with `AppError`. The credentials travel only in
 * the argument of `create` / `replaceCredentials`; no answer carries them back.
 */
export abstract class ConnectionsPort {
  abstract list(): Promise<readonly Connection[]>;
  abstract create(input: NewConnection): Promise<Connection>;
  abstract replaceCredentials(id: string, credentials: ConnectionCredentials): Promise<Connection>;
  abstract remove(id: string): Promise<void>;
  /**
   * Allows (or forbids) the creation of issues through this connection. Rejects with
   * `tracker.unsupported` when its tracker cannot create issues.
   */
  abstract setIssueCreation(id: string, allow: boolean): Promise<Connection>;
  /** A failed check is a result (`ok: false` with a code), not a rejection. */
  abstract test(id: string): Promise<ConnectionTest>;
  abstract listTrackerProjects(id: string): Promise<readonly TrackerProject[]>;
}
