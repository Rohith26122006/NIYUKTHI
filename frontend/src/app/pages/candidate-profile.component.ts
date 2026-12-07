import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthApiService } from '../core/auth-api.service';
import { apiErrorMessage, CandidateDocument, CandidateProfile, RecruitmentApiService } from '../core/recruitment-api.service';

const EMPTY_PROFILE: CandidateProfile = {
  phone: '', location: '', headline: '', summary: '', education: [],
  skills: [], experience: [], linkedin: '', github: '', portfolio: '',
};

@Component({
  selector: 'app-candidate-profile',
  standalone: true,
  imports: [FormsModule],
  template: `
    <section class="dashboard profile-page">
      <header class="dashboard__heading">
        <div><p class="dashboard__eyebrow">Candidate workspace</p><h1>My profile</h1>
          <p>Keep your professional information current so recruiters can understand your experience.</p></div>
        <button class="btn btn--primary" type="button" [disabled]="saving() || loading()" (click)="save()">
          {{ saving() ? 'Saving…' : 'Save profile' }}
        </button>
      </header>
      @if (error()) { <p class="alert alert--error" role="alert">{{ error() }}</p> }
      @if (message()) { <p class="notice notice--success" role="status">{{ message() }}</p> }
      @if (loading()) { <div class="loading-panel" role="status">Loading your profile…</div> } @else {
        <section class="panel profile-progress">
          <div class="panel__heading"><div><h2>Profile strength</h2><p>Personal 20% · Education 30% · Experience 20% · Skills 15% · Documents 15%</p></div><strong>{{ completion() }}%</strong></div>
          <div class="profile-progress__track"><span [style.width.%]="completion()"></span></div>
        </section>
        <form class="profile-form" (ngSubmit)="save()">
          <section class="panel">
            <div class="panel__heading"><div><h2>Personal information</h2><p>Your account identity is managed securely by NIYUKTHI.</p></div></div>
            <div class="form-grid">
              <label class="filter-field"><span>Full name</span><input [value]="auth.currentUser()?.name || ''" disabled /></label>
              <label class="filter-field"><span>Email address</span><input [value]="auth.currentUser()?.email || ''" disabled /></label>
              <label class="filter-field"><span>Phone number</span><input name="phone" [(ngModel)]="form.phone" maxlength="24" placeholder="+91…" /></label>
              <label class="filter-field"><span>Location</span><input name="location" [(ngModel)]="form.location" maxlength="120" placeholder="City, State" /></label>
              <label class="filter-field form-grid__wide"><span>Professional headline</span><input name="headline" [(ngModel)]="form.headline" maxlength="120" placeholder="e.g. Computer Science student | Full-stack developer" /></label>
              <label class="filter-field form-grid__wide"><span>Professional summary</span><textarea name="summary" [(ngModel)]="form.summary" rows="4" maxlength="2000" placeholder="Briefly describe your background, strengths and career interests."></textarea></label>
            </div>
          </section>
          <section class="panel">
            <div class="panel__heading"><div><h2>Skills</h2><p>Separate skills with commas.</p></div></div>
            <label class="filter-field"><span>Technical and professional skills</span><input name="skills" [(ngModel)]="skillsText" placeholder="Angular, Node.js, MongoDB, SQL" /></label>
          </section>
          <section class="panel">
            <div class="panel__heading"><div><h2>Education</h2><p>Add your highest or most relevant qualification.</p></div></div>
            @for (item of form.education; track $index; let i = $index) {
              <div class="form-grid profile-entry">
                <label class="filter-field"><span>Qualification</span><input [name]="'qualification'+i" [(ngModel)]="item.qualification" /></label>
                <label class="filter-field"><span>Institution</span><input [name]="'institution'+i" [(ngModel)]="item.institution" /></label>
                <label class="filter-field"><span>Year</span><input [name]="'year'+i" [(ngModel)]="item.year" maxlength="12" /></label>
                <button class="btn btn--secondary btn--small" type="button" (click)="removeEducation(i)">Remove</button>
              </div>
            }
            <button class="btn btn--secondary" type="button" (click)="addEducation()">+ Add education</button>
          </section>
          <section class="panel">
            <div class="panel__heading"><div><h2>Experience</h2><p>Include internships, projects or employment experience.</p></div></div>
            @for (item of form.experience; track $index; let i = $index) {
              <div class="form-grid profile-entry">
                <label class="filter-field"><span>Role / title</span><input [name]="'expTitle'+i" [(ngModel)]="item.title" /></label>
                <label class="filter-field"><span>Organization</span><input [name]="'expOrg'+i" [(ngModel)]="item.organization" /></label>
                <label class="filter-field form-grid__wide"><span>Description</span><textarea [name]="'expDesc'+i" [(ngModel)]="item.description" rows="3"></textarea></label>
                <button class="btn btn--secondary btn--small" type="button" (click)="removeExperience(i)">Remove</button>
              </div>
            }
            <button class="btn btn--secondary" type="button" (click)="addExperience()">+ Add experience</button>
          </section>
          <section class="panel">
            <div class="panel__heading"><div><h2>Professional links</h2><p>Share profiles that help recruiters learn more about your work.</p></div></div>
            <div class="form-grid">
              <label class="filter-field"><span>LinkedIn URL</span><input type="url" name="linkedin" [(ngModel)]="form.linkedin" placeholder="https://linkedin.com/in/…" /></label>
              <label class="filter-field"><span>GitHub URL</span><input type="url" name="github" [(ngModel)]="form.github" placeholder="https://github.com/…" /></label>
              <label class="filter-field form-grid__wide"><span>Portfolio URL</span><input type="url" name="portfolio" [(ngModel)]="form.portfolio" placeholder="https://…" /></label>
            </div>
          </section>
          <div class="profile-form__actions"><button class="btn btn--primary" type="submit" [disabled]="saving()">{{ saving() ? 'Saving…' : 'Save changes' }}</button></div>
        </form>
      }
    </section>
  `,
})
export class CandidateProfileComponent implements OnInit {
  private readonly api = inject(RecruitmentApiService);
  protected readonly auth = inject(AuthApiService);
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly message = signal('');
  protected form: CandidateProfile = { ...EMPTY_PROFILE };
  protected skillsText = '';
  protected documents: CandidateDocument[] = [];
  protected completion(): number {
    const p = this.form;
    const personal = [p.phone, p.location, p.headline, p.summary].filter(x => !!x?.trim()).length / 4 * 20;
    const education = p.education.some(x => !!x.qualification?.trim() && !!x.institution?.trim() && !!x.year?.trim()) ? 30 : 0;
    const experience = p.experience.some(x => !!x.title?.trim() && !!x.organization?.trim() && !!x.description?.trim()) || education > 0 ? 20 : 0;
    const skills = p.skills.filter(x => !!x.trim()).length >= 3 ? 15 : 0;
    const categories = new Set(this.documents.map(x => x.category));
    const docs = categories.has('resume') && (categories.has('marksheet') || categories.has('certificate')) ? 15 : 0;
    return Math.round(personal + education + experience + skills + docs);
  }

