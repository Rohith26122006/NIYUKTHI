import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthApiService } from '../core/auth-api.service';
import {
  apiErrorMessage,
  Application,
  ApplicationStatus,
  EmploymentType,
  formatSalaryRange,
  isJobExpired,
  Job,
  JobUpdate,
  NewJob,
  RecruitmentApiService,
  WorkplaceType,
} from '../core/recruitment-api.service';
import { ConfirmDialogComponent } from '../shell/confirm-dialog.component';

const STATUSES: { value: ApplicationStatus; label: string }[] = [
  { value: 'submitted', label: 'Submitted' },
  { value: 'under_review', label: 'Under review' },
  { value: 'shortlisted', label: 'Shortlisted' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'accepted', label: 'Accepted' },
];

@Component({
  selector: 'app-candidate-jobs-page',
  standalone: true,
  imports: [DatePipe, RouterLink],
  template: `
    <section class="dashboard candidate-jobs-page">
      <header class="dashboard__heading">
        <div>
          <p class="dashboard__eyebrow">Candidate workspace</p>
          <h1>Find your next opportunity</h1>
          <p>Explore real openings and find a role that fits your experience.</p>
        </div>
        <div class="table-actions">
          <a class="btn btn--secondary" routerLink="/candidate/applications">My applications</a>
          <button class="btn btn--secondary" type="button" [disabled]="loading()" (click)="reload()">Refresh listings</button>
        </div>
      </header>

      @if (loading()) {
        <div class="loading-panel" role="status">Loading open opportunities…</div>
      } @else if (error()) {
        <div class="alert alert--error" role="alert">
          <span>{{ error() }}</span>
          <button class="btn btn--secondary btn--small" type="button" (click)="reload()">Try again</button>
        </div>
      } @else {
        <section class="panel job-search-panel" aria-labelledby="job-search-title">
          <div class="panel__heading">
            <div>
              <p class="dashboard__eyebrow">Discover</p>
              <h2 id="job-search-title">Open opportunities</h2>
              <p>{{ filtered().length }} of {{ jobs().length }} listings</p>
            </div>
            <div class="table-filters">
              <label class="filter-field">
                <span>Search roles</span>
                <input type="search" placeholder="Title, organization or skill" [value]="search()" (input)="onSearch($event)" />
              </label>
              <label class="filter-field">
                <span>Location</span>
                <input type="search" placeholder="Any location" [value]="location()" (input)="onLocation($event)" />
              </label>
              <label class="filter-field">
                <span>Employment type</span>
                <select [value]="employment()" (change)="onEmployment($event)">
                  <option value="all">All types</option><option value="full-time">Full-time</option>
                  <option value="part-time">Part-time</option><option value="contract">Contract</option>
                  <option value="internship">Internship</option>
                </select>
              </label>
              <label class="filter-field">
                <span>Workplace</span>
                <select [value]="workplace()" (change)="onWorkplace($event)">
                  <option value="all">All workplaces</option><option value="onsite">Onsite</option>
                  <option value="remote">Remote</option><option value="hybrid">Hybrid</option>
                </select>
              </label>
              <label class="filter-field">
                <span>Sort by</span>
                <select [value]="sortOrder()" (change)="onSort($event)">
                  <option value="newest">Newest first</option><option value="oldest">Oldest first</option>
                  <option value="title">Title A–Z</option>
                </select>
              </label>
            </div>
          </div>
          @if (filtered().length === 0) {
            <div class="empty-state empty-state--centered">
              <strong>{{ jobs().length === 0 ? 'No open jobs are listed right now.' : 'No jobs match these filters.' }}</strong>
              <p>{{ jobs().length === 0 ? 'Check back later for new opportunities.' : 'Try a different title, location, or filter.' }}</p>
              @if (hasFilters()) {
                <button class="btn btn--secondary" type="button" (click)="clearFilters()">Clear filters</button>
              }
            </div>
          } @else {
            <div class="job-grid">
              @for (job of filtered(); track job._id) {
                <article class="listing-card job-card">
                  <div class="listing-card__heading">
                    <div class="job-card__title-wrap">
                      <h3><a [routerLink]="['/candidate/jobs', job._id]">{{ job.title }}</a></h3>
                      <p class="muted">{{ job.organization }} <span aria-hidden="true">·</span> {{ job.location }}</p>
                    </div>
                    <span
                      class="status-badge"
                      [class.status-badge--open]="!isExpired(job)"
                      [class.status-badge--expired]="isExpired(job)"
                    >{{ isExpired(job) ? 'Expired' : 'Open' }}</span>
                  </div>
                  <div class="job-card__meta">
                    <span>{{ job.employmentType }}</span><span>{{ job.workplaceType || 'onsite' }}</span>
                    @if (salaryRange(job); as salary) { <span>{{ salary }} <small>currency not provided</small></span> }
                  </div>
                  <p class="listing-card__description">{{ job.description }}</p>
                  @if (job.skills.length) {
                    <div class="tag-list" aria-label="Skills">
                      @for (skill of job.skills; track skill) { <span>{{ skill }}</span> }
                    </div>
                  }
                  <div class="job-card__footer">
                    @if (job.applicationDeadline) {
                      <span class="job-deadline" [class.deadline-expired]="isExpired(job)">
                        {{ isExpired(job) ? 'Deadline passed' : 'Apply by' }}
                        {{ job.applicationDeadline | date: 'mediumDate':'UTC' }}
                      </span>
                    } @else {
                      <span class="job-deadline">No deadline listed</span>
                    }
                    <div class="table-actions">
                      <a class="btn btn--secondary btn--small" [routerLink]="['/candidate/jobs', job._id]">View details</a>
                      @if (hasApplied(job)) {
                        <a class="btn btn--secondary btn--small" routerLink="/candidate/applications">Applied</a>
                      } @else {
                        <a
                          class="btn btn--primary btn--small"
                          [class.btn--disabled]="isExpired(job)"
                          [attr.aria-disabled]="isExpired(job)"
                          [routerLink]="['/candidate/jobs', job._id]"
                          fragment="application-panel-title"
                        >{{ isExpired(job) ? 'Expired' : 'Apply' }}</a>
                      }
                    </div>
                  </div>
                </article>
              }
            </div>
          }
        </section>
      }
    </section>
  `,
})
export class CandidateJobsPageComponent implements OnInit {
  private readonly api = inject(RecruitmentApiService);
  private readonly auth = inject(AuthApiService);
  readonly jobs = signal<Job[]>([]);
  readonly applications = signal<Application[]>([]);
  readonly search = signal('');
  readonly location = signal('');
  readonly employment = signal<'all' | EmploymentType>('all');
  readonly workplace = signal<'all' | WorkplaceType>('all');
  readonly sortOrder = signal<'newest' | 'oldest' | 'title'>('newest');
  readonly loading = signal(true);
  readonly error = signal('');
  readonly filtered = computed(() => {
    const query = this.search().trim().toLowerCase();
    const location = this.location().trim().toLowerCase();
    const employment = this.employment();
    const workplace = this.workplace();
    const jobs = this.jobs().filter((job) =>
      (!query || `${job.title} ${job.organization} ${(job.skills || []).join(' ')}`.toLowerCase().includes(query)) &&
      (!location || job.location.toLowerCase().includes(location)) &&
      (employment === 'all' || job.employmentType === employment) &&
      (workplace === 'all' || (job.workplaceType || 'onsite') === workplace)
    );
    switch (this.sortOrder()) {
      case 'oldest':
        return jobs.sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
      case 'title':
        return jobs.sort((a, b) => a.title.localeCompare(b.title));
      default:
        return jobs.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    }
  });

