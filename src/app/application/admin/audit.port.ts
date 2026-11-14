import { AuditFilters, AuditPage } from '../../domain/admin/audit';

/** The journal of administrative actions of one project (team leads only). */
export abstract class AuditPort {
  abstract list(
    projectId: string,
    filters: AuditFilters,
    page: number,
    pageSize: number,
  ): Promise<AuditPage>;
}
