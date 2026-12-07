import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthApiService } from '../core/auth-api.service';
import {
  apiErrorMessage, Application, ApplicationStatus, isJobExpired, Job, RecruitmentApiService,
} from '../core/recruitment-api.service';
import { PieChartComponent, PieChartItem } from './pie-chart.component';

const APPLICATION_STATUSES: { value: ApplicationStatus; label: string }[] = [
  { value: 'submitted', label: 'Submitted' },
  { value: 'under_review', label: 'Under review' },
  { value: 'shortlisted', label: 'Shortlisted' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'accepted', label: 'Accepted' },
];

@Component({
  selector: 'app-recruiter-dashboard',
  standalone: true,
  imports: [DatePipe, RouterLink, PieChartComponent],
  template: `
    <section class="dashboard recruiter-dashboard">
      <header class="dashboard__heading recruiter-dashboard__hero">
        <div>
          <p class="dashboard__eyebrow"><span class="eyebrow-dot"></span>{{ auth.currentUser()?.role === 'admin' ? 'ADMIN WORKSPACE' : 'RECRUITER WORKSPACE' }}</p>
          <h1>Good to see you, {{ firstName() }} <span class="heading-wave">✦</span></h1>
          <p>Here’s what’s happening across your hiring pipeline today.</p>
        </div>
        <div class="recruiter-dashboard__hero-actions">
          <a class="btn btn--secondary" [routerLink]="jobsPath()">View jobs <span aria-hidden="true">↗</span></a>
          <a class="btn btn--primary" [routerLink]="newJobPath()"><span aria-hidden="true">＋</span> Create a job</a>
        </div>
      </header>

      @if (loading()) {
        <div class="dashboard-loading"><span class="loading-orb"></span><strong>Preparing your workspace</strong><small>Loading live recruitment data…</small></div>
      } @else if (error()) {
        <div class="alert alert--error dashboard-error" role="alert">
          <span>{{ error() }}</span><button class="btn btn--secondary btn--small" type="button" (click)="reload()">Try again</button>
        </div>
      } @else {
        <div class="dashboard-section-heading">
          <div><h2>Hiring overview</h2><p>Your recruitment activity at a glance</p></div>
          <span class="dashboard-live"><span></span> Live workspace data</span>
        </div>

        <div class="metric-grid recruiter-dashboard__metrics" aria-label="Recruiter summary">
          <article class="metric-card metric-card--blue">
            <div class="metric-card__top"><span class="metric-card__icon">▦</span><span class="metric-card__trend">ALL TIME</span></div>
            <span class="metric-card__label">Total jobs</span><strong class="metric-card__value">{{ metrics().totalJobs }}</strong>
            <span class="metric-card__hint">Created in your workspace</span>
          </article>
          <article class="metric-card metric-card--green">
            <div class="metric-card__top"><span class="metric-card__icon">◉</span><span class="metric-card__trend">ACTIVE</span></div>
            <span class="metric-card__label">Active jobs</span><strong class="metric-card__value">{{ metrics().openJobs }}</strong>
            <span class="metric-card__hint">Open and within deadline</span>
          </article>
          <article class="metric-card metric-card--violet">
            <div class="metric-card__top"><span class="metric-card__icon">♧</span><span class="metric-card__trend">TOTAL RECEIVED</span></div>
            <span class="metric-card__label">Applications</span><strong class="metric-card__value">{{ metrics().totalApplications }}</strong>
            <span class="metric-card__hint">Across jobs you manage</span>
          </article>
          <article class="metric-card metric-card--amber">
            <div class="metric-card__top"><span class="metric-card__icon">◷</span><span class="metric-card__trend">NEEDS ACTION</span></div>
            <span class="metric-card__label">Awaiting review</span><strong class="metric-card__value">{{ metrics().needsReview }}</strong>
            <span class="metric-card__hint">Submitted or under review</span>
          </article>
          <article class="metric-card metric-card--teal">
            <div class="metric-card__top"><span class="metric-card__icon">✧</span><span class="metric-card__trend">IN PIPELINE</span></div>
            <span class="metric-card__label">Shortlisted</span><strong class="metric-card__value">{{ metrics().shortlisted }}</strong>
            <span class="metric-card__hint">Candidates in your shortlist</span>
          </article>
          <article class="metric-card metric-card--slate">
            <div class="metric-card__top"><span class="metric-card__icon">✓</span><span class="metric-card__trend">INACTIVE</span></div>
            <span class="metric-card__label">Closed or expired</span><strong class="metric-card__value">{{ metrics().closedOrExpired }}</strong>
            <span class="metric-card__hint">No longer accepting applicants</span>
          </article>
        </div>

        <section class="analytics-grid" aria-label="Recruitment analytics">
          <article class="panel analytics-panel">
            <div class="panel__heading">
              <div><p class="panel__eyebrow">PIPELINE HEALTH</p><h2>Application status</h2><p>Live distribution across your vacancies</p></div>
              <span class="analytics-period">All time</span>
            </div>
            @if (applications().length) {
              <app-pie-chart [items]="statusChart()" [total]="applications().length" [interactive]="true" (selectionChange)="selectStatus($event)" />
            } @else {
              <div class="empty-state empty-state--dashboard"><span class="empty-state__icon">◔</span><strong>Your pipeline is ready</strong><p>Application status analytics will appear when candidates apply.</p></div>
            }
          </article>
          <article class="panel analytics-panel">
            <div class="panel__heading">
              <div><p class="panel__eyebrow">JOB PERFORMANCE</p><h2>Applications by job</h2><p>Which openings attract candidates</p></div>
              <a class="text-link" [routerLink]="jobsPath()">View jobs →</a>
            </div>
            @if (applications().length) {
              <div class="job-funnel-chart" role="list" aria-label="Application counts by job">
                @for (item of jobChart(); track item.label) {
                  <div class="job-funnel-chart__row" role="listitem"><div class="job-funnel-chart__meta"><span>{{ item.label }}</span><strong>{{ item.value }}</strong></div><div class="job-funnel-chart__track"><span [style.width.%]="jobBarWidth(item.value)"></span></div></div>
                }
              </div>
            } @else {
              <div class="empty-state empty-state--dashboard"><span class="empty-state__icon">◉</span><strong>No job activity yet</strong><p>Publish a vacancy and share it to see application distribution.</p></div>
            }
          </article>
        </section>

        <div class="recruiter-dashboard__columns">
          <section class="panel dashboard__section" aria-labelledby="recent-jobs-title">
            <div class="panel__heading">
              <div><p class="panel__eyebrow">YOUR OPENINGS</p><h2 id="recent-jobs-title">Recent jobs</h2><p>{{ jobs().length }} total job listings</p></div>
              <a class="text-link" [routerLink]="jobsPath()">Manage jobs <span aria-hidden="true">→</span></a>
            </div>
            @if (recentJobs().length) {
              <div class="recruiter-dashboard__list">
                @for (job of recentJobs(); track job._id) {
                  <article class="recruiter-dashboard__row">
                    <span class="job-row__mark">{{ job.title.charAt(0).toUpperCase() }}</span>
                    <div class="recruiter-dashboard__row-main"><strong>{{ job.title }}</strong><span>{{ job.organization }} · {{ job.location }}</span></div>
                    <div class="recruiter-dashboard__row-actions">
                      <span class="status-badge" [class.status-badge--open]="jobStatus(job) === 'open'" [class.status-badge--expired]="jobStatus(job) === 'expired'">{{ jobStatus(job) }}</span>
                      <span class="muted">{{ applicationCount(job) }} applicants</span>
                      <a class="icon-link" [routerLink]="applicantsPath(job._id)" [attr.aria-label]="'View applicants for ' + job.title">→</a>
                    </div>
                  </article>
                }
              </div>
            } @else {
              <div class="empty-state"><strong>No jobs created yet</strong><p>Create your first opening to start receiving applications.</p><a class="btn btn--primary btn--small" [routerLink]="newJobPath()">Create a job</a></div>
            }
          </section>

          <section class="panel dashboard__section" aria-labelledby="recent-applications-title">
            <div class="panel__heading">
              <div><p class="panel__eyebrow">LATEST ACTIVITY</p><h2 id="recent-applications-title">Recent applications</h2><p>Latest candidate activity across your jobs.</p></div>
              <a class="text-link" [routerLink]="applicationsPath()">All applicants <span aria-hidden="true">→</span></a>
            </div>
            @if (recentApplications().length) {
              <div class="recruiter-dashboard__list">
                @for (application of recentApplications(); track application._id) {
                  <article class="recruiter-dashboard__row">
                    <span class="candidate-row__avatar">{{ (application.candidate?.name || 'C').charAt(0).toUpperCase() }}</span>
                    <div class="recruiter-dashboard__row-main"><strong>{{ application.candidate?.name || 'Candidate' }}</strong><span>{{ application.job?.title || 'Job unavailable' }} · {{ application.createdAt | date: 'mediumDate' }}</span></div>
                    <span class="status-badge" [class]="statusClass(application.status)">{{ formatStatus(application.status) }}</span>
                  </article>
                }
              </div>
            } @else {
              <div class="empty-state"><strong>No applications yet</strong><p>New candidate submissions will appear here.</p></div>
            }
          </section>
        </div>
      }
    </section>
  `,
})
export class RecruiterDashboardComponent implements OnInit {
  private readonly api = inject(RecruitmentApiService);
  protected readonly auth = inject(AuthApiService);
  readonly jobs = signal<Job[]>([]);
  readonly applications = signal<Application[]>([]);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly recentJobs = computed(() => this.jobs().slice(0, 5));
  readonly selectedStatus = signal<string | null>(null);
  readonly recentApplications = computed(() => { const selected = this.selectedStatus(); const rows = selected ? this.applications().filter(a => this.statusLabel(a.status) === selected) : this.applications(); return rows.slice(0, 6); });
  readonly metrics = computed(() => {
    const jobs = this.jobs();
    const applications = this.applications();
    return {
      totalJobs: jobs.length,
      openJobs: jobs.filter((job) => job.status === 'open' && !isJobExpired(job)).length,
      closedOrExpired: jobs.filter((job) => job.status === 'closed' || isJobExpired(job)).length,
      totalApplications: applications.length,
      needsReview: applications.filter((application) => application.status === 'submitted' || application.status === 'under_review').length,
      shortlisted: applications.filter((application) => application.status === 'shortlisted').length,
    };
  });
  readonly statusChart = computed<PieChartItem[]>(() => APPLICATION_STATUSES.map((status) => ({
    label: status.label,
    value: this.applications().filter((application) => application.status === status.value).length,
  })).filter((item) => item.value > 0));
  readonly jobChart = computed<PieChartItem[]>(() => {
    const counts = new Map<string, number>();
    for (const application of this.applications()) {
      const title = application.job?.title || 'Other / unavailable';
      counts.set(title, (counts.get(title) || 0) + 1);
    }
    const ranked = [...counts.entries()].map(([label, value]) => ({ label, value }))
      .sort((a, b) => b.value - a.value);
    const top = ranked.slice(0, 5);
    const remainder = ranked.slice(5).reduce((sum, item) => sum + item.value, 0);
    if (remainder) top.push({ label: 'Other jobs', value: remainder });
    return top;
  });

