import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { TrackerIssuePort } from '../../../application/feedback/tracker-issue.port';
import {
  CreatedTrackerIssue,
  IssueCreationAccess,
  TrackerIssueRequest,
} from '../../../domain/feedback/tracker-issue';
import {
  ConnectionsClient,
  CreateTrackerIssueRequest,
  ForecastsClient,
  ProjectsClient,
} from '../generated/api';
import { mapCreatedTrackerIssue } from './tracker-issue.mapper';

@Injectable()
export class TrackerIssueAdapter extends TrackerIssuePort {
  private readonly forecasts = inject(ForecastsClient);
  private readonly projects = inject(ProjectsClient);
  private readonly connections = inject(ConnectionsClient);

  /**
   * `capabilities.supportsIssueCreation` decides. When it is false, the user's own connections tell
   * whether the user is the one who could change that (others do not see the connection at all).
   */
  override async getAccess(projectId: string): Promise<IssueCreationAccess> {
    const project = await firstValueFrom(this.projects.getProject(projectId));
    if (project.capabilities.supportsIssueCreation === true) {
      return 'allowed';
    }
    try {
      const own = (await firstValueFrom(this.connections.listConnections())).find(
        (connection) => connection.id === project.connectionId,
      );
      if (own === undefined) {
        return 'ownerOnly';
      }
      return own.canCreateIssues === true ? 'ownerCanEnable' : 'ownerUnsupported';
    } catch {
      // Only the wording of the hint depends on it.
      return 'ownerOnly';
    }
  }

  override async create(
    projectId: string,
    forecastId: string,
    request: TrackerIssueRequest,
  ): Promise<CreatedTrackerIssue> {
    // The operation needs a body: with all defaults it is `{}`.
    const body = CreateTrackerIssueRequest.fromJS({ ...request });
    return mapCreatedTrackerIssue(
      await firstValueFrom(this.forecasts.createForecastTrackerIssue(projectId, forecastId, body)),
    );
  }
}
