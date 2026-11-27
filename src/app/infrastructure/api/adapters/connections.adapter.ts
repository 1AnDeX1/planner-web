import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ConnectionsPort } from '../../../application/projects/connections.port';
import {
  Connection,
  ConnectionCredentials,
  ConnectionTest,
  NewConnection,
} from '../../../domain/projects/connection';
import { TrackerProject } from '../../../domain/projects/tracker-project';
import {
  ConnectionsClient,
  CreateConnectionRequest,
  ReplaceCredentialsRequest,
  UpdateConnectionSettingsRequest,
} from '../generated/api';
import { mapConnection, mapConnectionTest, mapTrackerProject } from './connections.mapper';

/**
 * The secret is in the body of `create` and `replaceCredentials` and nowhere else: not in a URL,
 * not in a log, and no answer echoes it. The error mapper never reads the request.
 */
@Injectable()
export class ConnectionsAdapter extends ConnectionsPort {
  private readonly client = inject(ConnectionsClient);

  override async list(): Promise<readonly Connection[]> {
    return (await firstValueFrom(this.client.listConnections())).map(mapConnection);
  }

  override async create(input: NewConnection): Promise<Connection> {
    const body = CreateConnectionRequest.fromJS({
      trackerType: input.trackerType,
      displayName: input.displayName,
      baseUrl: input.baseUrl,
      authMode: input.authMode,
      credentials: credentialsBody(input.credentials),
    });
    return mapConnection(await firstValueFrom(this.client.createConnection(body)));
  }

  override async replaceCredentials(
    id: string,
    credentials: ConnectionCredentials,
  ): Promise<Connection> {
    const body = ReplaceCredentialsRequest.fromJS({ credentials: credentialsBody(credentials) });
    return mapConnection(await firstValueFrom(this.client.replaceConnectionCredentials(id, body)));
  }

  override async remove(id: string): Promise<void> {
    await firstValueFrom(this.client.deleteConnection(id));
  }

  override async setIssueCreation(id: string, allow: boolean): Promise<Connection> {
    const body = UpdateConnectionSettingsRequest.fromJS({ allowIssueCreation: allow });
    return mapConnection(await firstValueFrom(this.client.updateConnectionSettings(id, body)));
  }

  override async test(id: string): Promise<ConnectionTest> {
    return mapConnectionTest(await firstValueFrom(this.client.testConnection(id)));
  }

  override async listTrackerProjects(id: string): Promise<readonly TrackerProject[]> {
    const list = await firstValueFrom(this.client.listConnectionProjects(id, undefined));
    return list.map(mapTrackerProject);
  }
}

function credentialsBody(credentials: ConnectionCredentials | null): object | null {
  return credentials === null ? null : { email: credentials.email, token: credentials.token };
}
