import { AuthResult, LoginCredentials, Me, RegistrationData } from '../../domain/auth/credentials';

/**
 * Authentication endpoints. Every method rejects with `AppError`.
 * The refresh token lives in an HttpOnly cookie the browser sends by itself: it never passes
 * through this port, and the access token is returned only to be kept in memory.
 */
export abstract class AuthPort {
  abstract register(data: RegistrationData): Promise<AuthResult>;
  abstract login(credentials: LoginCredentials): Promise<AuthResult>;
  /** Exchanges the refresh cookie for a new access token. */
  abstract refresh(): Promise<AuthResult>;
  abstract logout(): Promise<void>;
  /** Needs a valid access token (the HTTP layer adds it). */
  abstract getMe(): Promise<Me>;
}
