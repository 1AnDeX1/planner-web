import { AuditEntry, AuditPage } from '../../../domain/admin/audit';
import { ComplexityMapping, ComplexitySource } from '../../../domain/admin/complexity-mapping';
import {
  ForecastParameterSettings,
  ParameterValues,
  flattenParameters,
  parseActiveMap,
  parseBoundsMap,
  parseParameterValues,
} from '../../../domain/admin/forecast-parameters';
import { Member } from '../../../domain/admin/member';
import { ProjectRole } from '../../../domain/auth/role';
import {
  ComplexityMappingDto,
  ComplexityMappingUpdateDto,
  ForecastParametersSettingsDto,
  ForecastParametersUpdateDto,
  MemberDto,
  PagedResultOfAuditEntryDto,
} from '../generated/api';
import { oneOf, required, toDateOrNull, unexpected } from './mapper-utils';

const ROLES: readonly ProjectRole[] = ['developer', 'teamLead'];
const SOURCES: readonly ComplexitySource[] = ['auto', 'manual'];

export function mapMember(dto: MemberDto): Member {
  return {
    userId: dto.userId,
    displayName: dto.displayName,
    email: dto.email,
    role: required(oneOf(dto.role, ROLES)),
    addedAt: toDateOrNull(dto.addedAt) ?? unexpected(),
  };
}

/** Maps the mapping of the project and the answer of its update (they have the same fields). */
export function mapComplexity(
  dto: ComplexityMappingDto | ComplexityMappingUpdateDto,
): ComplexityMapping {
  return {
    source: required(oneOf(dto.source, SOURCES)),
    builtAt: toDateOrNull(dto.builtAt),
    rules: (dto.rules ?? []).map((rule) => ({ from: rule.from, to: rule.to, level: rule.level })),
  };
}

/** `GET .../forecast-parameters`: values, defaults, which keys the engine reads and their bounds. */
export function mapParameterSettings(
  dto: ForecastParametersSettingsDto,
): ForecastParameterSettings {
  return {
    engine: dto.engine,
    values: parseParameterValues(dto.parameters ?? {}),
    defaults: parseParameterValues(dto.defaults ?? {}),
    active: parseActiveMap(dto.activeInCurrentEngine ?? {}),
    bounds: parseBoundsMap(dto.bounds ?? {}),
  };
}

/** The answer of the partial update: every parameter, flattened (`omega` nested in the DTO). */
export function mapPatchedValues(dto: ForecastParametersUpdateDto): ParameterValues {
  return flattenParameters(dto);
}

/**
 * `details` is passed on as the server sent it; what may be shown is decided in the domain
 * (`renderableDetails`), not here.
 */
export function mapAuditPage(dto: PagedResultOfAuditEntryDto): AuditPage {
  return {
    items: dto.items.map((item): AuditEntry => {
      const details: unknown = item.details;
      return {
        id: item.id,
        at: toDateOrNull(item.at) ?? unexpected(),
        action: item.action,
        targetType: item.targetType,
        actor: item.actor ? { displayName: item.actor.displayName } : null,
        details:
          typeof details === 'object' && details !== null && !Array.isArray(details)
            ? (details as Readonly<Record<string, unknown>>)
            : null,
      };
    }),
    page: dto.page,
    pageSize: dto.pageSize,
    totalCount: dto.totalCount,
  };
}
