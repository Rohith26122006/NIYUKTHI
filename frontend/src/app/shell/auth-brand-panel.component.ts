import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-auth-brand-panel',
  standalone: true,
  imports: [RouterLink],
  template: `
    <aside class="auth-brand-panel">
      <a class="auth-brand" routerLink="/" aria-label="NIYUKTHI home">
        <span class="brand-mark" aria-hidden="true">N</span>
        <span>NIYUKTHI</span>
      </a>
      <div class="auth-brand-panel__copy">
        <p class="auth-brand-panel__eyebrow">Recruitment workspace</p>
        <h2>Build stronger teams, from application to offer.</h2>
        <p>One clear workspace for candidates and recruitment teams.</p>
      </div>
      <div class="auth-brand-panel__proof" aria-label="NIYUKTHI workspace benefits">
        <span><strong>01</strong> Discover opportunities</span>
        <span><strong>02</strong> Track applications</span>
        <span><strong>03</strong> Manage hiring activity</span>
      </div>
    </aside>
  `,
})
export class AuthBrandPanelComponent {}
