import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthApiService } from '../core/auth-api.service';
import {
  apiErrorMessage,
  Application,
  ApplicationStatus,
  formatSalaryRange,
  isJobExpired,
  JobApplicants,
  RecruitmentApiService,
} from '../core/recruitment-api.service';
import { ConfirmDialogComponent } from '../shell/confirm-dialog.component';

const APPLICATION_STATUSES: { value: ApplicationStatus; label: string }[] = [
  { value: 'submitted', label: 'Submitted' },
  { value: 'under_review', label: 'Under review' },
  { value: 'shortlisted', label: 'Shortlisted' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'accepted', label: 'Accepted' },
];

@Component({
  selector: 'app-recruiter-job-applicants',
  standalone: true,
  imports: [DatePipe, FormsModule, RouterLink, ConfirmDialogComponent],
  template: `
    <section class="dashboard recruiter-applicants-page">
      <header class="dashboard__heading">
        <div>
          <p class="dashboard__eyebrow">Recruiter workspace · Job pipeline</p>
          <h1>{{ result()?.job?.title || 'Job applicants' }}</h1>
          @if (result(); as data) {
            <p>{{ data.job.organization }} · {{ data.job.location }} · {{ data.job.employmentType }}</p>
          } @else {
            <p>Review and manage candidates for this opening.</p>
          }
        </div>
        <div class="table-actions">
          <a class="btn btn--secondary" [routerLink]="jobsPath()">Manage jobs</a>
          <a class="btn btn--secondary" [routerLink]="applicationsPath()">All applicants</a>
        </div>
      </header>

      @if (loading()) {
        <div class="loading-panel" role="status">Loading job and applicant information…</div>
      } @else if (error()) {
        <div class="alert alert--error" role="alert">
          <span>{{ error() }}</span>
          <button class="btn btn--secondary btn--small" type="button" (click)="reload()">Try again</button>
        </div>
      } @else if (result(); as data) {
        @if (message()) { <p class="notice notice--success" role="status">{{ message() }}</p> }

        <section class="panel job-pipeline-summary" aria-labelledby="job-summary-title">
          <div class="panel__heading">
            <div><p class="dashboard__eyebrow">Opening summary</p><h2 id="job-summary-title">{{ data.job.title }}</h2><p>{{ data.job.organization }} · {{ data.job.location }}</p></div>
            <span class="status-badge" [class.status-badge--open]="jobStatus(data.job) === 'open'" [class.status-badge--expired]="jobStatus(data.job) === 'expired'">{{ jobStatus(data.job) }}</span>
          </div>
          <div class="job-management-details__facts">
            <p><strong>Employment:</strong> {{ data.job.employmentType }}</p>
            <p><strong>Workplace:</strong> {{ data.job.workplaceType }}</p>
            <p><strong>Salary range:</strong> {{ salaryRange(data) }}</p>
            <p><strong>Application deadline:</strong> {{ data.job.applicationDeadline ? (data.job.applicationDeadline | date: 'mediumDate':'UTC') : 'Not specified' }}</p>
            <p><strong>Applicants:</strong> {{ data.applications.length }}</p>
          </div>
          <p class="listing-card__description">{{ data.job.description }}</p>
          @if (data.job.responsibilities.length || data.job.requirements.length || data.job.skills.length) {
            <details class="job-pipeline-summary__details">
              <summary>View role requirements and skills</summary>
              <div class="job-management-details__columns">
                <div><h3>Responsibilities</h3>@if (data.job.responsibilities.length) { <ul>@for (item of data.job.responsibilities; track item) { <li>{{ item }}</li> }</ul> } @else { <p class="muted">Not specified.</p> }</div>
                <div><h3>Requirements</h3>@if (data.job.requirements.length) { <ul>@for (item of data.job.requirements; track item) { <li>{{ item }}</li> }</ul> } @else { <p class="muted">Not specified.</p> }</div>
              </div>
              @if (data.job.skills.length) { <div class="tag-list">@for (skill of data.job.skills; track skill) { <span>{{ skill }}</span> }</div> }
            </details>
          }
        </section>

        <section class="panel" aria-labelledby="applicants-title">
          <div class="panel__heading">
            <div><h2 id="applicants-title">Applicants</h2><p>{{ filtered().length }} of {{ applications().length }} applications shown</p></div>
            <div class="table-filters">
              <label class="filter-field"><span>Search candidates</span><input type="search" [value]="search()" (input)="search.set(inputValue($event))" placeholder="Candidate name or email" /></label>
              <label class="filter-field"><span>Application status</span><select [value]="statusFilter()" (change)="onStatusFilter($event)"><option value="all">All statuses</option>@for (status of statuses; track status.value) { <option [value]="status.value">{{ status.label }}</option> }</select></label>
              <label class="filter-field"><span>Sort by</span><select [value]="sortOrder()" (change)="onSort($event)"><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="name">Name A–Z</option></select></label>
            </div>
          </div>
          @if (applications().length === 0) {
            <div class="empty-state empty-state--centered"><strong>No applicants yet</strong><p>Applications for this job will appear here when candidates submit them.</p></div>
          } @else if (filtered().length === 0) {
            <div class="empty-state empty-state--centered"><strong>No applicants match these filters</strong><p>Try a different name, email or status.</p><button class="btn btn--secondary" type="button" (click)="clearFilters()">Clear filters</button></div>
          } @else {
            <div class="table-wrap"><table><thead><tr><th>Candidate</th><th>Match</th><th>Applied</th><th>Application</th><th>Status</th><th>Review</th></tr></thead><tbody>
              @for (application of filtered(); track application._id) {
                <tr>
                  <td><strong>{{ application.candidate?.name || 'Candidate' }}</strong><span class="table-subtext">{{ application.candidate?.email || 'Email unavailable' }}</span></td>
                  <td><span class="match-score" [title]="matchExplanation(application)">{{ application.matchScore ?? 0 }}% match</span></td>
                  <td>{{ application.createdAt | date: 'mediumDate' }}</td>
                  <td>{{ application.coverLetter ? 'Cover letter provided' : 'No cover letter' }}</td>
                  <td><span class="status-badge" [class]="statusClass(application.status)">{{ formatStatus(application.status) }}</span></td>
                  <td><div class="table-actions">
                    <button class="btn btn--secondary btn--small" type="button" (click)="view(application)" [attr.aria-expanded]="selected()?._id === application._id">Review</button>
                    <label class="visually-hidden" [for]="'pipeline-status-' + application._id">Change status for {{ application.candidate?.name || 'candidate' }}</label>
                    <select class="table-select" [id]="'pipeline-status-' + application._id" [value]="application.status" [disabled]="savingId() === application._id" (change)="requestStatusUpdate(application, $event)">
                      @for (status of statuses; track status.value) { <option [value]="status.value" [selected]="status.value === application.status">{{ status.label }}</option> }
                    </select>
                  </div></td>
                </tr>
              }
            </tbody></table></div>
          }
        </section>

        @if (selected(); as application) {
          <section class="panel detail-panel application-review" aria-labelledby="application-review-title">
            <div class="panel__heading"><div><p class="dashboard__eyebrow">Application review</p><h2 id="application-review-title">{{ application.candidate?.name || 'Candidate' }}</h2><p>{{ application.candidate?.email || 'Email unavailable' }} · Applied {{ application.createdAt | date: 'mediumDate' }}</p></div><button class="btn btn--secondary" type="button" (click)="selected.set(null)">Close review</button></div>
            <dl>
              <div><dt>Position</dt><dd>{{ data.job.title }}</dd></div>
              <div><dt>Organization</dt><dd>{{ data.job.organization }}</dd></div>
              <div><dt>Current status</dt><dd><span class="status-badge" [class]="statusClass(application.status)">{{ formatStatus(application.status) }}</span></dd></div>
            </dl>
            <div class="form-actions"><a class="btn btn--primary" [routerLink]="reviewPath(application._id)">Review candidate documents</a><button class="btn btn--secondary" type="button" (click)="scheduleOpen.set(!scheduleOpen())">Schedule interview</button><button class="btn btn--secondary" type="button" (click)="offerOpen.set(!offerOpen())">Prepare offer</button></div>
            @if (scheduleOpen()) {
              <div class="panel workflow-form"><h3>Schedule interview</h3>
                <label>Interviewer<select [(ngModel)]="interviewerId"><option value="">Choose interviewer</option>@for (person of interviewers(); track person.id) { <option [value]="person.id">{{person.name}} · {{person.email}}</option> }</select></label>
                <label>Date and time<input type="datetime-local" [(ngModel)]="interviewDate" /></label>
                <label>Format<select [(ngModel)]="interviewMode"><option value="online">Online</option><option value="onsite">Onsite</option><option value="phone">Phone</option></select></label>
                <label>Meeting link / location<input [(ngModel)]="interviewLocation" maxlength="300" /></label>
                <label>Notes<textarea [(ngModel)]="interviewNotes" maxlength="2000" rows="2"></textarea></label>
                <button class="btn btn--primary" type="button" (click)="scheduleInterview(application)" [disabled]="workflowSaving()">Confirm interview</button>
              </div>
            }
            @if (offerOpen()) {
              <div class="panel workflow-form"><h3>Prepare offer for admin approval</h3>
                <label>Annual salary<input type="number" min="0" [(ngModel)]="offerSalary" /></label>
                <label>Currency<select [(ngModel)]="offerCurrency"><option value="INR">INR</option><option value="USD">USD</option><option value="EUR">EUR</option></select></label>
                <label>Joining date<input type="date" [(ngModel)]="offerJoiningDate" /></label>
                <label>Notes<textarea [(ngModel)]="offerNotes" maxlength="2000" rows="2"></textarea></label>
                <button class="btn btn--primary" type="button" (click)="prepareOffer(application)" [disabled]="workflowSaving()">Submit for approval</button>
              </div>
            }
            <h3>Cover letter</h3><p class="listing-card__description application-review__letter">{{ application.coverLetter || 'No cover letter was provided.' }}</p>
          </section>
        }
      }

      <app-confirm-dialog
        [open]="pendingStatus() !== null"
        [title]="'Update application status?'"
        [message]="pendingStatusMessage()"
        confirmLabel="Update status"
        [busy]="savingId() !== null"
        (confirmed)="confirmStatusUpdate()"
        (cancelled)="pendingStatus.set(null)"
      />
    </section>
  `,
  styles: [`.workflow-form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:18px 0;padding:16px;background:var(--surface-muted);border:1px solid var(--border);border-radius:8px}.workflow-form h3,.workflow-form button{grid-column:1/-1}.workflow-form label{display:grid;gap:5px;color:var(--text-secondary)}.workflow-form input,.workflow-form select,.workflow-form textarea{width:100%;padding:9px;border:1px solid var(--border-strong);border-radius:6px;background:var(--surface);color:var(--text)}@media(max-width:700px){.workflow-form{grid-template-columns:1fr}}`],
})
export class RecruiterJobApplicantsComponent implements OnInit {
  private readonly api = inject(RecruitmentApiService);
  private readonly auth = inject(AuthApiService);
  private readonly route = inject(ActivatedRoute);
  readonly result = signal<JobApplicants | null>(null);
  readonly applications = signal<Application[]>([]);
  readonly selected = signal<Application | null>(null);
  readonly pendingStatus = signal<{ application: Application; status: ApplicationStatus } | null>(null);
  readonly statuses = APPLICATION_STATUSES;
  readonly search = signal('');
  readonly statusFilter = signal<'all' | ApplicationStatus>('all');
  readonly sortOrder = signal<'newest' | 'oldest' | 'name'>('newest');
  readonly loading = signal(true);
  readonly savingId = signal<string | null>(null);
  readonly error = signal('');
  readonly message = signal('');
  readonly scheduleOpen = signal(false);
  readonly offerOpen = signal(false);
  readonly interviewers = signal<{id:string;name:string;email:string}[]>([]);
  readonly workflowSaving = signal(false);
  interviewerId = ''; interviewDate = ''; interviewMode: 'online'|'onsite'|'phone' = 'online'; interviewLocation = ''; interviewNotes = '';
  offerSalary = 0; offerCurrency: 'INR'|'USD'|'EUR' = 'INR'; offerJoiningDate = ''; offerNotes = '';
  readonly filtered = computed(() => {
    const query = this.search().trim().toLowerCase();
    const status = this.statusFilter();
    const applications = this.applications().filter((application) =>
      (!query || `${application.candidate?.name || ''} ${application.candidate?.email || ''}`.toLowerCase().includes(query)) &&
      (status === 'all' || application.status === status)
    );
    switch (this.sortOrder()) {
      case 'oldest': return applications.sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
      case 'name': return applications.sort((a, b) =>
        (a.candidate?.name || '').localeCompare(b.candidate?.name || '')
      );
      default: return applications.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    }
  });

