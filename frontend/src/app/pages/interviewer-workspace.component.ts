import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { CsrfService } from '../core/csrf.service';

interface InterviewRow { _id: string; scheduledAt: string; mode: string; status: string; notes: string; candidate?: { name: string; email: string }; job?: { title: string; organization: string }; }
interface Envelope<T> { success: true; data: T; }
const RUBRIC = ['Role knowledge', 'Problem solving', 'Communication', 'Practical skills', 'Collaboration'];

@Component({ selector: 'app-interviewer-workspace', standalone: true, imports: [CommonModule, FormsModule], template: `
<section class="dashboard-page">
  <header class="dashboard__heading"><div><p class="dashboard__eyebrow">INTERVIEWER WORKSPACE</p><h1>My interviews</h1><p>Review your assigned interviews and submit structured feedback.</p></div><button class="btn btn--secondary" type="button" (click)="load()">Refresh</button></header>
  @if (error()) { <p class="alert alert--error" role="alert">{{ error() }}</p> }
  @if (success()) { <p class="alert alert--success" role="status">{{ success() }}</p> }
  <div class="workspace-grid">
    <section class="panel"><h2>Interview schedule</h2>
      @if (!rows().length) { <p class="muted">No interviews have been assigned to you yet.</p> }
      @for (row of rows(); track row._id) {
        <button class="application-card" type="button" (click)="select(row)" [class.is-active]="selected()?._id === row._id">
          <strong>{{ row.candidate?.name || 'Candidate' }}</strong><span>{{ row.job?.title || 'Role' }}</span><small>{{ row.scheduledAt | date:'medium' }} · {{ row.mode }} · {{ row.status }}</small>
        </button>
      }
    </section>
    <section class="panel">
      @if (selected(); as interview) {
        <h2>Evaluation rubric</h2><p>{{ interview.candidate?.name }} · {{ interview.job?.title }}</p>
        @for (criterion of rubric; track criterion; let i = $index) {
          <label class="form-field"><span>{{ criterion }} (1–5)</span><select [ngModel]="scores()[i]" (ngModelChange)="setScore(i, $event)"><option [ngValue]="0">Choose score</option>@for (n of [1,2,3,4,5]; track n) { <option [ngValue]="n">{{ n }}</option> }</select></label>
        }
        <label class="form-field"><span>Recommendation</span><select [(ngModel)]="recommendation"><option value="strong_yes">Strong yes</option><option value="yes">Yes</option><option value="hold">Hold</option><option value="no">No</option></select></label>
        <label class="form-field"><span>Overall feedback (required)</span><textarea rows="4" [(ngModel)]="feedback" maxlength="3000"></textarea></label>
        <button class="btn btn--primary" type="button" [disabled]="saving()" (click)="submit()">{{ saving() ? 'Submitting…' : 'Submit evaluation' }}</button>
      } @else { <p class="muted">Select an interview to complete its evaluation.</p> }
    </section>
  </div>
</section>`, styles: [`:host{display:block}.workspace-grid{display:grid;grid-template-columns:minmax(260px,.85fr) minmax(320px,1.15fr);gap:20px}.panel{background:var(--surface);border:1px solid var(--border);border-radius:8px;padding:20px;min-width:0}.application-card{display:flex;flex-direction:column;gap:5px;width:100%;text-align:left;padding:13px;margin:8px 0;border:1px solid var(--border);border-radius:7px;background:var(--surface);color:var(--text);cursor:pointer}.application-card.is-active{border-color:var(--primary);background:var(--primary-tint)}.application-card small,.muted{color:var(--text-muted)}.form-field{display:grid;gap:6px;margin:13px 0;color:var(--text-secondary)}.form-field input,.form-field select,.form-field textarea{width:100%;padding:10px;border:1px solid var(--border-strong);border-radius:6px;background:var(--surface);color:var(--text)}@media(max-width:800px){.workspace-grid{grid-template-columns:1fr}}`] })
export class InterviewerWorkspaceComponent implements OnInit {
  private readonly http = inject(HttpClient); private readonly csrf = inject(CsrfService);
  readonly rows = signal<InterviewRow[]>([]); readonly selected = signal<InterviewRow | null>(null);
  readonly scores = signal<number[]>([0,0,0,0,0]); readonly error = signal(''); readonly success = signal(''); readonly saving = signal(false);
  readonly rubric = RUBRIC; recommendation = 'hold'; feedback = '';
  ngOnInit(): void { void this.load(); }
  async load(): Promise<void> { this.error.set(''); try { this.rows.set((await firstValueFrom(this.http.get<Envelope<InterviewRow[]>>('/api/interviewer/interviews'))).data); } catch { this.error.set('Could not load interviews. Check your session and server connection.'); } }
  select(row: InterviewRow): void { this.selected.set(row); this.scores.set([0,0,0,0,0]); this.recommendation='hold'; this.feedback=''; this.success.set(''); }
  setScore(index: number, value: number): void { const next=[...this.scores()]; next[index]=Number(value); this.scores.set(next); }
  async submit(): Promise<void> { const row=this.selected(); if(!row) return; if(this.scores().some(v=>v<1||v>5)||!this.feedback.trim()){this.error.set('Score all five criteria and provide overall feedback.');return;} this.saving.set(true);this.error.set('');this.success.set('');try{await this.csrf.protect(()=>this.http.patch(`/api/interviewer/interviews/${encodeURIComponent(row._id)}/evaluation`,{evaluation:this.rubric.map((criterion,i)=>({criterion,score:this.scores()[i]})),recommendation:this.recommendation,overallFeedback:this.feedback}));this.success.set('Evaluation submitted successfully.');this.selected.set({...row,status:'completed'});this.rows.update(items=>items.map(item=>item._id===row._id?{...item,status:'completed'}:item));}catch{this.error.set('Evaluation could not be submitted. Please try again.');}finally{this.saving.set(false);} }
}
