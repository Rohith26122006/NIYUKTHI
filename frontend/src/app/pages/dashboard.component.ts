import { Component, inject } from '@angular/core';
import { AuthApiService } from '../core/auth-api.service';
import { CandidateDashboardComponent } from './candidate-dashboard.component';
import { RecruiterDashboardComponent } from './recruiter-dashboard.component';
import { InterviewerWorkspaceComponent } from './interviewer-workspace.component';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CandidateDashboardComponent, RecruiterDashboardComponent, InterviewerWorkspaceComponent],
  template: `
    @if (auth.currentUser()?.role === 'candidate') {
      <app-candidate-dashboard />
    } @else if (auth.currentUser()?.role === 'interviewer') {
      <app-interviewer-workspace />
    } @else if (auth.currentUser()?.role === 'recruiter' || auth.currentUser()?.role === 'admin') {
      <app-recruiter-dashboard />
    } @else {
      <p role="status">Checking your signed-in account…</p>
    }
  `,
})
export class DashboardComponent {
  protected readonly auth = inject(AuthApiService);
}