  async ngOnInit(): Promise<void> {
    await this.reload();
  }

  async reload(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      const [jobs, applications] = await Promise.all([
        this.api.listJobs(),
        this.api.listCandidateApplications(),
      ]);
      this.jobs.set(jobs);
      this.applications.set(applications);
    } catch (error: unknown) {
      await this.auth.handleUnauthorized(error);
      this.error.set(apiErrorMessage(error));
    } finally {
      this.loading.set(false);
    }
  }

  onSearch(event: Event): void { this.search.set((event.target as HTMLInputElement).value); }
  onLocation(event: Event): void { this.location.set((event.target as HTMLInputElement).value); }
  onEmployment(event: Event): void { this.employment.set((event.target as HTMLSelectElement).value as 'all' | EmploymentType); }
  onWorkplace(event: Event): void { this.workplace.set((event.target as HTMLSelectElement).value as 'all' | WorkplaceType); }
  onSort(event: Event): void { this.sortOrder.set((event.target as HTMLSelectElement).value as 'newest' | 'oldest' | 'title'); }
  isExpired(job: Job): boolean { return isJobExpired(job); }
  salaryRange(job: Job): string | null { return formatSalaryRange(job); }
  hasApplied(job: Job): boolean { return this.applications().some((application) => application.job?._id === job._id); }
  hasFilters(): boolean { return Boolean(this.search() || this.location() || this.employment() !== 'all' || this.workplace() !== 'all'); }
  clearFilters(): void { this.search.set(''); this.location.set(''); this.employment.set('all'); this.workplace.set('all'); }
}

