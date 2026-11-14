import { UserProfile } from './user';
import { Membership } from './membership';

export interface LoginCredentials {
  readonly email: string;
  readonly password: string;
}

export interface RegistrationData extends LoginCredentials {
  readonly displayName: string;
}

/** What the server answers to login, registration and refresh. */
export interface AuthResult {
  readonly accessToken: string;
  readonly user: UserProfile;
}

/** The current user together with all project memberships (`GET /me`). */
export interface Me {
  readonly user: UserProfile;
  readonly memberships: readonly Membership[];
}