  async ngOnInit(): Promise<void> {
    try {
      this.form = { ...EMPTY_PROFILE, ...await this.api.getCandidateProfile() };
      this.skillsText = this.form.skills.join(', ');
      this.documents = await this.api.listCandidateDocuments();
    } catch (e) {
      await this.auth.handleUnauthorized(e);
      this.error.set(apiErrorMessage(e));
    } finally { this.loading.set(false); }
  }

  protected addEducation(): void { this.form.education.push({ qualification: '', institution: '', year: '' }); }
  protected removeEducation(i: number): void { this.form.education.splice(i, 1); }
  protected addExperience(): void { this.form.experience.push({ title: '', organization: '', description: '' }); }
  protected removeExperience(i: number): void { this.form.experience.splice(i, 1); }

  protected async save(): Promise<void> {
    this.error.set(''); this.message.set('');
    const urls = [this.form.linkedin, this.form.github, this.form.portfolio].filter(Boolean);
    if (urls.some(url => !/^https:\/\//i.test(url))) {
      this.error.set('Professional links must use https:// URLs.'); return;
    }
    this.saving.set(true);
    try {
      this.form.skills = [...new Set(this.skillsText.split(',').map(x => x.trim()).filter(Boolean))].slice(0, 40);
      this.form = { ...this.form, ...await this.api.saveCandidateProfile(this.form) };
      this.skillsText = this.form.skills.join(', ');
      this.message.set('Your profile has been saved.');
    } catch (e) {
      await this.auth.handleUnauthorized(e);
      this.error.set(apiErrorMessage(e));
    } finally { this.saving.set(false); }
  }
}
