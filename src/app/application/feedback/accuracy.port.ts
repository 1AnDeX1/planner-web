import { AccuracyProfile } from '../../domain/feedback/accuracy';

/**
 * The accuracy profile of the signed-in user. There is no user argument, by design: the API takes
 * the user from the access token and nobody can ask for another person's profile.
 */
export abstract class AccuracyPort {
  /** Rejects with `AppError`. */
  abstract getMine(projectId: string): Promise<AccuracyProfile>;
}
