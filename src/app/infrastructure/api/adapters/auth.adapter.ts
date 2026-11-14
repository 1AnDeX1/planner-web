import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AuthPort } from '../../../application/auth/auth.port';
import {
  AuthResult,
  LoginCredentials,
  Me,
  RegistrationData,
} from '../../../domain/auth/credentials';
import { AuthClient, LoginRequest, MeClient, RegisterRequest } from '../generated/api';
import { mapAuthResult, mapMe } from './auth.mapper';

/**
 * Same-origin calls: the browser sends the HttpOnly refresh cookie to `/api/v1/auth/*` by itself,
 * so there is nothing to configure (no `withCredentials`) and the code never touches the cookie.
 * The generated request classes have no data constructor, hence `fromJS`.
 */
@Injectable()
export class AuthAdapter extends AuthPort {
  private readonly auth = inject(AuthClient);
  private readonly me = inject(MeClient);

  override async register(data: RegistrationData): Promise<AuthResult> {
    const body = RegisterRequest.fromJS({
      email: data.email,
      password: data.password,
      displayName: data.displayName,
    });
    return mapAuthResult(await firstValueFrom(this.auth.register(body)));
  }

  override async login(credentials: LoginCredentials): Promise<AuthResult> {
    const body = LoginRequest.fromJS({ email: credentials.email, password: credentials.password });
    return mapAuthResult(await firstValueFrom(this.auth.login(body)));
  }

  override async refresh(): Promise<AuthResult> {
    return mapAuthResult(await firstValueFrom(this.auth.refreshSession()));
  }

  override async logout(): Promise<void> {
    await firstValueFrom(this.auth.logout());
  }

  override async getMe(): Promise<Me> {
    return mapMe(await firstValueFrom(this.me.getMe()));
  }
}