@Component({
  selector: 'app-recruiter-applications-page',
  standalone: true,
  imports: [DatePipe, ConfirmDialogComponent],
  template: `
    <section class="dashboard">
      <header class="dashboard__heading"><div><p class="dashboard__eyebrow">Recruiter workspace</p><h1>Candidate applications</h1><p>Review candidates for jobs you own and update application stages.</p></div><button class="btn btn--secondary" type="button" (click)="reload()">Refresh</button></header>
      @if (error()) { <p class="alert alert--error" role="alert">{{ error() }}</p> }
      @if (message()) { <p class="notice notice--success" role="status">{{ message() }}</p> }
      @if (loading()) { <div class="loading-panel" role="status">Loading applications…</div> } @else {
        <section class="panel">
          <div class="panel__heading"><div><h2>Applications</h2><p>{{ filtered().length }} of {{ applications().length }} applications shown</p></div>
            <div class="table-filters"><label class="filter-field"><span>Search</span><input type="search" [value]="search()" (input)="search.set(inputValue($event))" placeholder="Candidate, email or job" /></label><label class="filter-field"><span>Status</span><select [value]="statusFilter()" (change)="onStatusFilter($event)"><option value="all">All statuses</option>@for (status of statuses; track status.value) { <option [value]="status.value">{{ status.label }}</option> }</select></label></div>
          </div>
          @if (applications().length === 0) { <p class="empty-state">No candidates have applied to your jobs yet.</p> }
          @else if (filtered().length === 0) { <p class="empty-state">No applications match these filters.</p> }
          @else { <div class="table-wrap"><table><thead><tr><th>Candidate</th><th>Position</th><th>Cover letter</th><th>Applied</th><th>Status</th></tr></thead><tbody>
            @for (application of filtered(); track application._id) { <tr><td><strong>{{ application.candidate?.name || 'Candidate' }}</strong><span class="table-subtext">{{ application.candidate?.email || 'Email unavailable' }}</span></td><td>{{ application.job?.title }}</td><td><button class="btn btn--secondary btn--small" type="button" (click)="view(application)">View</button></td><td>{{ application.createdAt | date: 'mediumDate' }}</td><td><label class="visually-hidden" [for]="'status-' + application._id">Application status</label><select class="table-select" [id]="'status-' + application._id" [value]="application.status" [disabled]="savingId() === application._id" (change)="requestStatusUpdate(application, $event)">@for (status of statuses; track status.value) { <option [value]="status.value" [selected]="status.value === application.status">{{ status.label }}</option> }</select></td></tr> }
          </tbody></table></div> }
        </section>
      }
      @if (selected(); as application) { <section class="panel detail-panel"><div class="panel__heading"><div><p class="dashboard__eyebrow">Application details</p><h2>{{ application.candidate?.name || 'Candidate' }}</h2></div><button class="btn btn--secondary" type="button" (click)="selected.set(null)">Close</button></div><p><strong>Position:</strong> {{ application.job?.title }}</p><p><strong>Email:</strong> {{ application.candidate?.email || 'Unavailable' }}</p><p><strong>Status:</strong> {{ formatStatus(application.status) }}</p><h3>Cover letter</h3><p class="listing-card__description">{{ application.coverLetter || 'No cover letter provided.' }}</p></section> }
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
})
export class RecruiterApplicationsPageComponent implements OnInit {
  private readonly api = inject(RecruitmentApiService);
  private readonly auth = inject(AuthApiService);
  readonly applications = signal<Application[]>([]);
  readonly selected = signal<Application | null>(null);
  readonly search = signal('');
  readonly statusFilter = signal<'all' | ApplicationStatus>('all');
  readonly statuses = STATUSES;
  readonly loading = signal(true);
  readonly savingId = signal<string | null>(null);
  readonly pendingStatus = signal<{ application: Application; status: ApplicationStatus } | null>(null);
  readonly error = signal('');
  readonly message = signal('');
  readonly filtered = computed(() => {
    const query = this.search().trim().toLowerCase();
    const status = this.statusFilter();
    return this.applications().filter((application) =>
      (!query || `${application.candidate?.name || ''} ${application.candidate?.email || ''} ${application.job?.title || ''}`.toLowerCase().includes(query)) &&
      (status === 'all' || application.status === status)
    );
  });
  async ngOnInit() { await this.reload(); }
  async reload() {
    this.loading.set(true); this.error.set('');
    try { this.applications.set(await this.api.listRecruiterApplications()); }
    catch (error) { await this.auth.handleUnauthorized(error); this.error.set(apiErrorMessage(error)); }
    finally { this.loading.set(false); }
  }
  inputValue(event: Event) { return (event.target as HTMLInputElement).value; }
  selectValue(event: Event) { return (event.target as HTMLSelectElement).value; }
  onStatusFilter(event: Event) {
    this.statusFilter.set((event.target as HTMLSelectElement).value as 'all' | ApplicationStatus);
  }
  view(application: Application) { this.selected.set(application); }
  formatStatus(status: ApplicationStatus) { return status.replaceAll('_', ' '); }
  pendingStatusMessage(): string {
    const pending = this.pendingStatus();
    return pending
      ? `Change ${pending.application.candidate?.name || 'this candidate'}'s application to ${this.formatStatus(pending.status)}? The candidate will see the updated status.`
      : '';
  }
  requestStatusUpdate(application: Application, event: Event) {
    const status = (event.target as HTMLSelectElement).value as ApplicationStatus;
    (event.target as HTMLSelectElement).value = application.status;
    if (status !== application.status) this.pendingStatus.set({ application, status });
  }
  async confirmStatusUpdate() {
    const pending = this.pendingStatus();
    if (!pending) return;
    this.savingId.set(pending.application._id); this.error.set(''); this.message.set('');
    try {
      const updated = await this.api.updateApplicationStatus(pending.application._id, pending.status);
      this.applications.update((items) => items.map((item) =>
        item._id === updated._id ? { ...item, status: updated.status } : item
      ));
      if (this.selected()?._id === updated._id) {
        this.selected.update((item) => item ? { ...item, status: updated.status } : null);
      }
      this.message.set('Application status updated successfully.');
    } catch (error) {
      await this.auth.handleUnauthorized(error);
      this.error.set(apiErrorMessage(error));
    } finally {
      this.pendingStatus.set(null);
      this.savingId.set(null);
    }
  }
}

