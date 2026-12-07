import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { AuthApiService } from '../core/auth-api.service';
import { apiErrorMessage, CandidateDocument, RecruitmentApiService } from '../core/recruitment-api.service';

@Component({
  selector: 'app-candidate-documents', standalone: true, imports: [DatePipe],
  template: `
    <section class="dashboard documents-page">
      <header class="dashboard__heading"><div><p class="dashboard__eyebrow">CANDIDATE WORKSPACE</p><h1>Document centre</h1><p>Keep your resume, marksheets and supporting certificates ready for applications.</p></div><span class="document-count">{{ documents().length }} files</span></header>
      @if (error()) { <div class="alert alert--error" role="alert">{{ error() }}</div> }
      @if (message()) { <div class="notice notice--success" role="status">{{ message() }}</div> }
      <section class="panel document-upload-panel">
        <div class="document-upload-icon">↑</div><div><h2>Upload a document</h2><p>PDF, JPG or PNG · Maximum 10 MB per file. Files are private to your account.</p></div>
        <div class="document-upload-controls"><label class="filter-field"><span>Document type</span><select #category><option value="resume">Resume / CV</option><option value="marksheet">Marksheet</option><option value="certificate">Certificate</option><option value="id_proof">Identity proof</option><option value="other">Other</option></select></label><label class="btn btn--primary document-file-button">{{ uploading() ? 'Uploading…' : 'Choose file' }}<input type="file" accept="application/pdf,image/jpeg,image/png" [disabled]="uploading()" (change)="upload($event, category.value)" /></label></div>
      </section>
      <section class="panel document-list-panel"><div class="panel__heading"><div><h2>Your documents</h2><p>Uploaded files and their review status.</p></div><button class="btn btn--secondary btn--small" type="button" (click)="reload()">Refresh</button></div>
        @if (loading()) { <div class="loading-panel">Loading documents…</div> }
        @else if (!documents().length) { <div class="empty-state"><strong>No documents uploaded yet</strong><p>Add your CV or marksheet to keep your application materials organized.</p></div> }
        @else { <div class="document-list">@for (doc of documents(); track doc._id) { <article class="document-row"><div class="document-file-icon">{{ doc.mimeType === 'application/pdf' ? 'PDF' : 'IMG' }}</div><div class="document-main"><strong>{{ doc.originalName }}</strong><span>{{ categoryLabel(doc.category) }} · {{ formatSize(doc.size) }} · {{ doc.createdAt | date:'mediumDate' }}</span>@if(doc.reviewerNote){<small class="document-note">Reviewer note: {{ doc.reviewerNote }}</small>}</div><span class="document-status" [class]="'document-status document-status--'+doc.verificationStatus">{{ statusLabel(doc.verificationStatus) }}</span><div class="document-actions"><a class="btn btn--secondary btn--small" [href]="doc.downloadUrl" target="_blank" rel="noopener">View</a><label class="btn btn--secondary btn--small document-replace-button">Replace<input type="file" accept="application/pdf,image/jpeg,image/png" (change)="replace(doc, $event)" /></label><button class="btn btn--danger btn--small" type="button" (click)="remove(doc)">Delete</button></div></article> }</div> }
      </section>
      <p class="document-privacy"><strong>Privacy:</strong> Documents are stored outside the public web directory. Candidates can manage their own files. Assigned recruiters can review documents linked to their applications.</p>
    </section>
  `,
})
export class CandidateDocumentsComponent implements OnInit {
  private readonly api = inject(RecruitmentApiService); private readonly auth = inject(AuthApiService);
  protected readonly documents = signal<CandidateDocument[]>([]); protected readonly loading = signal(true); protected readonly uploading = signal(false); protected readonly error = signal(''); protected readonly message = signal('');
  async ngOnInit(): Promise<void> { await this.reload(); }
  protected async reload(): Promise<void> { this.loading.set(true); this.error.set(''); try { this.documents.set(await this.api.listCandidateDocuments()); } catch(e) { await this.auth.handleUnauthorized(e); this.error.set(apiErrorMessage(e)); } finally { this.loading.set(false); } }
  protected async upload(event: Event, category: string): Promise<void> { const input = event.target as HTMLInputElement; const file = input.files?.[0]; if (!file) return; this.error.set(''); this.message.set(''); if (file.size > 10*1024*1024) { this.error.set('Choose a file smaller than 10 MB.'); input.value=''; return; } if (!['application/pdf','image/jpeg','image/png'].includes(file.type)) { this.error.set('Only PDF, JPG and PNG files are supported.'); input.value=''; return; } this.uploading.set(true); try { await this.api.uploadCandidateDocument(file, category as CandidateDocument['category']); this.message.set('Document uploaded successfully.'); await this.reload(); } catch(e) { await this.auth.handleUnauthorized(e); this.error.set(apiErrorMessage(e)); } finally { this.uploading.set(false); input.value=''; } }
  protected async replace(doc: CandidateDocument, event: Event): Promise<void> {
    const input = event.target as HTMLInputElement; const file = input.files?.[0]; if (!file) return;
    if (file.size > 10 * 1024 * 1024 || !['application/pdf','image/jpeg','image/png'].includes(file.type)) { this.error.set('Choose a PDF, JPG or PNG file up to 10 MB.'); input.value = ''; return; }
    this.error.set(''); this.message.set(''); this.uploading.set(true);
    try {
      await this.api.uploadCandidateDocument(file, doc.category);
      await this.api.deleteCandidateDocument(doc._id);
      this.message.set('Document replaced successfully. Its review status is now pending.');
      await this.reload();
    } catch(e) { this.error.set(apiErrorMessage(e)); }
    finally { this.uploading.set(false); input.value = ''; }
  }

  protected async remove(doc: CandidateDocument): Promise<void> { if (!confirm(`Delete ${doc.originalName}?`)) return; try { await this.api.deleteCandidateDocument(doc._id); this.documents.update(items=>items.filter(x=>x._id!==doc._id)); this.message.set('Document deleted.'); } catch(e) { this.error.set(apiErrorMessage(e)); } }
  protected categoryLabel(v: string): string { return ({resume:'Resume / CV',marksheet:'Marksheet',certificate:'Certificate',id_proof:'Identity proof',other:'Other'} as Record<string,string>)[v] || v; }
  protected statusLabel(v: string): string { return ({pending:'Pending review',verified:'Verified',needs_revision:'Needs revision',rejected:'Rejected'} as Record<string,string>)[v] || v; }
  protected formatSize(n: number): string { return n < 1024*1024 ? `${Math.max(1,Math.round(n/1024))} KB` : `${(n/1024/1024).toFixed(1)} MB`; }
}