  async ngOnInit(): Promise<void> { await this.reload(); }
  async reload(): Promise<void> {
    this.loading.set(true); this.error.set('');
    try {
      const [jobs, applications] = await Promise.all([this.api.listRecruiterJobs(), this.api.listRecruiterApplications()]);
      this.jobs.set(jobs); this.applications.set(applications);
    } catch (error: unknown) {
      await this.auth.handleUnauthorized(error);
      this.error.set(apiErrorMessage(error));
    } finally { this.loading.set(false); }
  }
  protected firstName(): string { return (this.auth.currentUser()?.name || 'there').trim().split(/\s+/)[0]; }
  protected jobsPath(): string { return this.auth.currentUser()?.role === 'admin' ? '/admin/jobs' : '/recruiter/jobs'; }
  protected newJobPath(): string { return this.auth.currentUser()?.role === 'admin' ? '/admin/jobs/new' : '/recruiter/jobs/new'; }
  protected applicationsPath(): string { return this.auth.currentUser()?.role === 'admin' ? '/admin/applications' : '/recruiter/applications'; }
  protected applicantsPath(jobId: string): string { return `${this.auth.currentUser()?.role === 'admin' ? '/admin' : '/recruiter'}/jobs/${encodeURIComponent(jobId)}/applicants`; }
  protected applicationCount(job: Job): number { return this.applications().filter((application) => application.job?._id === job._id).length; }
  protected jobStatus(job: Job): string { return job.status === 'open' && isJobExpired(job) ? 'expired' : job.status; }
  protected formatStatus(status: ApplicationStatus): string { return status.replaceAll('_', ' '); }
  protected statusLabel(status: ApplicationStatus): string { return APPLICATION_STATUSES.find(x => x.value === status)?.label || status; }
  protected selectStatus(label: string | null): void { this.selectedStatus.set(label); }
  protected jobBarWidth(value: number): number { const max = Math.max(1, ...this.jobChart().map(item => item.value)); return Math.round(value / max * 100); }
  protected statusClass(status: ApplicationStatus): string { return `status-badge--${status.replaceAll('_', '-')}`; }
}
