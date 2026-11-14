import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AuditPort } from '../../../application/admin/audit.port';
import { AuditFilters, AuditPage, auditRange } from '../../../domain/admin/audit';
import { AuditClient } from '../generated/api';
import { mapAuditPage } from './admin.mapper';

@Injectable()
export class AuditAdapter extends AuditPort {
  private readonly client = inject(AuditClient);

  override async list(
    projectId: string,
    filters: AuditFilters,
    page: number,
    pageSize: number,
  ): Promise<AuditPage> {
    const range = auditRange(filters);
    return mapAuditPage(
      await firstValueFrom(
        this.client.listAuditEntries(
          projectId,
          page,
          pageSize,
          filters.action ?? undefined,
          range.from ?? undefined,
          range.to ?? undefined,
        ),
      ),
    );
  }
}
