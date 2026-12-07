import { DOCUMENT, Location } from '@angular/common';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { AuthApiService, dashboardPathForRole } from './core/auth-api.service';
import { CsrfService } from './core/csrf.service';
import { StatusService } from './core/status.service';
import { StatusBannerComponent } from './shell/status-banner.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, RouterOutlet, StatusBannerComponent],
  template: `
    <a class="skip-link" href="#main">Skip to main content</a>
    @if (!shellUser()) {
      <button class="theme-toggle theme-toggle--public" type="button" (click)="toggleTheme()" [attr.aria-label]="theme() === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'" [attr.aria-pressed]="theme() === 'dark'"><span aria-hidden="true">{{ theme() === 'dark' ? '☀' : '☾' }}</span><span>{{ theme() === 'dark' ? 'Light mode' : 'Dark mode' }}</span></button>
    }
    <div class="app-shell"
      [class.app-shell--signed-in]="shellUser()"
      [class.app-shell--public]="!shellUser()"
      (keydown.escape)="closeNavigation()">
      @if (shellUser(); as user) {
        @if (navigationOpen()) {
          <button class="sidebar-backdrop" type="button" aria-label="Close navigation" (click)="closeNavigation()"></button>
        }
        <aside class="sidebar" [class.sidebar--open]="navigationOpen()" aria-label="Main navigation">
          <a class="sidebar__brand" [routerLink]="dashboardPath(user.role)" (click)="closeNavigation()">
            <span class="brand-mark" aria-hidden="true">N</span>
            <span class="brand-copy"><strong>NIYUKTHI</strong><small>Talent acquisition platform</small></span>
          </a>

          <div class="sidebar__workspace">
            <span class="sidebar__workspace-dot"></span>
            <span>Workspace</span>
            <span class="sidebar__workspace-role">{{ user.role }}</span>
          </div>

          <nav id="primary-navigation" class="sidebar__links">
            <a routerLink="/inbox" (click)="closeNavigation()" routerLinkActive="is-active"><span class="nav-icon" aria-hidden="true">♢</span><span>Notifications</span></a>
            <span class="sidebar__section-label">OVERVIEW</span>
            <a [routerLink]="dashboardPath(user.role)" fragment="main" (click)="closeNavigation()" routerLinkActive="is-active" [routerLinkActiveOptions]="{ exact: true }">
              <span class="nav-icon" aria-hidden="true">⌂</span><span>Dashboard</span>
            </a>
            @if (user.role === 'candidate') {
              <span class="sidebar__section-label">OPPORTUNITIES</span>
              <a routerLink="/candidate/jobs" (click)="closeNavigation()" routerLinkActive="is-active"><span class="nav-icon" aria-hidden="true">⌕</span><span>Find jobs</span></a>
              <a routerLink="/candidate/applications" (click)="closeNavigation()" routerLinkActive="is-active"><span class="nav-icon" aria-hidden="true">▤</span><span>My applications</span></a>
              <a routerLink="/candidate/profile" (click)="closeNavigation()" routerLinkActive="is-active"><span class="nav-icon" aria-hidden="true">◎</span><span>My profile</span></a>
              <a routerLink="/candidate/documents" (click)="closeNavigation()" routerLinkActive="is-active"><span class="nav-icon" aria-hidden="true">▤</span><span>Document centre</span></a>
            } @else if (user.role === 'interviewer') {
              <span class="sidebar__section-label">INTERVIEWS</span>
              <a routerLink="/interviewer/dashboard" (click)="closeNavigation()" routerLinkActive="is-active"><span class="nav-icon" aria-hidden="true">▣</span><span>My interviews</span></a>
            } @else {
              <span class="sidebar__section-label">RECRUITMENT</span>
              @if (user.role === 'recruiter') {
                <a routerLink="/recruiter/jobs/new" (click)="closeNavigation()" routerLinkActive="is-active"><span class="nav-icon" aria-hidden="true">＋</span><span>Post a job</span></a>
                <a routerLink="/recruiter/jobs" (click)="closeNavigation()" routerLinkActive="is-active"><span class="nav-icon" aria-hidden="true">▦</span><span>Manage jobs</span></a>
                <a routerLink="/recruiter/applications" (click)="closeNavigation()" routerLinkActive="is-active"><span class="nav-icon" aria-hidden="true">♧</span><span>Applicants</span></a>
              } @else {
                <a routerLink="/admin/jobs/new" (click)="closeNavigation()" routerLinkActive="is-active"><span class="nav-icon" aria-hidden="true">＋</span><span>Post a job</span></a>
                <a routerLink="/admin/jobs" (click)="closeNavigation()" routerLinkActive="is-active"><span class="nav-icon" aria-hidden="true">▦</span><span>Manage jobs</span></a>
                <a routerLink="/admin/applications" (click)="closeNavigation()" routerLinkActive="is-active"><span class="nav-icon" aria-hidden="true">♧</span><span>Applications</span></a>
                <a routerLink="/admin/offers" (click)="closeNavigation()" routerLinkActive="is-active"><span class="nav-icon" aria-hidden="true">✓</span><span>Offer approvals</span></a>
              }
            }
          </nav>

          <div class="sidebar__account">
            <span class="avatar-mark" aria-hidden="true">{{ user.name.charAt(0).toUpperCase() }}</span>
            <span class="sidebar__identity"><strong>{{ user.name }}</strong><small>{{ user.role }} account</small></span>
            <span class="sidebar__account-status" title="Signed in"></span>
          </div>
        </aside>
      }

      <div class="app-shell__main">
        @if (shellUser(); as user) {
          <header class="app-topbar">
            <div class="topbar__left">
              <button class="menu-toggle" type="button"
                [attr.aria-label]="navigationOpen() ? 'Close navigation' : 'Open navigation'"
                [attr.aria-expanded]="navigationOpen()" aria-controls="primary-navigation"
                (click)="toggleNavigation()"><span></span><span></span><span></span></button>
              <div class="topbar__context">
                <span class="topbar__context-label">NIYUKTHI WORKSPACE</span>
                <strong>{{ user.role === 'candidate' ? 'Candidate portal' : user.role === 'interviewer' ? 'Interviewer workspace' : 'Recruitment workspace' }}</strong>
              </div>
            </div>
            <div class="topbar__actions">
              <button class="theme-toggle" type="button" (click)="toggleTheme()" [attr.aria-label]="theme() === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'" [attr.aria-pressed]="theme() === 'dark'"><span aria-hidden="true">{{ theme() === 'dark' ? '☀' : '☾' }}</span><span>{{ theme() === 'dark' ? 'Light mode' : 'Dark mode' }}</span></button>
              <span class="topbar__secure"><span></span> Secure session</span>
              <div class="topbar__identity">
                <span class="topbar__avatar">{{ user.name.charAt(0).toUpperCase() }}</span>
                <span class="topbar__user-copy"><strong>{{ user.name }}</strong><small>{{ user.role }}</small></span>
              </div>
              <button class="btn btn--secondary btn--small topbar__signout" type="button" (click)="signOut()">Sign out</button>
            </div>
          </header>
        }

        @if (shellUser()) { <app-status-banner /> }
        @if (logoutError()) { <p class="alert alert--error app-main__alert" role="alert">{{ logoutError() }}</p> }
        <main id="main" class="app-main" tabindex="-1"><router-outlet /></main>
        @if (shellUser()) {
          <footer class="app-footer"><span>© {{ currentYear }} NIYUKTHI</span><span>Recruitment, thoughtfully organized.</span></footer>
        }
      </div>
    </div>
  `,
})
export class AppComponent {
  protected readonly auth = inject(AuthApiService);
  private readonly router = inject(Router);
  private readonly publicRoute = signal(true);
  protected readonly shellUser = computed(() => this.publicRoute() ? null : this.auth.currentUser());
  private readonly location = inject(Location);
  private readonly document = inject(DOCUMENT);
  protected readonly theme = signal<'light' | 'dark'>(this.readSavedTheme());
  protected readonly logoutError = signal('');
  protected readonly navigationOpen = signal(false);
  protected readonly currentYear = new Date().getFullYear();
  protected dashboardPath = dashboardPathForRole;

