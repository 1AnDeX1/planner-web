import { Injectable, inject } from '@angular/core';
import {
  DataCoverageReport,
  isDataCoverageEmpty,
} from '../../domain/analytics/data-coverage-report';
import { SystemVsHumanReport } from '../../domain/analytics/system-vs-human-report';
import { resetOnUserChange } from '../auth/reset-on-user-change';
import { SessionStore } from '../auth/session.store';
import { ReportLoader } from './report-loader';
import { TeamReviewPort } from './team-review.port';

/**
 * The pages of a team lead: the data coverage and the system against the estimate. For anyone else
 * nothing is asked of the server: the state is `forbidden` at once.
 */
@Injectable()
export class TeamReviewStore {
  private readonly port = inject(TeamReviewPort);

  readonly coverage = new ReportLoader<DataCoverageReport>((report) => {
    if (isDataCoverageEmpty(report)) {
      return 'empty';
    }
    return report.types.length === 0 ? 'hidden' : 'ready';
  });

  /** With too few issues the counts are still shown, so such a report is `ready`. */
  readonly comparison = new ReportLoader<SystemVsHumanReport>((report) => {
    if (report.status === 'noData') {
      return 'empty';
    }
    if (report.status === 'hidden') {
      return 'hidden';
    }
    return report.counts === null ? 'insufficient' : 'ready';
  });

  constructor() {
    resetOnUserChange(inject(SessionStore), () => this.reset());
  }

  loadCoverage(projectId: string, teamLead: boolean): Promise<void> {
    if (!teamLead) {
      this.coverage.forbid();
      return Promise.resolve();
    }
    return this.coverage.load(() => this.port.getDataCoverage(projectId));
  }

  loadComparison(projectId: string, teamLead: boolean): Promise<void> {
    if (!teamLead) {
      this.comparison.forbid();
      return Promise.resolve();
    }
    return this.comparison.load(() => this.port.getSystemVsHuman(projectId));
  }

  reset(): void {
    this.coverage.reset();
    this.comparison.reset();
  }
}
