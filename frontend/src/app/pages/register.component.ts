import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthApiService, AuthFailure, dashboardPathForRole } from '../core/auth-api.service';
import { AuthBrandPanelComponent } from '../shell/auth-brand-panel.component';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [RouterLink, AuthBrandPanelComponent],
  template: `
    <div class="auth-layout">
      <app-auth-brand-panel />
      <section class="auth-card" aria-labelledby="register-title">
        <h1 id="register-title" class="auth-card__title">Create an account</h1>
        <p class="auth-card__lead">Register as a candidate to apply and track applications.</p>

        @if (failure(); as f) {
          <div class="alert alert--error" role="alert">{{ f.message }}</div>
        }

        <form (submit)="submit($event)" novalidate>
          <div class="field">
            <label for="name">Full name</label>
            <input
              id="name"
              name="name"
              autocomplete="name"
              maxlength="80"
              required
              [value]="name()"
              (input)="onName($event)"
              [attr.aria-invalid]="attempted() && name().trim().length < 2 ? 'true' : null"
              [attr.aria-describedby]="attempted() && name().trim().length < 2 ? 'name-error' : null"
            />
            @if (attempted() && name().trim().length < 2) {
              <p id="name-error" class="field__error">Enter your name (at least 2 characters).</p>
            }
          </div>
          <div class="field">
            <label for="email">Email address</label>
            <input
              id="email"
              name="email"
              type="email"
              autocomplete="email"
              maxlength="254"
              required
              [value]="email()"
              (input)="onEmail($event)"
              [attr.aria-invalid]="attempted() && !EMAIL_PATTERN.test(email().trim()) ? 'true' : null"
              [attr.aria-describedby]="attempted() && !EMAIL_PATTERN.test(email().trim()) ? 'register-email-error' : null"
            />
            @if (attempted() && !EMAIL_PATTERN.test(email().trim())) {
              <p id="register-email-error" class="field__error">Enter a valid email address.</p>
            }
          </div>
          <div class="field">
            <label for="password">Password</label>
            <div class="password-field">
              <input
                id="password"
                name="password"
                [type]="passwordVisible() ? 'text' : 'password'"
                autocomplete="new-password"
                minlength="12"
                maxlength="128"
                required
                [value]="password()"
                (input)="onPassword($event)"
                [attr.aria-invalid]="attempted() && (password().length < 12 || password().length > 128) ? 'true' : null"
                [attr.aria-describedby]="attempted() && (password().length < 12 || password().length > 128) ? 'register-password-error' : null"
              />
              <button
                class="password-field__toggle"
                type="button"
                [attr.aria-pressed]="passwordVisible()"
                [attr.aria-label]="passwordVisible() ? 'Hide password' : 'Show password'"
                (click)="togglePassword()"
              >
                {{ passwordVisible() ? 'Hide' : 'Show' }}
              </button>
            </div>
            @if (attempted() && (password().length < 12 || password().length > 128)) {
              <p id="register-password-error" class="field__error">Password must be between 12 and 128 characters.</p>
            }
          </div>
          <button class="btn btn--primary btn--block" type="submit" [disabled]="submitting()">
            {{ submitting() ? 'Creating account…' : 'Create account' }}
          </button>
        </form>

        <p class="auth-card__footnote">Already registered? <a routerLink="/">Sign in</a>.</p>
      </section>
    </div>
  `,
})
export class RegisterComponent {
  protected readonly EMAIL_PATTERN = EMAIL_PATTERN;
  private readonly auth = inject(AuthApiService);
  private readonly router = inject(Router);

  protected readonly name = signal('');
  protected readonly email = signal('');
  protected readonly password = signal('');
  protected readonly passwordVisible = signal(false);
  protected readonly attempted = signal(false);
  protected readonly submitting = signal(false);
  protected readonly failure = signal<AuthFailure | null>(null);

  protected onName(event: Event): void {
    this.name.set((event.target as HTMLInputElement).value);
  }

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
    if (
      this.name().trim().length < 2 ||
      this.name().trim().length > 80 ||
      !EMAIL_PATTERN.test(this.email().trim()) ||
      this.password().length < 12 ||
      this.password().length > 128
    ) {
      return;
    }

    this.submitting.set(true);
    try {
      const result = await this.auth.register(this.name().trim(), this.email().trim(), this.password());
      if (!result) {
        const user = this.auth.currentUser();
        if (user) await this.router.navigate([dashboardPathForRole(user.role)]);
        return;
      }
      this.failure.set(result);
    } finally {
      this.submitting.set(false);
    }
  }
}