  async ngOnInit(): Promise<void> {
    await this.reload();
  }

  async reload(): Promise<void> {
    const jobId = this.route.snapshot.paramMap.get('jobId');
    if (!jobId) {
      this.error.set('A job identifier is required to load applicants.');
      this.loading.set(false);
      return;
    }
    this.loading.set(true);
    this.error.set('');
    try {
      const result = await this.api.listJobApplicants(jobId);
      this.result.set(result);
      this.applications.set(result.applications);
    } catch (error: unknown) {
      await this.auth.handleUnauthorized(error);
      this.result.set(null);
      this.applications.set([]);
      this.error.set(apiErrorMessage(error));
    } finally {
      this.loading.set(false);
    }
  }

  protected inputValue(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  protected onStatusFilter(event: Event): void {
    this.statusFilter.set((event.target as HTMLSelectElement).value as 'all' | ApplicationStatus);
  }

  protected onSort(event: Event): void {
    this.sortOrder.set((event.target as HTMLSelectElement).value as 'newest' | 'oldest' | 'name');
  }

  protected clearFilters(): void {
    this.search.set('');
    this.statusFilter.set('all');
  }

  protected async view(application: Application): Promise<void> {
    this.selected.set(application); this.scheduleOpen.set(false); this.offerOpen.set(false);
    try { this.interviewers.set(await this.api.listInterviewers()); } catch { this.interviewers.set([]); }
  }

  protected async scheduleInterview(application: Application): Promise<void> {
    if (!this.interviewerId || !this.interviewDate) { this.error.set('Choose an interviewer and interview date.'); return; }
    this.workflowSaving.set(true); this.error.set('');
    try { await this.api.scheduleInterview(application._id, { interviewerId: this.interviewerId, scheduledAt: new Date(this.interviewDate).toISOString(), mode: this.interviewMode, location: this.interviewLocation, notes: this.interviewNotes }); this.message.set('Interview scheduled and notifications created.'); this.scheduleOpen.set(false); }
    catch (error: unknown) { this.error.set(apiErrorMessage(error)); } finally { this.workflowSaving.set(false); }
  }

  protected async prepareOffer(application: Application): Promise<void> {
    if (!Number.isFinite(this.offerSalary) || this.offerSalary < 0 || !this.offerJoiningDate) { this.error.set('Enter a valid salary and joining date.'); return; }
    this.workflowSaving.set(true); this.error.set('');
    try { await this.api.createOffer(application._id, { salary: this.offerSalary, currency: this.offerCurrency, joiningDate: new Date(`${this.offerJoiningDate}T00:00:00`).toISOString(), notes: this.offerNotes }); this.message.set('Offer submitted to the administrator for approval.'); this.offerOpen.set(false); }
    catch (error: unknown) { this.error.set(apiErrorMessage(error)); } finally { this.workflowSaving.set(false); }
  }

  protected reviewPath(applicationId: string): string { return `${this.auth.currentUser()?.role === 'admin' ? '/admin' : '/recruiter'}/review/${encodeURIComponent(applicationId)}`; }

  protected matchExplanation(application: Application): string { const b = application.matchBreakdown; return b ? `Skills ${b.skills}% × 50% + Experience ${b.experience}% × 30% + Education ${b.education}% × 20%` : 'Match score unavailable'; }

  protected formatStatus(status: ApplicationStatus): string {
    return status.replaceAll('_', ' ');
  }

  protected statusClass(status: ApplicationStatus): string {
    return `status-badge--${status.replaceAll('_', '-')}`;
  }

  protected jobStatus(job: JobApplicants['job']): string {
    return job.status === 'open' && isJobExpired(job) ? 'expired' : job.status;
  }

  protected salaryRange(result: JobApplicants): string {
    return formatSalaryRange(result.job) || 'Not specified';
  }

  protected jobsPath(): string {
    return this.auth.currentUser()?.role === 'admin' ? '/admin/jobs' : '/recruiter/jobs';
  }

  protected applicationsPath(): string {
    return this.auth.currentUser()?.role === 'admin' ? '/admin/applications' : '/recruiter/applications';
  }

  protected pendingStatusMessage(): string {
    const pending = this.pendingStatus();
    return pending
      ? `Change ${pending.application.candidate?.name || 'this candidate'}'s application to ${this.formatStatus(pending.status)}? The candidate will see the updated status.`
      : '';
  }

  protected requestStatusUpdate(application: Application, event: Event): void {
    const select = event.target as HTMLSelectElement;
    const status = select.value as ApplicationStatus;
    select.value = application.status;
    if (status !== application.status) this.pendingStatus.set({ application, status });
  }

  protected async confirmStatusUpdate(): Promise<void> {
    const pending = this.pendingStatus();
    if (!pending) return;
    this.savingId.set(pending.application._id);
    this.error.set('');
    this.message.set('');
    try {
      const updated = await this.api.updateApplicationStatus(pending.application._id, pending.status);
      this.applications.update((items) => items.map((item) =>
        item._id === updated._id ? { ...item, status: updated.status } : item
      ));
      if (this.selected()?._id === updated._id) {
        this.selected.update((item) => item ? { ...item, status: updated.status } : null);
      }
      this.message.set('Application status updated successfully.');
    } catch (error: unknown) {
      await this.auth.handleUnauthorized(error);
      this.error.set(apiErrorMessage(error));
    } finally {
      this.pendingStatus.set(null);
      this.savingId.set(null);
    }
  }
}