@Component({
  selector: 'app-recruiter-jobs-page',
  standalone: true,
  imports: [RouterLink, DatePipe, ConfirmDialogComponent],
  template: `
    <section class="dashboard recruiter-jobs-page">
      <header class="dashboard__heading">
        <div><p class="dashboard__eyebrow">Recruiter workspace</p><h1>Manage jobs</h1><p>Review applications, update every job field, and manage publication status.</p></div>
        <a class="btn btn--primary" [routerLink]="newJobPath()">Create a job</a>
      </header>
      @if (error()) { <p class="alert alert--error" role="alert">{{ error() }}</p> }
      @if (loadError()) { <div class="alert alert--error" role="alert"><span>{{ loadError() }}</span><button class="btn btn--secondary btn--small" type="button" (click)="reload()">Try again</button></div> }
      @if (message()) { <p class="notice notice--success" role="status">{{ message() }}</p> }
      @if (loading()) { <div class="loading-panel" role="status">Loading your job listings…</div> } @else if (!loadError()) {
        <section class="panel" aria-labelledby="job-listings-title">
          <div class="panel__heading">
            <div><h2 id="job-listings-title">Your listings</h2><p>{{ filtered().length }} of {{ jobs().length }} jobs shown</p></div>
            <div class="table-filters">
              <label class="filter-field"><span>Search jobs</span><input type="search" [value]="search()" (input)="search.set(inputValue($event))" placeholder="Title, organization or location" /></label>
              <label class="filter-field"><span>Publication status</span><select [value]="statusFilter()" (change)="onJobStatusFilter($event)"><option value="all">All jobs</option><option value="open">Open</option><option value="closed">Closed</option><option value="expired">Expired</option></select></label>
              <label class="filter-field"><span>Sort by</span><select [value]="sortOrder()" (change)="onSort($event)"><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="title">Title A–Z</option></select></label>
            </div>
          </div>
          @if (jobs().length === 0) {
            <div class="empty-state empty-state--centered"><strong>No jobs created yet</strong><p>Create a job to begin building your hiring pipeline.</p><a class="btn btn--primary" [routerLink]="newJobPath()">Create a job</a></div>
          } @else if (filtered().length === 0) {
            <div class="empty-state empty-state--centered"><strong>No jobs match these filters</strong><p>Change your search or publication status.</p><button class="btn btn--secondary" type="button" (click)="clearFilters()">Clear filters</button></div>
          } @else {
            <div class="table-wrap"><table><thead><tr><th>Position</th><th>Location</th><th>Type</th><th>Applicants</th><th>Status</th><th>Created</th><th>Actions</th></tr></thead><tbody>
              @for (job of filtered(); track job._id) {
                <tr>
                  <td><strong>{{ job.title }}</strong><span class="table-subtext">{{ job.organization }}</span></td>
                  <td>{{ job.location }}</td><td>{{ formatType(job.employmentType) }}</td>
                  <td>{{ applicationCount(job) }}</td>
                  <td><span class="status-badge" [class.status-badge--open]="jobDisplayStatus(job) === 'open'" [class.status-badge--expired]="jobDisplayStatus(job) === 'expired'">{{ jobDisplayStatus(job) }}</span></td>
                  <td>{{ job.createdAt | date: 'mediumDate' }}</td>
                  <td><div class="table-actions">
                    <button class="btn btn--secondary btn--small" type="button" (click)="view(job)">Details</button>
                    <button class="btn btn--secondary btn--small" type="button" (click)="edit(job)">Edit</button>
                    <a class="btn btn--secondary btn--small" [routerLink]="applicantsPath(job._id)">Applicants</a>
                    <button class="btn btn--danger btn--small" type="button" [disabled]="deletingId() === job._id" (click)="requestDelete(job)">{{ deletingId() === job._id ? 'Deleting…' : 'Delete' }}</button>
                  </div></td>
                </tr>
              }
            </tbody></table></div>
          }
        </section>
      }

      @if (viewing(); as job) {
        <section class="panel job-management-details" aria-labelledby="job-management-details-title">
          <div class="panel__heading"><div><p class="dashboard__eyebrow">Job details</p><h2 id="job-management-details-title">{{ job.title }}</h2><p>{{ job.organization }} · {{ job.location }}</p></div><button class="btn btn--secondary" type="button" (click)="viewing.set(null)">Close details</button></div>
          <div class="job-management-details__facts"><p><strong>Employment:</strong> {{ formatType(job.employmentType) }}</p><p><strong>Workplace:</strong> {{ formatType(job.workplaceType) }}</p><p><strong>Status:</strong> {{ jobDisplayStatus(job) }}</p><p><strong>Salary range:</strong> {{ salaryRange(job) }}</p><p><strong>Application deadline:</strong> {{ job.applicationDeadline ? (job.applicationDeadline | date: 'mediumDate':'UTC') : 'Not specified' }}</p><p><strong>Applications:</strong> {{ applicationCount(job) }}</p></div>
          <h3>Description</h3><p class="listing-card__description">{{ job.description }}</p>
          <div class="job-management-details__columns">
            <div><h3>Responsibilities</h3>@if (job.responsibilities.length) { <ul>@for (item of job.responsibilities; track $index) { <li>{{ item }}</li> }</ul> } @else { <p class="muted">Not specified.</p> }</div>
            <div><h3>Requirements</h3>@if (job.requirements.length) { <ul>@for (item of job.requirements; track $index) { <li>{{ item }}</li> }</ul> } @else { <p class="muted">Not specified.</p> }</div>
          </div>
          <h3>Skills</h3>@if (job.skills.length) { <div class="tag-list">@for (skill of job.skills; track $index) { <span>{{ skill }}</span> }</div> } @else { <p class="muted">No skills specified.</p> }
        </section>
      }

      @if (editing(); as job) {
        <section class="panel" aria-labelledby="edit-job-title">
          <div class="panel__heading"><div><p class="dashboard__eyebrow">Edit listing</p><h2 id="edit-job-title">{{ job.title }}</h2><p>All existing job details are preserved unless you change them.</p></div><button class="btn btn--secondary" type="button" (click)="editing.set(null)">Cancel</button></div>
          <form class="form-grid" (submit)="saveEdit($event, job)" novalidate>
            <div class="field"><label for="edit-title">Job title</label><input id="edit-title" [value]="editTitle()" (input)="editTitle.set(inputValue($event))" minlength="3" maxlength="120" required /></div>
            <div class="field"><label for="edit-organization">Organization</label><input id="edit-organization" [value]="editOrganization()" (input)="editOrganization.set(inputValue($event))" minlength="2" maxlength="120" required /></div>
            <div class="field"><label for="edit-location">Location</label><input id="edit-location" [value]="editLocation()" (input)="editLocation.set(inputValue($event))" minlength="2" maxlength="120" required /></div>
            <div class="field"><label for="edit-employment">Employment type</label><select id="edit-employment" [value]="editEmploymentType()" (change)="onEditEmploymentType($event)"><option value="internship">Internship</option><option value="full-time">Full-time</option><option value="part-time">Part-time</option><option value="contract">Contract</option></select></div>
            <div class="field"><label for="edit-workplace">Workplace type</label><select id="edit-workplace" [value]="editWorkplaceType()" (change)="onEditWorkplaceType($event)"><option value="onsite">Onsite</option><option value="remote">Remote</option><option value="hybrid">Hybrid</option></select></div>
            <div class="field"><label for="edit-status">Publication status</label><select id="edit-status" [value]="editStatus()" (change)="onEditStatus($event)"><option value="open">Open to applications</option><option value="closed">Closed</option></select></div>
            <div class="field form-grid__wide"><label for="edit-description">Description</label><textarea id="edit-description" rows="5" [value]="editDescription()" (input)="editDescription.set(inputValue($event))" minlength="20" maxlength="5000" required></textarea></div>
            <div class="field"><label for="edit-responsibilities">Responsibilities</label><textarea id="edit-responsibilities" rows="4" [value]="editResponsibilities()" (input)="editResponsibilities.set(inputValue($event))"></textarea><small class="muted">One item per line.</small></div>
            <div class="field"><label for="edit-requirements">Requirements</label><textarea id="edit-requirements" rows="4" [value]="editRequirements()" (input)="editRequirements.set(inputValue($event))"></textarea><small class="muted">One item per line.</small></div>
            <div class="field"><label for="edit-skills">Skills</label><input id="edit-skills" [value]="editSkills()" (input)="editSkills.set(inputValue($event))" /><small class="muted">Comma-separated.</small></div>
            <div class="field"><label for="edit-deadline">Application deadline</label><input id="edit-deadline" type="date" [value]="editDeadline()" (input)="editDeadline.set(inputValue($event))" /></div>
            <div class="field"><label for="edit-salary-min">Minimum salary</label><input id="edit-salary-min" type="number" min="0" step="1" [value]="editSalaryMin()" (input)="editSalaryMin.set(inputValue($event))" /><small class="muted">Optional; currency is not stored.</small></div>
            <div class="field"><label for="edit-salary-max">Maximum salary</label><input id="edit-salary-max" type="number" min="0" step="1" [value]="editSalaryMax()" (input)="editSalaryMax.set(inputValue($event))" /></div>
            <div class="form-grid__wide form-actions"><button class="btn btn--primary" type="submit" [disabled]="saving()">{{ saving() ? 'Saving…' : 'Save all changes' }}</button></div>
          </form>
        </section>
      }

      <app-confirm-dialog
        [open]="pendingDelete() !== null"
        [title]="'Delete this job?'"
        [message]="deleteMessage()"
        confirmLabel="Delete job"
        [danger]="true"
        [busy]="deletingId() !== null"
        (confirmed)="confirmDelete()"
        (cancelled)="pendingDelete.set(null)"
      />
    </section>
  `,
})
export class RecruiterJobsPageComponent implements OnInit {
  private readonly api = inject(RecruitmentApiService);
  protected readonly auth = inject(AuthApiService);
  readonly jobs = signal<Job[]>([]);
  readonly applications = signal<Application[]>([]);
  readonly search = signal('');
  readonly statusFilter = signal<'all' | 'open' | 'closed' | 'expired'>('all');
  readonly sortOrder = signal<'newest' | 'oldest' | 'title'>('newest');
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly deletingId = signal<string | null>(null);
  readonly error = signal('');
  readonly loadError = signal('');
  readonly message = signal('');
  readonly editing = signal<Job | null>(null);
  readonly viewing = signal<Job | null>(null);
  readonly pendingDelete = signal<Job | null>(null);
  readonly editTitle = signal('');
  readonly editOrganization = signal('');
  readonly editLocation = signal('');
  readonly editEmploymentType = signal<EmploymentType>('internship');
  readonly editWorkplaceType = signal<WorkplaceType>('onsite');
  readonly editStatus = signal<'open' | 'closed'>('open');
  readonly editDescription = signal('');
  readonly editResponsibilities = signal('');
  readonly editRequirements = signal('');
  readonly editSkills = signal('');
  readonly editSalaryMin = signal('');
  readonly editSalaryMax = signal('');
  readonly editDeadline = signal('');
  readonly filtered = computed(() => {
    const query = this.search().trim().toLowerCase();
    const status = this.statusFilter();
    const jobs = this.jobs().filter((job) =>
      (!query || `${job.title} ${job.organization} ${job.location}`.toLowerCase().includes(query)) &&
      (status === 'all' || this.jobDisplayStatus(job) === status)
    );
    switch (this.sortOrder()) {
      case 'oldest': return jobs.sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
      case 'title': return jobs.sort((a, b) => a.title.localeCompare(b.title));
      default: return jobs.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    }
  });
  async ngOnInit(): Promise<void> { await this.reload(); }
  async reload(): Promise<void> {
    this.loading.set(true); this.error.set(''); this.loadError.set('');
    try {
      const [jobs, applications] = await Promise.all([
        this.api.listRecruiterJobs(),
        this.api.listRecruiterApplications(),
      ]);
      this.jobs.set(jobs);
      this.applications.set(applications);
    }
    catch (error: unknown) {
      await this.auth.handleUnauthorized(error);
      this.jobs.set([]);
      this.applications.set([]);
      this.loadError.set(apiErrorMessage(error));
    }
    finally { this.loading.set(false); }
  }
  inputValue(event: Event): string { return (event.target as HTMLInputElement).value; }
  selectValue(event: Event): string { return (event.target as HTMLSelectElement).value; }
  onJobStatusFilter(event: Event): void {
    this.statusFilter.set((event.target as HTMLSelectElement).value as 'all' | 'open' | 'closed' | 'expired');
  }
  onSort(event: Event): void {
    this.sortOrder.set((event.target as HTMLSelectElement).value as 'newest' | 'oldest' | 'title');
  }
  onEditEmploymentType(event: Event): void {
    this.editEmploymentType.set((event.target as HTMLSelectElement).value as EmploymentType);
  }
  onEditWorkplaceType(event: Event): void {
    this.editWorkplaceType.set((event.target as HTMLSelectElement).value as WorkplaceType);
  }
  onEditStatus(event: Event): void {
    this.editStatus.set((event.target as HTMLSelectElement).value as Job['status']);
  }
  clearFilters(): void { this.search.set(''); this.statusFilter.set('all'); }
  edit(job: Job): void {
    this.editing.set(job);
    this.editTitle.set(job.title);
    this.editOrganization.set(job.organization);
    this.editLocation.set(job.location);
    this.editEmploymentType.set(job.employmentType);
    this.editWorkplaceType.set(job.workplaceType || 'onsite');
    this.editStatus.set(job.status);
    this.editDescription.set(job.description);
    this.editResponsibilities.set((job.responsibilities || []).join('\n'));
    this.editRequirements.set((job.requirements || []).join('\n'));
    this.editSkills.set((job.skills || []).join(', '));
    this.editSalaryMin.set(job.salaryMin === undefined ? '' : String(job.salaryMin));
    this.editSalaryMax.set(job.salaryMax === undefined ? '' : String(job.salaryMax));
    this.editDeadline.set(job.applicationDeadline ? job.applicationDeadline.slice(0, 10) : '');
    this.error.set('');
  }
  view(job: Job): void { this.viewing.set(job); }
  applicationCount(job: Job): number {
    return this.applications().filter((application) => application.job?._id === job._id).length;
  }
  jobDisplayStatus(job: Job): string {
    return job.status === 'open' && isJobExpired(job) ? 'expired' : job.status;
  }
  formatType(type: string): string { return type.replaceAll('-', ' '); }
  salaryRange(job: Job): string { return formatSalaryRange(job) || 'Not specified'; }
  newJobPath(): string { return this.auth.currentUser()?.role === 'admin' ? '/admin/jobs/new' : '/recruiter/jobs/new'; }
  applicantsPath(jobId: string): string {
    const root = this.auth.currentUser()?.role === 'admin' ? '/admin' : '/recruiter';
    return `${root}/jobs/${encodeURIComponent(jobId)}/applicants`;
  }
  deleteMessage(): string {
    const job = this.pendingDelete();
    return job
      ? `Delete "${job.title}"? Jobs with application history cannot be deleted. If the job already has applicants, the server will reject deletion; close the listing instead to preserve its records.`
      : '';
  }
  async saveEdit(event: Event, job: Job): Promise<void> {
    event.preventDefault();
    const salaryMin = this.parseSalary(this.editSalaryMin());
    const salaryMax = this.parseSalary(this.editSalaryMax());
    if (
      this.editTitle().trim().length < 3 ||
      this.editOrganization().trim().length < 2 ||
      this.editLocation().trim().length < 2 ||
      this.editDescription().trim().length < 20 ||
      salaryMin === false ||
      salaryMax === false ||
      (typeof salaryMin === 'number' && typeof salaryMax === 'number' && salaryMax < salaryMin)
    ) {
      this.error.set('Enter valid job details. Check required fields and ensure the maximum salary is not below the minimum.');
      return;
    }
    const updates: JobUpdate = {
      title: this.editTitle().trim(),
      organization: this.editOrganization().trim(),
      location: this.editLocation().trim(),
      employmentType: this.editEmploymentType(),
      workplaceType: this.editWorkplaceType(),
      description: this.editDescription().trim(),
      responsibilities: this.parseLines(this.editResponsibilities()),
      requirements: this.parseLines(this.editRequirements()),
      skills: this.editSkills().split(',').map((skill) => skill.trim()).filter(Boolean),
      salaryMin,
      salaryMax,
      applicationDeadline: this.editDeadline() || null,
      status: this.editStatus(),
    };
    this.saving.set(true); this.error.set('');
    try {
      const updatedJob = await this.api.updateJob(job._id, updates);
      this.message.set('Job updated successfully.');
      this.editing.set(null);
      this.viewing.update((current) => current?._id === updatedJob._id ? updatedJob : current);
      await this.reload();
    }
    catch (error: unknown) { await this.auth.handleUnauthorized(error); this.error.set(apiErrorMessage(error)); }
    finally { this.saving.set(false); }
  }
  requestDelete(job: Job): void { this.pendingDelete.set(job); this.error.set(''); }
  async confirmDelete(): Promise<void> {
    const job = this.pendingDelete();
    if (!job) return;
    this.deletingId.set(job._id); this.error.set('');
    try {
      await this.api.deleteJob(job._id);
      this.message.set('Job deleted successfully.');
      this.pendingDelete.set(null);
      if (this.viewing()?._id === job._id) this.viewing.set(null);
      await this.reload();
    }
    catch (error: unknown) { await this.auth.handleUnauthorized(error); this.error.set(apiErrorMessage(error)); }
    finally { this.deletingId.set(null); }
  }
  private parseLines(value: string): string[] {
    return value.split(/\r?\n/).map((item) => item.trim()).filter(Boolean);
  }
  private parseSalary(value: string): number | null | false {
    if (!value.trim()) return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : false;
  }
}

