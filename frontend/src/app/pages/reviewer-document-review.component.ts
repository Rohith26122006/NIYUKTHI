import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthApiService } from '../core/auth-api.service';
import { apiErrorMessage, CandidateDocument, RecruitmentApiService, ReviewAuditEvent } from '../core/recruitment-api.service';

@Component({
  selector: 'app-reviewer-document-review', standalone: true, imports: [DatePipe, FormsModule, RouterLink],
  template: `
    <section class="dashboard review-page">
      <nav class="breadcrumbs"><a routerLink="/recruiter/applications">Applications</a><span>/</span><span>Document review</span></nav>
      <header class="dashboard__heading"><div><p class="dashboard__eyebrow">RECRUITER WORKSPACE · DOCUMENT AUDIT</p><h1>Candidate documents</h1><p>Review uploaded evidence and record a traceable decision.</p></div><button class="btn btn--secondary" type="button" (click)="reload()">Refresh</button></header>
      @if (error()) { <p class="alert alert--error" role="alert">{{ error() }}</p> }
      @if (message()) { <p class="notice notice--success" role="status">{{ message() }}</p> }
      @if (loading()) { <div class="loading-panel">Loading candidate documents…</div> }
      @else if (!documents().length) { <section class="panel empty-state"><strong>No candidate documents</strong><p>This candidate has not uploaded documents yet.</p></section> }
      @else {
        <div class="review-layout">
          <section class="panel review-viewer">
            <div class="panel__heading"><div><h2>{{ selected()?.originalName || 'Select a document' }}</h2><p>{{ selected() ? categoryLabel(selected()!.category) + ' · ' + formatSize(selected()!.size) : 'Document preview' }}</p></div></div>
            <div class="review-viewer__toolbar"><button class="btn btn--secondary btn--small" type="button" (click)="zoomOut()">−</button><span>{{ zoom() }}%</span><button class="btn btn--secondary btn--small" type="button" (click)="zoomIn()">+</button><button class="btn btn--secondary btn--small" type="button" (click)="rotate()">Rotate image</button><a class="btn btn--secondary btn--small" [href]="previewUrl()" target="_blank" rel="noopener">Open original</a></div>
            @if (selected(); as doc) {
              @if (doc.mimeType === 'application/pdf') { <iframe class="review-viewer__frame" [src]="safePreviewUrl()" title="Candidate PDF document"></iframe> }
              @else { <div class="review-viewer__image"><img [src]="previewUrl()" [style.transform]="'rotate(' + rotation() + 'deg) scale(' + zoom()/100 + ')'" [alt]="doc.originalName" /></div> }
            }
          </section>
          <aside class="panel review-actions">
            <h2>Document queue</h2>
            <div class="review-document-list">@for (doc of documents(); track doc._id) { <button type="button" class="review-document-item" [class.is-active]="selected()?._id === doc._id" (click)="select(doc)"><span><strong>{{ doc.originalName }}</strong><small>{{ categoryLabel(doc.category) }}</small></span><span class="document-status" [class]="'document-status document-status--' + doc.verificationStatus">{{ statusLabel(doc.verificationStatus) }}</span></button> }</div>
            @if (selected(); as doc) {
              <div class="review-action-form"><h3>Verification decision</h3><p class="muted">A remark is required for revision or rejection.</p><label class="filter-field"><span>Reviewer remarks</span><textarea rows="4" maxlength="1000" [(ngModel)]="remarks" placeholder="Explain any issue clearly…"></textarea></label>
                <button class="btn btn--primary btn--block" type="button" [disabled]="saving()" (click)="decide('verified')">{{ saving() ? 'Saving…' : 'Mark verified' }}</button>
                <button class="btn btn--secondary btn--block" type="button" [disabled]="saving()" (click)="decide('needs_revision')">Flag for revision</button>
                <button class="btn btn--danger btn--block" type="button" [disabled]="saving()" (click)="decide('rejected')">Reject document</button>
              </div>
            }
          </aside>
        </div>
      }
      <section class="panel review-audit"><div class="panel__heading"><div><h2>Audit history</h2><p>Recent document decisions for this application.</p></div></div>
        @if (!audit().length) { <p class="muted">No review actions recorded yet.</p> } @else { @for (event of audit(); track event._id) { <div class="review-audit__row"><strong>{{ statusLabel(event.action) }}</strong><span>{{ event.actor?.name || 'Reviewer' }} · {{ event.createdAt | date:'medium' }}</span><p>{{ event.remarks || 'No remarks' }}</p></div> } }
      </section>
    </section>
  `,
})
export class ReviewerDocumentReviewComponent implements OnInit {
  private readonly sanitizer = inject(DomSanitizer);
  private readonly api = inject(RecruitmentApiService); private readonly auth = inject(AuthApiService); private readonly route = inject(ActivatedRoute);
  readonly documents = signal<CandidateDocument[]>([]); readonly selected = signal<CandidateDocument | null>(null); readonly audit = signal<ReviewAuditEvent[]>([]);
  readonly loading = signal(true); readonly saving = signal(false); readonly error = signal(''); readonly message = signal(''); readonly zoom = signal(100); readonly rotation = signal(0);
  readonly applicationId = this.route.snapshot.paramMap.get('applicationId') || '';
  readonly previewUrl = () => this.selected()?.downloadUrl || '';
  readonly safePreviewUrl = (): SafeResourceUrl => this.sanitizer.bypassSecurityTrustResourceUrl(this.previewUrl());
  async ngOnInit(): Promise<void> { await this.reload(); }
  async reload(): Promise<void> { this.loading.set(true); this.error.set(''); try { const [docs, events] = await Promise.all([this.api.listReviewDocuments(this.applicationId), this.api.listReviewAudit(this.applicationId)]); this.documents.set(docs); this.audit.set(events); if (!this.selected() || !docs.some(x => x._id === this.selected()?._id)) this.selected.set(docs[0] || null); } catch(e) { await this.auth.handleUnauthorized(e); this.error.set(apiErrorMessage(e)); } finally { this.loading.set(false); } }
  select(doc: CandidateDocument): void { this.selected.set(doc); this.remarks = doc.reviewerNote || ''; this.zoom.set(100); this.rotation.set(0); }
  remarks = '';
  async decide(status: 'verified' | 'needs_revision' | 'rejected'): Promise<void> { const doc = this.selected(); if (!doc) return; if (status !== 'verified' && !this.remarks.trim()) { this.error.set('Add reviewer remarks before requesting a revision or rejecting this document.'); return; } this.saving.set(true); this.error.set(''); try { const updated = await this.api.reviewDocument(this.applicationId, doc._id, status, this.remarks); this.documents.update(items => items.map(x => x._id === updated._id ? { ...x, ...updated } : x)); this.selected.set({ ...doc, ...updated }); this.audit.set(await this.api.listReviewAudit(this.applicationId)); this.message.set(`Document marked ${status.replace('_', ' ')}.`); } catch(e) { this.error.set(apiErrorMessage(e)); } finally { this.saving.set(false); } }
  zoomIn(): void { this.zoom.update(x => Math.min(200, x + 10)); }
  zoomOut(): void { this.zoom.update(x => Math.max(50, x - 10)); }
  rotate(): void { this.rotation.update(x => (x + 90) % 360); }
  categoryLabel(v: string): string { return ({ resume: 'Resume / CV', marksheet: 'Marksheet', certificate: 'Certificate', id_proof: 'Identity proof', other: 'Other' } as Record<string,string>)[v] || v; }
  statusLabel(v: string): string { return ({ pending: 'Pending', verified: 'Verified', needs_revision: 'Needs revision', rejected: 'Rejected' } as Record<string,string>)[v] || v; }
  formatSize(n: number): string { return n < 1048576 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1048576).toFixed(1)} MB`; }
}
