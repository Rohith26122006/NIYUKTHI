import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { CsrfService } from './csrf.service';

export type UserRole = 'candidate' | 'recruiter' | 'admin' | 'interviewer';

export function dashboardPathForRole(role: UserRole): string {
  switch (role) {
    case 'candidate':
      return '/candidate/dashboard';
    case 'admin':
      return '/admin/dashboard';
    case 'recruiter':
      return '/recruiter/dashboard';
    case 'interviewer':
      return '/interviewer/dashboard';
  }
}

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

export type AuthFailureKind =
  | 'database-unavailable'
  | 'invalid-credentials'
  | 'account-exists'
  | 'validation'
  | 'security-check'
  | 'rate-limited'
  | 'unreachable'
  | 'server-error';

export interface AuthFailure {
  ok: false;
  kind: AuthFailureKind;
  message: string;
  retryAfterSeconds?: number;
}

interface ApiEnvelope<T> {
  success: true;
  data: T;
}

@Injectable({ providedIn: 'root' })
export class AuthApiService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly csrf = inject(CsrfService);
  private readonly userState = signal<SessionUser | null>(null);
  private sessionRequest: Promise<SessionUser | null> | null = null;

  readonly currentUser = this.userState.asReadonly();

  async login(email: string, password: string): Promise<AuthFailure | null> {
    try {
      const response = await this.csrf.protect(() =>
        this.http.post<ApiEnvelope<SessionUser>>('/api/auth/login', { email, password })
      );
      return this.acceptUser(response.data);
    } catch (error) {
      return this.toFailure(error);
    }
  }

  async register(name: string, email: string, password: string): Promise<AuthFailure | null> {
    try {
      const response = await this.csrf.protect(() =>
        this.http.post<ApiEnvelope<SessionUser>>('/api/auth/register', { name, email, password })
      );
      return this.acceptUser(response.data);
    } catch (error) {
      return this.toFailure(error);
    }
  }

  async refreshSession(): Promise<SessionUser | null> {
    if (this.sessionRequest) return this.sessionRequest;
    this.sessionRequest = firstValueFrom(
      this.http.get<ApiEnvelope<SessionUser>>('/api/auth/me')
    )
      .then((response) => {
        const user = this.parseUser(response.data);
        this.userState.set(user);
        return user;
      })
      .catch((error: unknown) => {
        if (error instanceof HttpErrorResponse && error.status === 401) {
          this.userState.set(null);
        }
        return null;
      })
      .finally(() => {
        this.sessionRequest = null;
      });
    return this.sessionRequest;
  }

  async handleUnauthorized(error: unknown): Promise<boolean> {
    if (!(error instanceof HttpErrorResponse) || error.status !== 401) return false;
    await this.refreshSession();
    if (this.currentUser()) return false;
    await this.router.navigateByUrl('/');
    return true;
  }

  async logout(): Promise<void> {
    await this.csrf.protect(() => this.http.post('/api/auth/logout', {}));
    this.userState.set(null);
  }

  private acceptUser(value: unknown): AuthFailure | null {
    const user = this.parseUser(value);
    if (!user) {
      return {
        ok: false,
        kind: 'server-error',
        message: 'The server response was unexpected. You have not been signed in.',
      };
    }
    this.userState.set(user);
    return null;
  }

  private parseUser(value: unknown): SessionUser | null {
    if (!value || typeof value !== 'object') return null;
    const user = value as Partial<SessionUser>;
    const role = user.role;
    if (
      typeof user.id !== 'string' ||
      typeof user.name !== 'string' ||
      typeof user.email !== 'string' ||
      (role !== 'candidate' && role !== 'recruiter' && role !== 'admin' && role !== 'interviewer')
    ) {
      return null;
    }
    return { id: user.id, name: user.name, email: user.email, role };
  }

  private toFailure(error: unknown): AuthFailure {
    if (!(error instanceof HttpErrorResponse)) {
      return {
        ok: false,
        kind: 'unreachable',
        message: 'Cannot reach the server. Check your connection and try again.',
      };
    }
    const body = error.error as { code?: string; message?: string; retryAfterSeconds?: number } | null;
    switch (error.status) {
      case 0:
        return { ok: false, kind: 'unreachable', message: 'Cannot reach the server. Check your connection and try again.' };
      case 400:
        return { ok: false, kind: 'validation', message: body?.message || 'Check the information and try again.' };
      case 401:
        return { ok: false, kind: 'invalid-credentials', message: 'The email or password is incorrect.' };
      case 403:
        return body?.code === 'CSRF_INVALID' || body?.code === 'ORIGIN_NOT_ALLOWED'
          ? { ok: false, kind: 'security-check', message: 'The security check failed. Reload the page and try again.' }
          : { ok: false, kind: 'server-error', message: 'You are not allowed to do that.' };
      case 409:
        return { ok: false, kind: 'account-exists', message: body?.message || 'An account with that email already exists.' };
      case 429:
        return { ok: false, kind: 'rate-limited', message: 'Too many attempts. Please wait before trying again.' };
      case 503:
        return {
          ok: false,
          kind: 'database-unavailable',
          message: 'The database is currently unavailable. Please try again shortly.',
          retryAfterSeconds: typeof body?.retryAfterSeconds === 'number' ? body.retryAfterSeconds : undefined,
        };
      default:
        return { ok: false, kind: 'server-error', message: 'Something went wrong on the server. Please try again.' };
    }
  }
}
