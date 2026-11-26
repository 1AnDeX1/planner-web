import { AuditEntry, AuditPage } from '../../../domain/admin/audit';
import {
  ForecastParameterSettings,
  SavedParameters,
  parseBoundsMap,
  parseParameterValues,
} from '../../../domain/admin/forecast-parameters';
import { Member } from '../../../domain/admin/member';
import { ProjectRole } from '../../../domain/auth/role';
import { TextMode } from '../../../domain/forecasts/forecast';
import {
  ForecastParametersSettingsDto,
  ForecastParametersUpdateDto,
  MemberDto,
  PagedResultOfAuditEntryDto,
} from '../generated/api';
import { oneOf, required, toDateOrNull, unexpected } from './mapper-utils';

const ROLES: readonly ProjectRole[] = ['developer', 'teamLead'];
const TEXT_MODES: readonly TextMode[] = ['words', 'claude'];

export function mapMember(dto: MemberDto): Member {
  return {
    userId: dto.userId,
    displayName: dto.displayName,
    email: dto.email,
    role: required(oneOf(dto.role, ROLES)),
    addedAt: toDateOrNull(dto.addedAt) ?? unexpected(),
  };
}

/** `GET .../forecast-parameters`: values, defaults, bounds, the text mode and the concept index. */
export function mapParameterSettings(
  dto: ForecastParametersSettingsDto,
): ForecastParameterSettings {
  return {
    engine: dto.engine,
    values: parseParameterValues(dto.parameters ?? {}),
    defaults: parseParameterValues(dto.defaults ?? {}),
    bounds: parseBoundsMap(dto.bounds ?? {}),
    textMode: required(oneOf(dto.textMode, TEXT_MODES)),
    defaultTextMode: required(oneOf(dto.defaultTextMode, TEXT_MODES)),
    availableTextModes: dto.availableTextModes.flatMap((mode) => oneOf(mode, TEXT_MODES) ?? []),
    textIndex: {
      mode: dto.textIndex.mode,
      extracted: dto.textIndex.extracted,
      eligible: dto.textIndex.eligible,
    },
  };
}

/** The answer of the partial update: every numeric parameter and the text mode. */
export function mapSavedParameters(dto: ForecastParametersUpdateDto): SavedParameters {
  return {
    values: parseParameterValues({ ...dto }),
    textMode: required(oneOf(dto.textMode, TEXT_MODES)),
  };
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
