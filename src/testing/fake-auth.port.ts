import { AuthPort } from '../app/application/auth/auth.port';
import { AuthResult, LoginCredentials, Me, RegistrationData } from '../app/domain/auth/credentials';
import { AppError } from '../app/domain/common/app-error';
import { ME_LEAD, TEST_PASSWORD } from './fixtures/auth';

/**
 * Fake: a small working authentication service in memory. It knows one account, issues numbered
 * access tokens and, like the real server, refuses a refresh once the session is over.
 */
export class FakeAuthPort extends AuthPort {
  me: Me = ME_LEAD;
  /** The refresh cookie of the "browser": set by signing in, dropped by signing out. */
  hasSession = false;
  /** When set, the next calls of `refresh` fail with it (a network or a server problem). */
  refreshFailure: AppError | null = null;
  profileFailure: AppError | null = null;
  logoutFailure: AppError | null = null;
  refreshCount = 0;
  private issued = 0;

  override async register(data: RegistrationData): Promise<AuthResult> {
    this.me = { user: { id: 'new-user', displayName: data.displayName }, memberships: [] };
    return this.signIn();
  }

  override async login(credentials: LoginCredentials): Promise<AuthResult> {
    if (credentials.password !== TEST_PASSWORD) {
      throw new AppError({ status: 401, code: 'auth.invalid_credentials' });
    }
    return this.signIn();
  }

  override async refresh(): Promise<AuthResult> {
    this.refreshCount++;
    if (this.refreshFailure !== null) {
      throw this.refreshFailure;
    }
    if (!this.hasSession) {
      throw new AppError({ status: 401, code: 'auth.invalid_refresh_token' });
    }
    return this.signIn();
  }

  override async logout(): Promise<void> {
    if (this.logoutFailure !== null) {
      throw this.logoutFailure;
    }
    this.hasSession = false;
  }

  override async getMe(): Promise<Me> {
    if (this.profileFailure !== null) {
      throw this.profileFailure;
    }
    return this.me;
  }

  private signIn(): AuthResult {
    this.hasSession = true;
    this.issued++;
    return { accessToken: `access-${this.issued}`, user: this.me.user };
  }
}
