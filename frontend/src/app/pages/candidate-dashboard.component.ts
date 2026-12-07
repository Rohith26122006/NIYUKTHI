import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PieChartComponent, PieChartItem } from './pie-chart.component';
import { AuthApiService } from '../core/auth-api.service';
import {
  apiErrorMessage,
  Application,
  ApplicationStatus,
  ProfileCompletion,
  isJobExpired,
  Job,
  RecruitmentApiService,
} from '../core/recruitment-api.service';

const STATUS_LABELS: Record<ApplicationStatus, string> = {
  submitted: 'Submitted',
  under_review: 'Under review',
  shortlisted: 'Shortlisted',
  rejected: 'Rejected',
  accepted: 'Accepted',
};

@Component({
  selector: 'app-candidate-dashboard',
  standalone: true,
  imports: [DatePipe, RouterLink, PieChartComponent],
  template: `
    <section class="dashboard candidate-dashboard">
      <header class="dashboard__heading candidate-welcome">
        <div>
          <p class="dashboard__eyebrow">Candidate workspace</p>
          <h1>Welcome back, {{ auth.currentUser()?.name || 'Candidate' }}</h1>
          <p>Your applications and opportunities, all in one place.</p>
        </div>
        <div class="table-actions">
          <a class="btn btn--secondary" routerLink="/candidate/applications">Track applications</a>
          <a class="btn btn--primary" routerLink="/candidate/jobs">Explore jobs</a>
        </div>
      </header>

      @if (loading()) {
        <div class="loading-panel" role="status">Loading your candidate overview…</div>
      } @else if (error()) {
        <div class="alert alert--error" role="alert">
          <span>{{ error() }}</span>
          <button class="btn btn--secondary btn--small" type="button" (click)="reload()">Try again</button>
        </div>
      } @else {
        @if (profileCompletion(); as completion) {
          <section class="panel candidate-profile-summary">
            <div class="panel__heading"><div><p class="panel__eyebrow">PROFILE READINESS</p><h2>Profile completeness</h2><p>Reach 80% to unlock job applications.</p></div><strong class="candidate-profile-summary__score">{{ completion.total }}%</strong></div>
            <div class="profile-progress__track"><span [style.width.%]="completion.total"></span></div>
            <div class="candidate-profile-summary__footer"><span>{{ completion.eligible ? 'You are ready to apply.' : completion.missing[0] || 'Complete your profile.' }}</span><a class="text-link" routerLink="/candidate/profile">Complete profile →</a></div>
          </section>
        }

        <section class="metric-grid" aria-label="Your recruitment summary">
          <article class="metric-card">
            <span class="metric-card__label">Applications</span>
            <strong class="metric-card__value">{{ metrics().total }}</strong>
            <span class="metric-card__hint">All submitted applications</span>
          </article>
          <article class="metric-card">
            <span class="metric-card__label">Pending</span>
            <strong class="metric-card__value">{{ metrics().pending }}</strong>
            <span class="metric-card__hint">Submitted or under review</span>
          </article>
          <article class="metric-card">
            <span class="metric-card__label">Shortlisted</span>
            <strong class="metric-card__value">{{ metrics().shortlisted }}</strong>
            <span class="metric-card__hint">Moved to the next stage</span>
          </article>
          <article class="metric-card">
            <span class="metric-card__label">Rejected</span>
            <strong class="metric-card__value">{{ metrics().rejected }}</strong>
            <span class="metric-card__hint">Updated by recruiters</span>
          </article>
          <article class="metric-card metric-card--accent">
            <span class="metric-card__label">Open opportunities</span>
            <strong class="metric-card__value">{{ metrics().openJobs }}</strong>
            <span class="metric-card__hint">Currently listed on NIYUKTHI</span>
          </article>
        </section>

        <section class="panel analytics-panel candidate-analytics" aria-labelledby="candidate-analytics-title">
          <div class="panel__heading"><div><p class="panel__eyebrow">YOUR APPLICATION JOURNEY</p><h2 id="candidate-analytics-title">Application insights</h2><p>Explore how your applications are progressing. Select a status to focus the chart.</p></div><a class="text-link" routerLink="/candidate/applications">View details →</a></div>
          @if (applications().length) { <app-pie-chart [items]="statusChart()" [total]="applications().length" [interactive]="true" (selectionChange)="onStatusSelection($event)" /> }
          @else { <div class="empty-state empty-state--dashboard"><strong>Your insights will appear here</strong><p>Apply to jobs to see your application distribution.</p><a class="btn btn--primary" routerLink="/candidate/jobs">Explore jobs</a></div> }
        </section>

        <section class="panel dashboard__section" aria-labelledby="recent-applications-title">
          <div class="panel__heading">
            <div>
              <p class="dashboard__eyebrow">Your activity</p>
              <h2 id="recent-applications-title">Recent applications</h2>
              <p>Latest application updates from recruiters.</p>
            </div>
            @if (applications().length > 0) {
              <a class="text-link" routerLink="/candidate/applications">View all applications</a>
            }
          </div>

          @if (applications().length === 0) {
            <div class="empty-state empty-state--centered">
              <strong>Your next opportunity starts here.</strong>
              <p>You have not applied to a job yet. Browse current openings when you are ready.</p>
              <a class="btn btn--primary" routerLink="/candidate/jobs">Browse jobs</a>
            </div>
          } @else {
            <div class="application-list">
              @for (application of recentApplications(); track application._id) {
                <article class="application-row">
                  <div class="application-row__main">
                    <a class="application-row__title" [routerLink]="jobDetailsLink(application)">
                      {{ application.job?.title || 'Job no longer available' }}
                    </a>
                    <span class="muted">{{ application.job?.organization || 'Organization unavailable' }}</span>
                  </div>
                  <span class="status-badge" [class]="statusClass(application.status)">
                    {{ statusLabel(application.status) }}
                  </span>
                  <time class="application-row__date" [attr.datetime]="application.createdAt">
                    Applied {{ application.createdAt | date: 'mediumDate' }}
                  </time>
                </article>
              }
            </div>
          }
        </section>

        <section class="dashboard-shortcuts" aria-label="Candidate quick actions">
          <a class="shortcut-card" routerLink="/candidate/jobs">
            <span class="shortcut-card__icon" aria-hidden="true">01</span>
            <span><strong>Find your next role</strong><small>Search openings by title, location, and type.</small></span>
            <span aria-hidden="true">→</span>
          </a>
          <a class="shortcut-card" routerLink="/candidate/applications">
            <span class="shortcut-card__icon" aria-hidden="true">02</span>
            <span><strong>Follow your progress</strong><small>Review the latest status of each application.</small></span>
            <span aria-hidden="true">→</span>
          </a>
        </section>
      }
    </section>
  `,
})
export class CandidateDashboardComponent implements OnInit {
  private readonly api = inject(RecruitmentApiService);
  protected readonly auth = inject(AuthApiService);
  protected readonly applications = signal<Application[]>([]);
  protected readonly jobs = signal<Job[]>([]);
  protected readonly profileCompletion = signal<ProfileCompletion | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal('');