@Component({
  selector: 'app-candidate-applications-page',
  standalone: true,
  imports: [DatePipe, RouterLink],
  template: `
    <section class="dashboard candidate-applications-page">
      <header class="dashboard__heading">
        <div>
          <p class="dashboard__eyebrow">Candidate workspace</p>
          <h1>My applications</h1>
          <p>Follow each application from submission through its latest recruiter update.</p>
        </div>
        <a class="btn btn--primary" routerLink="/candidate/jobs">Explore more jobs</a>
      </header>

      @if (loading()) {
        <div class="loading-panel" role="status">Loading your application history…</div>
      } @else if (error()) {
        <div class="alert alert--error" role="alert">
          <span>{{ error() }}</span>
          <button class="btn btn--secondary btn--small" type="button" (click)="reload()">Try again</button>
        </div>
      } @else {
        <section class="panel" aria-labelledby="application-history-title">
          <div class="panel__heading">
            <div>
              <p class="dashboard__eyebrow">Application history</p>
              <h2 id="application-history-title">Your progress</h2>
              <p>{{ filtered().length }} of {{ applications().length }} applications</p>
            </div>
            <div class="table-filters">
              <label class="filter-field">
                <span>Search roles</span>
                <input type="search" placeholder="Job title or organization" [value]="search()" (input)="onSearch($event)" />
              </label>
              <label class="filter-field">
                <span>Application status</span>
                <select [value]="statusFilter()" (change)="onStatus($event)">
                  <option value="all">All statuses</option>
                  @for (status of statuses; track status.value) { <option [value]="status.value">{{ status.label }}</option> }
                </select>
              </label>
            </div>
          </div>

          @if (applications().length === 0) {
            <div class="empty-state empty-state--centered">
              <strong>No applications yet</strong>
              <p>When you apply for a role, its latest status will appear here.</p>
              <a class="btn btn--primary" routerLink="/candidate/jobs">Browse open jobs</a>
            </div>
          } @else if (filtered().length === 0) {
            <div class="empty-state empty-state--centered">
              <strong>No applications match these filters</strong>
              <p>Try a different search or status.</p>
              <button class="btn btn--secondary" type="button" (click)="clearFilters()">Clear filters</button>
            </div>
          } @else {
            <div class="application-tracking-list">
              @for (application of filtered(); track application._id) {
                <article class="application-tracking-card">
                  <div class="application-tracking-card__content">
                    <p class="dashboard__eyebrow">Application</p>
                    <h3>
                      @if (application.job?._id) {
                        <a [routerLink]="['/candidate/jobs', application.job?._id]">{{ application.job?.title || 'Job unavailable' }}</a>
                      } @else {
                        {{ application.job?.title || 'Job no longer available' }}
                      }
                    </h3>
                    <p class="muted">
                      {{ application.job?.organization || 'Organization unavailable' }}
                      @if (application.job?.location) { <span aria-hidden="true">·</span> {{ application.job?.location }} }
                    </p>
                    <time [attr.datetime]="application.createdAt">Applied {{ application.createdAt | date: 'mediumDate' }}</time>
                  </div>
                  <div class="application-tracking-card__status">
                    <span class="status-caption">Current status</span>
                    <span class="status-badge" [class]="statusClass(application.status)">{{ formatStatus(application.status) }}</span>
                  </div>
                </article>
              }
            </div>
          }
        </section>
      }
    </section>
  `,
})
export class CandidateApplicationsPageComponent implements OnInit {
  private readonly api = inject(RecruitmentApiService);
  private readonly auth = inject(AuthApiService);
  readonly applications = signal<Application[]>([]);
  readonly search = signal('');
  readonly statusFilter = signal<'all' | ApplicationStatus>('all');
  readonly statuses = STATUSES;
  readonly loading = signal(true);
  readonly error = signal('');
  readonly filtered = computed(() => {
    const query = this.search().trim().toLowerCase();
    const status = this.statusFilter();
    return this.applications().filter((application) =>
      (!query || `${application.job?.title || ''} ${application.job?.organization || ''}`.toLowerCase().includes(query)) &&
      (status === 'all' || application.status === status)
    );
  });

