import { DatePipe } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthApiService } from '../core/auth-api.service';
import {
  apiErrorMessage,
  Application,
  ProfileCompletion,
  formatSalaryRange,
  isJobExpired,
  Job,
  RecruitmentApiService,
} from '../core/recruitment-api.service';

@Component({
  selector: 'app-candidate-job-details',
  standalone: true,
  imports: [DatePipe, RouterLink],
  template: `
    <section class="dashboard job-details-page">
      <nav class="breadcrumbs" aria-label="Breadcrumb">
        <a routerLink="/candidate/dashboard">Dashboard</a>
        <span aria-hidden="true">/</span>
        <a routerLink="/candidate/jobs">Find jobs</a>
        <span aria-hidden="true">/</span>
        <span aria-current="page">Job details</span>
      </nav>

      @if (loading()) {
        <div class="loading-panel" role="status">Loading job details…</div>
      } @else if (error() && !job()) {
        <section class="panel job-unavailable">
          <p class="dashboard__eyebrow">Job details</p>
          <h1>This job is unavailable</h1>
          <p class="muted">{{ error() }}</p>
          <a class="btn btn--primary" routerLink="/candidate/jobs">Browse open jobs</a>
        </section>
      } @else if (job(); as currentJob) {
        <header class="job-detail-heading">
          <div class="job-detail-heading__main">
            <a class="back-link" routerLink="/candidate/jobs">← Back to jobs</a>
            <p class="dashboard__eyebrow">Opportunity</p>
            <h1>{{ currentJob.title }}</h1>
            <p class="job-detail-heading__organization">
              {{ currentJob.organization }} <span aria-hidden="true">·</span> {{ currentJob.location }}
            </p>
          </div>
          <span
            class="status-badge"
            [class.status-badge--open]="!expired()"
            [class.status-badge--expired]="expired()"
          >
            {{ expired() ? 'Expired' : 'Open' }}
          </span>
        </header>

        @if (error()) {
          <p class="alert alert--error" role="alert">{{ error() }}</p>
        }
        @if (success()) {
          <p class="notice notice--success" role="status">{{ success() }}</p>
        }
        @if (profileGate(); as gate) {
          <div class="drawer-backdrop" role="presentation" (click)="profileGate.set(null)">
            <aside class="completion-drawer" role="dialog" aria-modal="true" aria-labelledby="profile-gate-title" (click)="$event.stopPropagation()">
              <p class="dashboard__eyebrow">APPLICATION REQUIREMENT</p>
              <h2 id="profile-gate-title">Complete your profile</h2>
              <p>Your profile is <strong>{{ gate.total }}%</strong> complete. You need at least 80% to submit this application.</p>
              <div class="profile-progress__track"><span [style.width.%]="gate.total"></span></div>
              <ul>@for (item of gate.missing; track item) { <li>{{ item }}</li> }</ul>
              <div class="form-actions"><a class="btn btn--primary" routerLink="/candidate/profile">Complete profile</a><a class="btn btn--secondary" routerLink="/candidate/documents">Upload documents</a></div>
              <button class="btn btn--secondary btn--block" type="button" (click)="profileGate.set(null)">Continue browsing</button>
            </aside>
          </div>
        }

        <div class="job-details-layout">
          <article class="panel job-description">
            <div class="job-facts">
              <div><span>Employment</span><strong>{{ currentJob.employmentType }}</strong></div>
              <div><span>Workplace</span><strong>{{ currentJob.workplaceType || 'onsite' }}</strong></div>
              @if (salaryRange(); as salary) {
                <div><span>Salary range <small>(currency not provided)</small></span><strong>{{ salary }}</strong></div>
              }
              @if (currentJob.applicationDeadline) {
                <div>
                  <span>Application deadline</span>
                  <strong [class.deadline-expired]="expired()">
                    {{ currentJob.applicationDeadline | date: 'mediumDate':'UTC' }}
                  </strong>
                </div>
              }
            </div>

            <section class="job-description__section" aria-labelledby="job-description-title">
              <h2 id="job-description-title">About the role</h2>
              <p class="listing-card__description">{{ currentJob.description }}</p>
            </section>
            @if (currentJob.responsibilities.length) {
              <section class="job-description__section" aria-labelledby="job-responsibilities-title">
                <h2 id="job-responsibilities-title">Responsibilities</h2>
                <ul>@for (item of currentJob.responsibilities; track item) { <li>{{ item }}</li> }</ul>
              </section>
            }
            @if (currentJob.requirements.length) {
              <section class="job-description__section" aria-labelledby="job-requirements-title">
                <h2 id="job-requirements-title">Requirements</h2>
                <ul>@for (item of currentJob.requirements; track item) { <li>{{ item }}</li> }</ul>
              </section>
            }
            @if (currentJob.skills.length) {
              <section class="job-description__section" aria-labelledby="job-skills-title">
                <h2 id="job-skills-title">Skills</h2>
                <div class="tag-list">@for (skill of currentJob.skills; track skill) { <span>{{ skill }}</span> }</div>
              </section>
            }
          </article>

          <aside class="panel application-panel" aria-labelledby="application-panel-title">
            <p class="dashboard__eyebrow">Next step</p>
            <h2 id="application-panel-title">Your application</h2>
            @if (existingApplication(); as application) {
              <p class="notice notice--success" role="status">You have already applied for this role.</p>
              <p>Current status: <span class="status-badge" [class]="statusClass(application.status)">{{ formatStatus(application.status) }}</span></p>
              <a class="btn btn--secondary btn--block" routerLink="/candidate/applications">View my applications</a>
            } @else if (applicationConfirmed()) {
              <p class="notice notice--success" role="status">Your application was submitted. You can review it in My Applications.</p>
              <a class="btn btn--secondary btn--block" routerLink="/candidate/applications">View my applications</a>
            } @else if (expired()) {
              <p class="alert" role="status">The application deadline has passed. This role is no longer accepting applications.</p>
              <a class="btn btn--secondary btn--block" routerLink="/candidate/jobs">Explore other jobs</a>
            } @else if (reviewing()) {
              <section class="application-review" aria-labelledby="review-title" aria-live="polite">
                <h3 id="review-title">Review before submitting</h3>
                <dl>
                  <div><dt>Position</dt><dd>{{ currentJob.title }}</dd></div>
                  <div><dt>Organization</dt><dd>{{ currentJob.organization }}</dd></div>
                  <div><dt>Cover letter</dt><dd class="application-review__letter">{{ coverLetterFor(currentJob._id) || 'No cover letter included.' }}</dd></div>
                </dl>
                <div class="form-actions">
                  <button class="btn btn--primary" type="button" [disabled]="submitting()" (click)="submitApplication(currentJob)">
                    {{ submitting() ? 'Submitting…' : 'Confirm and submit' }}
                  </button>
                  <button class="btn btn--secondary" type="button" [disabled]="submitting()" (click)="reviewing.set(false)">Edit cover letter</button>
                </div>
              </section>
            } @else {
              <p class="muted">Apply with an optional cover letter. You can review it before the final submission.</p>
              <label class="field" for="cover-letter">
                <span>Cover letter <small>(optional)</small></span>
                <textarea
                  id="cover-letter"
                  rows="7"
                  maxlength="3000"
                  [value]="coverLetterFor(currentJob._id)"
                  (input)="updateCoverLetter(currentJob._id, $event)"
                  aria-describedby="cover-letter-count"
                ></textarea>
              </label>
              <p id="cover-letter-count" class="field-hint">{{ coverLetterFor(currentJob._id).length }} / 3000 characters</p>
              <button class="btn btn--primary btn--block" type="button" [disabled]="submitting()" (click)="beginReview()">
                Review application
              </button>
            }
          </aside>
        </div>
      }
    </section>
  `,
})
export class CandidateJobDetailsComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly api = inject(RecruitmentApiService);
  private readonly auth = inject(AuthApiService);
  private requestNumber = 0;

  readonly job = signal<Job | null>(null);
  readonly applications = signal<Application[]>([]);
  readonly confirmedJobIds = signal<string[]>([]);
  readonly coverLetters = signal<Record<string, string>>({});
  readonly loading = signal(true);
  readonly submitting = signal(false);
  readonly reviewing = signal(false);
  readonly error = signal('');
  readonly success = signal('');
  readonly profileGate = signal<ProfileCompletion | null>(null);
  readonly gateLoading = signal(false);
  readonly expired = computed(() => {
    const currentJob = this.job();
    return currentJob ? isJobExpired(currentJob) : false;
  });
  readonly existingApplication = computed(() => {
    const currentJob = this.job();
    if (!currentJob) return null;
    return this.applications().find((application) => application.job?._id === currentJob._id) ?? null;
  });
  readonly applicationConfirmed = computed(() => {
    const currentJob = this.job();
    return currentJob ? this.confirmedJobIds().includes(currentJob._id) : false;
  });
  readonly salaryRange = computed(() => {
    const currentJob = this.job();
    return currentJob ? formatSalaryRange(currentJob) : null;
  });

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      void this.load(params.get('jobId'));
    });
  }

  coverLetterFor(jobId: string): string {
    return this.coverLetters()[jobId] ?? '';
  }

  updateCoverLetter(jobId: string, event: Event): void {
    const value = (event.target as HTMLTextAreaElement).value;
    this.coverLetters.update((letters) => ({ ...letters, [jobId]: value }));
  }

  beginReview(): void {
    this.error.set('');
    this.success.set('');
    this.reviewing.set(true);
  }

  async submitApplication(job: Job): Promise<void> {
    if (this.existingApplication() || this.expired()) return;
    this.gateLoading.set(true);
    try {
      const completion = await this.api.getProfileCompletion();
      if (!completion.eligible) { this.profileGate.set(completion); this.reviewing.set(false); return; }
    } catch (gateError: unknown) {
      await this.auth.handleUnauthorized(gateError);
      this.error.set(apiErrorMessage(gateError));
      return;
    } finally { this.gateLoading.set(false); }
    this.submitting.set(true);
    this.error.set('');
    this.success.set('');
    try {
      await this.api.apply(job._id, this.coverLetterFor(job._id));
      this.confirmedJobIds.update((ids) => ids.includes(job._id) ? ids : [...ids, job._id]);
      this.success.set(`Your application for ${job.title} was submitted.`);
      this.reviewing.set(false);
      this.coverLetters.update((letters) => ({ ...letters, [job._id]: '' }));
      try {
        this.applications.set(await this.api.listCandidateApplications());
      } catch (refreshError: unknown) {
        await this.auth.handleUnauthorized(refreshError);
        this.error.set('Your application was submitted, but the latest application list could not be refreshed.');
      }
    } catch (error: unknown) {
      await this.auth.handleUnauthorized(error);
      this.error.set(apiErrorMessage(error));
    } finally {
      this.submitting.set(false);
    }
  }

  formatStatus(status: Application['status']): string {
    return status.replaceAll('_', ' ');
  }

  statusClass(status: Application['status']): string {
    return `status-badge--${status.replaceAll('_', '-')}`;
  }

  private async load(jobId: string | null): Promise<void> {
    const requestNumber = ++this.requestNumber;
    this.loading.set(true);
    this.error.set('');
    this.success.set('');
    this.reviewing.set(false);
    this.job.set(null);
    if (!jobId) {
      this.error.set('A job ID was not provided.');
      this.loading.set(false);
      return;
    }
    try {
      const [job, applications] = await Promise.all([
        this.api.getJob(jobId),
        this.api.listCandidateApplications(),
      ]);
      if (requestNumber !== this.requestNumber) return;
      this.job.set(job);
      this.applications.set(applications);
    } catch (error: unknown) {
      if (requestNumber !== this.requestNumber) return;
      await this.auth.handleUnauthorized(error);
      this.error.set(apiErrorMessage(error));
    } finally {
      if (requestNumber === this.requestNumber) this.loading.set(false);
    }
  }
}
