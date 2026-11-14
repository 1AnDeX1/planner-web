import { Injectable, inject, signal } from '@angular/core';
import { AuthResult, LoginCredentials, RegistrationData } from '../../domain/auth/credentials';
import { Membership } from '../../domain/auth/membership';
import { UserProfile } from '../../domain/auth/user';
import { AppError, asAppError, isUnauthorized } from '../../domain/common/app-error';
import { AuthPort } from './auth.port';
import { RefreshCoordinator } from './refresh-coordinator';

export type SessionStatus = 'unknown' | 'anonymous' | 'authenticated';

/**
 * Who is signed in. The access token lives in this store's memory and nowhere else: it is never
 * written to any storage, URL or log. The refresh token is an HttpOnly cookie the JS code cannot see.
 */
@Injectable({ providedIn: 'root' })
export class SessionStore {
  private readonly port = inject(AuthPort);
  private readonly refreshes = new RefreshCoordinator<string>();
  private restoration: Promise<void> | null = null;

  private readonly statusState = signal<SessionStatus>('unknown');
  private readonly userState = signal<UserProfile | null>(null);
  private readonly membershipsState = signal<readonly Membership[]>([]);
  private readonly tokenState = signal<string | null>(null);
  private readonly errorState = signal<AppError | null>(null);

  readonly status = this.statusState.asReadonly();
  readonly user = this.userState.asReadonly();
  readonly memberships = this.membershipsState.asReadonly();
  /** In memory only. Read by the HTTP interceptor; never persist or display it. */
  readonly accessToken = this.tokenState.asReadonly();
  /** Why the last restore ended anonymous, when it was not a plain "no valid session". */
  readonly error = this.errorState.asReadonly();

  /**
   * Called once at start (by the guards): refresh with the cookie, then load the profile.
   * Repeated calls share the same result.
   */
  restore(): Promise<void> {
    this.restoration ??= this.runRestore();
    return this.restoration;
  }

  /** Throws `AppError` (the form shows it). On failure the session stays anonymous. */
  async login(credentials: LoginCredentials): Promise<void> {
    await this.signIn(() => this.port.login(credentials));
  }

  /** Registration signs the user in (the server answers with a token, like login). */
  async register(data: RegistrationData): Promise<void> {
    await this.signIn(() => this.port.register(data));
  }

  /** Revokes the refresh cookie on the server; the local state is cleared even if that fails. */
  async logout(): Promise<void> {
    try {
      await this.port.logout();
    } catch {
      // The network or the server failed: the user still leaves, the cookie expires by itself.
    } finally {
      this.expire();
    }
  }

  /**
   * Ends the session locally without calling the server: used when the server has already
   * refused to renew it.
   */
  expire(): void {
    this.tokenState.set(null);
    this.userState.set(null);
    this.membershipsState.set([]);
    this.statusState.set('anonymous');
    this.restoration ??= Promise.resolve();
  }

  /**
   * Loads the memberships again (a project was created, so the user is its team lead now).
   * Throws `AppError`; the old memberships stay when it fails.
   */
  async reloadMemberships(): Promise<void> {
    const me = await this.port.getMe();
    this.userState.set(me.user);
    this.membershipsState.set(me.memberships);
  }

  /**
   * Drops one project from the memberships without asking the server: the project was deleted
   * (or the user left it) and the list could not be reloaded.
   */
  forgetProject(projectId: string): void {
    this.membershipsState.update((items) => items.filter((item) => item.projectId !== projectId));
  }

  /** Keeps a new access token (kept only in memory). */
  applyToken(token: string): void {
    this.tokenState.set(token);
  }

  /** One shared refresh for any number of callers; resolves to the new access token. */
  refreshAccessToken(): Promise<string> {
    return this.refreshes.run(async () => {
      const result = await this.port.refresh();
      this.applyResult(result);
      return result.accessToken;
    });
  }

  private async runRestore(): Promise<void> {
    try {
      await this.refreshAccessToken();
      await this.loadProfile();
    } catch (error) {
      const appError = asAppError(error);
      this.expire();
      // A missing or expired refresh cookie is the normal "not signed in" case.
      this.errorState.set(isUnauthorized(appError) ? null : appError);
    }
  }

  private async signIn(request: () => Promise<AuthResult>): Promise<void> {
    this.errorState.set(null);
    const result = await request();
    this.applyResult(result);
    try {
      await this.loadProfile();
    } catch (error) {
      this.expire();
      throw error;
    }
    this.restoration = Promise.resolve();
  }

  private applyResult(result: AuthResult): void {
    this.applyToken(result.accessToken);
    this.userState.set(result.user);
  }

  private async loadProfile(): Promise<void> {
    const me = await this.port.getMe();
    this.userState.set(me.user);
    this.membershipsState.set(me.memberships);
    this.statusState.set('authenticated');
  }
}
