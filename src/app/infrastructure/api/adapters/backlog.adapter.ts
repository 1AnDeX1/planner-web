import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { BacklogPort } from '../../../application/sprints/backlog.port';
import { ForecastStatus } from '../../../domain/forecasts/forecast';
import {
  BACKLOG_PAGE_SIZE,
  BacklogAccess,
  BacklogBatchItem,
  BacklogPage,
  BacklogQuery,
} from '../../../domain/sprints/backlog';
import {
  BacklogBatchItemDto,
  BacklogBatchRequest,
  BacklogClient,
  ProjectsClient,
} from '../generated/api';
import { oneOf } from './mapper-utils';

const STATUSES: readonly ForecastStatus[] = ['ok', 'abstained'];

/** The generated types say `undefined` for an absent value, but a JSON `null` is copied as it is. */
function mapBatchItem(dto: BacklogBatchItemDto): BacklogBatchItem {
  const forecastId: unknown = dto.forecastId;
  return {
    key: dto.externalKey,
    forecastId: typeof forecastId === 'string' ? forecastId : null,
    forecastStatus: oneOf(dto.forecastStatus, STATUSES),
    reused: dto.reused === true,
    error: dto.error
      ? { code: dto.error.code, fieldErrors: { ...(dto.error.errors ?? {}) } }
      : null,
  };
}

@Injectable()
export class BacklogAdapter extends BacklogPort {
  private readonly backlog = inject(BacklogClient);
  private readonly projects = inject(ProjectsClient);

  override async getAccess(projectId: string): Promise<BacklogAccess> {
    const project = await firstValueFrom(this.projects.getProject(projectId));
    return {
      supportsBacklog: project.capabilities.supportsBacklog === true,
      supportsSprints: project.capabilities.supportsSprints === true,
    };
  }

  /** Only what the dialog shows is copied; descriptions of the issues are not kept. */
  override async list(projectId: string, query: BacklogQuery): Promise<BacklogPage> {
    const answer = await firstValueFrom(
      this.backlog.getBacklog(
        projectId,
        query.scope,
        query.text === '' ? undefined : query.text,
        BACKLOG_PAGE_SIZE,
        query.offset,
      ),
    );
    return {
      items: answer.items.map((item) => {
        const estimate: unknown = item.originalEstimateMinutes;
        return {
          key: item.externalKey,
          title: item.title,
          issueType: item.issueType,
          originalEstimateMinutes: typeof estimate === 'number' ? estimate : null,
        };
      }),
      offset: answer.offset,
      limit: answer.limit,
      hasMore: answer.hasMore,
    };
  }

  override async createForecasts(
    projectId: string,
    keys: readonly string[],
    confidentInTask: boolean,
  ): Promise<readonly BacklogBatchItem[]> {
    const body = BacklogBatchRequest.fromJS({ externalKeys: [...keys], confidentInTask });
    const answer = await firstValueFrom(this.backlog.createForecastsFromBacklog(projectId, body));
    return answer.items.map(mapBatchItem);
  }
}
