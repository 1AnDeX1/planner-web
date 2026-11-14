import { Facets } from '../../domain/forecasts/facets';

/** Types, components and labels seen in a project's history. Rejects with `AppError`. */
export abstract class FacetsPort {
  abstract get(projectId: string): Promise<Facets>;
}