  constructor() {
    effect(() => {
      const value = this.theme();
      this.document.documentElement.setAttribute('data-theme', value);
      try { localStorage.setItem('niyukthi-theme', value); } catch { /* storage may be unavailable */ }
    });
    this.publicRoute.set(this.isPublicUrl(this.router.url));
    this.router.events.pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd))
      .subscribe((event) => {
        this.publicRoute.set(this.isPublicUrl(event.urlAfterRedirects));
        this.closeNavigation();
      });
    inject(StatusService).start();
    void this.restoreSession();
    inject(CsrfService).ensure().catch(() => undefined);
  }

  private async restoreSession(): Promise<void> {
    const user = await this.auth.refreshSession();
    if (!user) return;
    const url = this.location.path().split('?')[0];
    if (url === '/' || url === '/login' || url === '/register') {
      await this.router.navigate([dashboardPathForRole(user.role)]);
    }
  }

  private isPublicUrl(url: string): boolean {
    const path = url.split('?')[0].split('#')[0];
    return path === '/' || path === '/login' || path === '/register';
  }

  private readSavedTheme(): 'light' | 'dark' {
    try { return localStorage.getItem('niyukthi-theme') === 'dark' ? 'dark' : 'light'; }
    catch { return 'light'; }
  }

  protected toggleTheme(): void { this.theme.update(value => value === 'dark' ? 'light' : 'dark'); }
  protected toggleNavigation(): void { this.navigationOpen.update((open) => !open); }
  protected closeNavigation(): void { this.navigationOpen.set(false); }

  protected async signOut(): Promise<void> {
    this.closeNavigation();
    this.logoutError.set('');
    try {
      await this.auth.logout();
      await this.router.navigate(['/']);
    } catch {
      this.logoutError.set('Sign-out could not be completed. Check the server connection and try again.');
    }
  }
}
