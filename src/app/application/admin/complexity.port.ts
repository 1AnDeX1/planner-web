import { ComplexityMapping, ComplexityRule } from '../../domain/admin/complexity-mapping';

/** The mapping of story points to complexity of one project. Rejects with `AppError`. */
export abstract class ComplexityPort {
  abstract get(projectId: string): Promise<ComplexityMapping>;
  /** Replaces all the rules; field errors come on `rules`. */
  abstract save(projectId: string, rules: readonly ComplexityRule[]): Promise<ComplexityMapping>;
}
