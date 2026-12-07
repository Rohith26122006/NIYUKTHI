import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-not-found',
  standalone: true,
  imports: [RouterLink],
  template: `
    <section class="auth-card">
      <h1 class="auth-card__title">Page not found</h1>
      <p class="auth-card__lead">The page you asked for does not exist.</p>
      <a routerLink="/" class="btn btn--secondary">Go to sign in</a>
    </section>
  `,
})
export class NotFoundComponent {}