  async ngOnInit(): Promise<void> {
    await this.reload();
  }

  async reload(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      this.applications.set(await this.api.listCandidateApplications());
    } catch (error: unknown) {
      await this.auth.handleUnauthorized(error);
      this.error.set(apiErrorMessage(error));
    } finally {
      this.loading.set(false);
    }
  }

  onSearch(event: Event): void { this.search.set((event.target as HTMLInputElement).value); }
  onStatus(event: Event): void { this.statusFilter.set((event.target as HTMLSelectElement).value as 'all' | ApplicationStatus); }
  formatStatus(status: ApplicationStatus): string { return status.replaceAll('_', ' '); }
  statusClass(status: ApplicationStatus): string { return `status-badge--${status.replaceAll('_', '-')}`; }
  clearFilters(): void { this.search.set(''); this.statusFilter.set('all'); }
}

@Component({
  selector: 'app-recruiter-job-form-page',
  standalone: true,
  imports: [RouterLink],
  template: `
    <section class="dashboard">
      <header class="dashboard__heading"><div><p class="dashboard__eyebrow">Recruiter workspace</p><h1>Post a job</h1><p>Create a published opening for candidates.</p></div><a class="btn btn--secondary" [routerLink]="auth.currentUser()?.role === 'admin' ? '/admin/jobs' : '/recruiter/jobs'">Manage jobs</a></header>
      @if (error()) { <p class="alert alert--error" role="alert">{{ error() }}</p> }
      @if (message()) { <p class="notice notice--success" role="status">{{ message() }}</p> }
      <section class="panel">
        <form class="form-grid" (submit)="submit($event)" novalidate>
          <div class="field"><label for="title">Job title *</label><input id="title" maxlength="120" [value]="title()" (input)="title.set(inputValue($event))" required />@if (attempted() && title().trim().length < 3) { <p class="field__error">Enter at least 3 characters.</p> }</div>
          <div class="field"><label for="company">Company *</label><input id="company" maxlength="120" [value]="organization()" (input)="organization.set(inputValue($event))" required /></div>
          <div class="field"><label for="location">Location *</label><input id="location" maxlength="120" [value]="location()" (input)="location.set(inputValue($event))" required /></div>
          <div class="field"><label for="employment">Employment type *</label><select id="employment" [value]="employmentType()" (change)="onEmploymentForm($event)"><option value="internship">Internship</option><option value="full-time">Full-time</option><option value="part-time">Part-time</option><option value="contract">Contract</option></select></div>
          <div class="field"><label for="workplace">Workplace type *</label><select id="workplace" [value]="workplaceType()" (change)="onWorkplaceForm($event)"><option value="onsite">Onsite</option><option value="remote">Remote</option><option value="hybrid">Hybrid</option></select></div>
          <div class="field"><label for="deadline">Application deadline</label><input id="deadline" type="date" [value]="deadline()" (input)="deadline.set(inputValue($event))" /></div>
          <div class="field"><label for="salary-min">Minimum salary</label><input id="salary-min" type="number" min="0" [value]="salaryMin()" (input)="salaryMin.set(inputValue($event))" /></div>
          <div class="field"><label for="salary-max">Maximum salary</label><input id="salary-max" type="number" min="0" [value]="salaryMax()" (input)="salaryMax.set(inputValue($event))" /></div>
          <div class="field form-grid__wide"><label for="description">Description *</label><textarea id="description" rows="5" maxlength="5000" [value]="description()" (input)="description.set(inputValue($event))" required></textarea></div>
          <div class="field form-grid__wide"><label for="responsibilities">Responsibilities (one per line)</label><textarea id="responsibilities" rows="3" [value]="responsibilities()" (input)="responsibilities.set(inputValue($event))"></textarea></div>
          <div class="field form-grid__wide"><label for="requirements">Requirements (one per line)</label><textarea id="requirements" rows="3" [value]="requirements()" (input)="requirements.set(inputValue($event))"></textarea></div>
          <div class="field form-grid__wide"><label for="skills">Skills (comma separated)</label><input id="skills" [value]="skills()" (input)="skills.set(inputValue($event))" placeholder="Angular, TypeScript, MongoDB" /></div>
          <div class="form-grid__wide form-actions"><button class="btn btn--primary" type="submit" [disabled]="saving()">{{ saving() ? 'Publishing…' : 'Publish job' }}</button><button class="btn btn--secondary" type="button" [disabled]="saving()" (click)="reset()">Clear</button></div>
        </form>
      </section>
    </section>
  `,
})
export class RecruiterJobFormPageComponent implements OnInit {
  private readonly api = inject(RecruitmentApiService);
  protected readonly auth = inject(AuthApiService);
  readonly title = signal('');
  readonly organization = signal('');
  readonly location = signal('');
  readonly employmentType = signal<EmploymentType>('full-time');
  readonly workplaceType = signal<WorkplaceType>('onsite');
  readonly description = signal('');
  readonly responsibilities = signal('');
  readonly requirements = signal('');
  readonly skills = signal('');
  readonly salaryMin = signal('');
  readonly salaryMax = signal('');
  readonly deadline = signal('');
  readonly saving = signal(false);
  readonly attempted = signal(false);
  readonly error = signal('');
  readonly message = signal('');
  ngOnInit() {}
  inputValue(event: Event) { return (event.target as HTMLInputElement | HTMLTextAreaElement).value; }
  selectValue(event: Event) { return (event.target as HTMLSelectElement).value; }
  onEmploymentForm(event: Event) {
    this.employmentType.set((event.target as HTMLSelectElement).value as EmploymentType);
  }
  onWorkplaceForm(event: Event) {
    this.workplaceType.set((event.target as HTMLSelectElement).value as WorkplaceType);
  }
  private lines(value: string) { return value.split(/\n|,/).map((item) => item.trim()).filter(Boolean); }
  async submit(event: Event) {
    event.preventDefault();
    this.attempted.set(true); this.error.set(''); this.message.set('');
    if (this.title().trim().length < 3 || this.organization().trim().length < 2 || this.location().trim().length < 2 || this.description().trim().length < 20) {
      this.error.set('Complete all required fields with the minimum lengths.'); return;
    }
    const min = this.salaryMin() ? Number(this.salaryMin()) : undefined;
    const max = this.salaryMax() ? Number(this.salaryMax()) : undefined;
    if ((min !== undefined && min < 0) || (max !== undefined && max < 0) || (min !== undefined && max !== undefined && max < min)) {
      this.error.set('Enter a valid minimum and maximum salary.'); return;
    }
    const job: NewJob = {
      title: this.title(), organization: this.organization(), location: this.location(),
      employmentType: this.employmentType(), workplaceType: this.workplaceType(), description: this.description(),
      responsibilities: this.lines(this.responsibilities()), requirements: this.lines(this.requirements()),
      skills: this.lines(this.skills()), ...(min !== undefined ? { salaryMin: min } : {}),
      ...(max !== undefined ? { salaryMax: max } : {}),
      ...(this.deadline() ? { applicationDeadline: this.deadline() } : {}),
    };
    this.saving.set(true);
    try { await this.api.createJob(job); this.message.set('Job published successfully. It is now visible in Manage Jobs and open job listings.'); this.reset(); }
    catch (error) { await this.auth.handleUnauthorized(error); this.error.set(apiErrorMessage(error)); }
    finally { this.saving.set(false); }
  }
  reset() {
    this.attempted.set(false); this.title.set(''); this.organization.set(''); this.location.set(''); this.employmentType.set('full-time');
    this.workplaceType.set('onsite'); this.description.set(''); this.responsibilities.set(''); this.requirements.set(''); this.skills.set('');
    this.salaryMin.set(''); this.salaryMax.set(''); this.deadline.set('');
  }
}
