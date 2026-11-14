import { Meta } from '../../domain/system/meta';

/** Reads service metadata. Rejects with `AppError`. */
export abstract class MetaPort {
  abstract getMeta(): Promise<Meta>;
}