  protected readonly selectedStatus = signal<ApplicationStatus | null>(null);
  protected readonly recentApplications = computed(() => {
    const selected = this.selectedStatus();
    const rows = selected ? this.applications().filter(application => application.status === selected) : this.applications();
    return rows.slice(0, 5);
  });
  protected readonly statusChart = computed<PieChartItem[]>(() => {
    const labels: Record<ApplicationStatus,string> = { submitted:'Submitted', under_review:'Under review', shortlisted:'Shortlisted', rejected:'Rejected', accepted:'Accepted' };
    return (Object.keys(labels) as ApplicationStatus[]).map(value => ({ label: labels[value], value: this.applications().filter(a => a.status === value).length })).filter(item => item.value > 0);
  });
  protected readonly metrics = computed(() => {
    const applications = this.applications();
    return {
      total: applications.length,
      pending: applications.filter(
        (application) => application.status === 'submitted' || application.status === 'under_review'
      ).length,
      shortlisted: applications.filter((application) => application.status === 'shortlisted').length,
      rejected: applications.filter((application) => application.status === 'rejected').length,
      openJobs: this.jobs().filter((job) => !isJobExpired(job)).length,
    };
  });

  async ngOnInit(): Promise<void> {
    await this.reload();
  }

  protected async reload(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      const [applications, jobs, completion] = await Promise.all([
        this.api.listCandidateApplications(),
        this.api.listJobs(),
        this.api.getProfileCompletion(),
      ]);
      this.applications.set(applications);
      this.jobs.set(jobs);
      this.profileCompletion.set(completion);
    } catch (error: unknown) {
      await this.auth.handleUnauthorized(error);
      this.error.set(apiErrorMessage(error));
    } finally {
      this.loading.set(false);
    }
  }

  protected onStatusSelection(label: string | null): void {
    const match = (Object.entries(STATUS_LABELS) as [ApplicationStatus, string][]).find(([, value]) => value === label);
    this.selectedStatus.set(match?.[0] ?? null);
  }

  protected statusLabel(status: ApplicationStatus): string {
    return STATUS_LABELS[status];
  }

  protected statusClass(status: ApplicationStatus): string {
    return `status-badge--${status.replaceAll('_', '-')}`;
  }

  protected jobDetailsLink(application: Application): string[] {
    return application.job?._id ? ['/candidate/jobs', application.job._id] : ['/candidate/applications'];
  }
}
