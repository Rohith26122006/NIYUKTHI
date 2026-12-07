import { Routes } from '@angular/router';
import { dashboardRoleGuard } from './core/auth.guard';
import { DashboardComponent } from './pages/dashboard.component';
import { LoginComponent } from './pages/login.component';
import { NotFoundComponent } from './pages/not-found.component';
import { RegisterComponent } from './pages/register.component';
import { CandidateJobDetailsComponent } from './pages/candidate-job-details.component';
import { CandidateProfileComponent } from './pages/candidate-profile.component';
import { CandidateDocumentsComponent } from './pages/candidate-documents.component';
import { RecruiterJobApplicantsComponent } from './pages/recruiter-job-applicants.component';
import { ReviewerDocumentReviewComponent } from './pages/reviewer-document-review.component';
import { InterviewerWorkspaceComponent } from './pages/interviewer-workspace.component';
import { AdminOffersComponent } from './pages/admin-offers.component';
import { InboxComponent } from './pages/inbox.component';
import {
  CandidateApplicationsPageComponent,
  CandidateJobsPageComponent,
  RecruiterApplicationsPageComponent,
  RecruiterJobFormPageComponent,
  RecruiterJobsPageComponent,
} from './pages/workspace-pages.component';

// The login page is the first screen. Both components are bundled eagerly (not lazy
// loaded), so the first screen does not need a second network request that could fail
// during an outage.
export const routes: Routes = [
  { path: '', pathMatch: 'full', component: LoginComponent, title: 'Sign in - NIYUKTHI' },
  { path: 'login', pathMatch: 'full', redirectTo: '' },
  { path: 'register', component: RegisterComponent, title: 'Register - NIYUKTHI' },
  { path: 'dashboard', pathMatch: 'full', component: DashboardComponent, canActivate: [dashboardRoleGuard], title: 'Dashboard - NIYUKTHI' },
  {
    path: 'candidate/dashboard',
    component: DashboardComponent,
    canActivate: [dashboardRoleGuard],
    data: { role: 'candidate' },
    title: 'Candidate dashboard - NIYUKTHI',
  },
  {
    path: 'candidate/jobs',
    component: CandidateJobsPageComponent,
    canActivate: [dashboardRoleGuard],
    data: { role: 'candidate' },
    title: 'Find jobs - NIYUKTHI',
  },
  {
    path: 'candidate/jobs/:jobId',
    component: CandidateJobDetailsComponent,
    canActivate: [dashboardRoleGuard],
    data: { role: 'candidate' },
    title: 'Job details - NIYUKTHI',
  },
  {
    path: 'candidate/applications',
    component: CandidateApplicationsPageComponent,
    canActivate: [dashboardRoleGuard],
    data: { role: 'candidate' },
    title: 'My applications - NIYUKTHI',
  },
  {
    path: 'candidate/documents', component: CandidateDocumentsComponent, canActivate: [dashboardRoleGuard], data: { role: 'candidate' }, title: 'Document centre - NIYUKTHI',
  },
  {
    path: 'candidate/profile',
    component: CandidateProfileComponent,
    canActivate: [dashboardRoleGuard],
    data: { role: 'candidate' },
    title: 'My profile - NIYUKTHI',
  },
  {
    path: 'recruiter/dashboard',
    component: DashboardComponent,
    canActivate: [dashboardRoleGuard],
    data: { role: 'recruiter' },
    title: 'Recruiter dashboard - NIYUKTHI',
  },
  {
    path: 'recruiter/jobs/new',
    component: RecruiterJobFormPageComponent,
    canActivate: [dashboardRoleGuard],
    data: { role: 'recruiter' },
    title: 'Post a job - NIYUKTHI',
  },
  {
    path: 'recruiter/jobs',
    component: RecruiterJobsPageComponent,
    canActivate: [dashboardRoleGuard],
    data: { role: 'recruiter' },
    title: 'Manage jobs - NIYUKTHI',
  },
  {
    path: 'recruiter/jobs/:jobId/applicants',
    component: RecruiterJobApplicantsComponent,
    canActivate: [dashboardRoleGuard],
    data: { role: 'recruiter' },
    title: 'Job applicants - NIYUKTHI',
  },
  {
    path: 'recruiter/review/:applicationId', component: ReviewerDocumentReviewComponent,
    canActivate: [dashboardRoleGuard], data: { role: 'recruiter' }, title: 'Document review - NIYUKTHI',
  },
  {
    path: 'admin/review/:applicationId', component: ReviewerDocumentReviewComponent,
    canActivate: [dashboardRoleGuard], data: { role: 'admin' }, title: 'Document review - NIYUKTHI',
  },
  {
    path: 'recruiter/applications',
    component: RecruiterApplicationsPageComponent,
    canActivate: [dashboardRoleGuard],
    data: { role: 'recruiter' },
    title: 'Applications - NIYUKTHI',
  },
  {
    // Notifications and candidate offer responses are shared workspace features.
    path: 'inbox',
    component: InboxComponent,
    canActivate: [dashboardRoleGuard],
    title: 'Notifications - NIYUKTHI',
  },
  {
    // Offer decisions are restricted to administrators in both the UI and API.
    path: 'admin/offers',
    component: AdminOffersComponent,
    canActivate: [dashboardRoleGuard],
    data: { role: 'admin' },
    title: 'Offer approvals - NIYUKTHI',
  },
  {
    path: 'admin/dashboard',
    component: DashboardComponent,
    canActivate: [dashboardRoleGuard],
    data: { role: 'admin' },
    title: 'Admin dashboard - NIYUKTHI',
  },
  {
    path: 'admin/jobs/new',
    component: RecruiterJobFormPageComponent,
    canActivate: [dashboardRoleGuard],
    data: { role: 'admin' },
    title: 'Post a job - NIYUKTHI',
  },
  {
    path: 'admin/jobs',
    component: RecruiterJobsPageComponent,
    canActivate: [dashboardRoleGuard],
    data: { role: 'admin' },
    title: 'Manage jobs - NIYUKTHI',
  },
  {
    path: 'admin/jobs/:jobId/applicants',
    component: RecruiterJobApplicantsComponent,
    canActivate: [dashboardRoleGuard],
    data: { role: 'admin' },
    title: 'Job applicants - NIYUKTHI',
  },
  {
    path: 'admin/applications',
    component: RecruiterApplicationsPageComponent,
    canActivate: [dashboardRoleGuard],
    data: { role: 'admin' },
    title: 'Applications - NIYUKTHI',
  },
  {
  path: 'interviewer/dashboard',
  component: InterviewerWorkspaceComponent,
  canActivate: [dashboardRoleGuard],
  data: { role: 'interviewer' },
  title: 'Interviewer dashboard - NIYUKTHI',
},
{
  path: 'interviewer/interviews',
  component: InterviewerWorkspaceComponent,
  canActivate: [dashboardRoleGuard],
  data: { role: 'interviewer' },
  title: 'My interviews - NIYUKTHI',
},
  { path: '**', component: NotFoundComponent, title: 'Page not found - NIYUKTHI' },
];
