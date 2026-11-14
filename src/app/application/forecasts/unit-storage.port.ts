import { DurationUnit } from '../../domain/common/duration';

/** Remembers the chosen unit of durations (hours / working days). Must never throw. */
export abstract class UnitStoragePort {
  /** The stored unit, or `null` when nothing valid is stored or storage is unavailable. */
  abstract read(): DurationUnit | null;
  abstract write(unit: DurationUnit): void;
}
