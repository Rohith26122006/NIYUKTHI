import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthApiService, AuthFailure, dashboardPathForRole } from '../core/auth-api.service';
import { StatusService } from '../core/status.service';
import { AuthBrandPanelComponent } from '../shell/auth-brand-panel.component';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [RouterLink, AuthBrandPanelComponent],
  template: `
    <div class="auth-layout">
      <app-auth-brand-panel />
      <section class="auth-card" aria-labelledby="login-title">
        <h1 id="login-title" class="auth-card__title">Sign in</h1>
        <p class="auth-card__lead">Sign in to your account.</p>

        @if (failure(); as f) {
          <div class="alert alert--error" role="alert">{{ f.message }}</div>
        }

        <form (submit)="submit($event)" novalidate>
          <div class="field">
            <label for="email">Email address</label>
            <input
              id="email"
              name="email"
              type="email"
              autocomplete="username"
              inputmode="email"
              maxlength="254"
              required
              [value]="email()"
              (input)="onEmail($event)"
              [attr.aria-invalid]="emailError() ? 'true' : null"
              [attr.aria-describedby]="emailError() ? 'email-error' : null"
            />
            @if (emailError(); as e) {
              <p id="email-error" class="field__error">{{ e }}</p>
            }
          </div>
          <div class="field">
            <label for="password">Password</label>
            <div class="password-field">
              <input
                id="password"
                name="password"
                [type]="passwordVisible() ? 'text' : 'password'"
                autocomplete="current-password"
                required
                [value]="password()"
                (input)="onPassword($event)"
                [attr.aria-invalid]="passwordError() ? 'true' : null"
                [attr.aria-describedby]="passwordError() ? 'password-error' : null"
              />
              <button
                class="password-field__toggle"
                type="button"
                aria-controls="password"
                [attr.aria-pressed]="passwordVisible()"
                [attr.aria-label]="passwordVisible() ? 'Hide password' : 'Show password'"
                (click)="togglePassword()"
              >
                {{ passwordVisible() ? 'Hide' : 'Show' }}
              </button>
            </div>
            @if (passwordError(); as e) {
              <p id="password-error" class="field__error">{{ e }}</p>
            }
          </div>
          <button type="submit" class="btn btn--primary btn--block" [disabled]="!canSubmit()">
            {{ submitting() ? 'Signing in…' : 'Sign in' }}
          </button>

          @if (!status.canAttemptAuth()) {
            <p class="hint">
              Sign-in is unavailable while the server or database is down. This button turns on again
              automatically when service is restored.
            </p>
          }
        </form>

        <p class="auth-card__footnote">
          New candidate? <a routerLink="/register">Create an account</a>.
        </p>
      </section>
    </div>
  `,
})
export class LoginComponent {
  protected readonly status = inject(StatusService);
  private readonly authApi = inject(AuthApiService);
  private readonly router = inject(Router);

  protected readonly email = signal('');
  protected readonly password = signal('');
  protected readonly passwordVisible = signal(false);
  protected readonly submitting = signal(false);
  protected readonly failure = signal<AuthFailure | null>(null);
  private readonly attempted = signal(false);

  protected readonly emailError = computed(() => {
    if (!this.attempted()) return '';
    const value = this.email().trim();
    if (!value) return 'Enter your email address.';
    return EMAIL_PATTERN.test(value) ? '' : 'Enter a valid email address.';
  });

  protected readonly passwordError = computed(() =>
    this.attempted() && !this.password() ? 'Enter your password.' : ''
  );

  protected readonly canSubmit = computed(() => this.status.canAttemptAuth() && !this.submitting());

  protected onEmail(event: Event): void {
    this.email.set((event.target as HTMLInputElement).value);
  }

  protected onPassword(event: Event): void {
    this.password.set((event.target as HTMLInputElement).value);
  }

  protected togglePassword(): void {
    this.passwordVisible.update((visible) => !visible);
  }

  protected async submit(event: Event): Promise<void> {
    event.preventDefault();
    this.attempted.set(true);
    this.failure.set(null);
    if (this.emailError() || this.passwordError() || !this.canSubmit()) return;

    this.submitting.set(true);
    try {
      const result = await this.authApi.login(this.email().trim(), this.password());
      if (!result) {
        const user = this.authApi.currentUser();
        if (user) await this.router.navigate([dashboardPathForRole(user.role)]);
        return;
      }
      this.failure.set(result);
      // The server just told us something about its health; refresh the banner now.
      if (result.kind === 'database-unavailable' || result.kind === 'unreachable') {
        void this.status.check();
      }
    } finally {
      this.submitting.set(false);
    }
  }
}
