import { Meta } from '../../../domain/system/meta';
import { MetaDto } from '../generated/api';

export function mapMeta(dto: MetaDto): Meta {
  return {
    engine: dto.engine,
    registrationEnabled: dto.registrationEnabled,
    trackers: dto.trackers.map((tracker) => ({
      type: tracker.type,
      available: tracker.available,
    })),
  };
}
