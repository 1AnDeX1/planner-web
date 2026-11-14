import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { IssuesPort } from '../../../application/forecasts/issues.port';
import { IssueDetails, IssueSearchItem } from '../../../domain/forecasts/issue';
import { IssuesClient } from '../generated/api';
import { mapIssueDetails, mapSearchItem } from './issue.mapper';

@Injectable()
export class IssuesAdapter extends IssuesPort {
  private readonly client = inject(IssuesClient);

  override async search(
    projectId: string,
    query: string,
    limit: number,
  ): Promise<readonly IssueSearchItem[]> {
    const items = await firstValueFrom(this.client.searchIssues(projectId, query, limit));
    return items.map(mapSearchItem);
  }

  override async get(projectId: string, issueId: string): Promise<IssueDetails> {
    return mapIssueDetails(await firstValueFrom(this.client.getIssue(projectId, issueId)));
  }
}
