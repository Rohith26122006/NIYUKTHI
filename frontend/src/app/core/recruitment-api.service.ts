import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { CsrfService } from './csrf.service';
export { formatSalaryRange, isJobExpired } from './job-utils';

export type EmploymentType = 'full-time' | 'part-time' | 'contract' | 'internship';
export type WorkplaceType = 'onsite' | 'remote' | 'hybrid';
export type ApplicationStatus = 'submitted' | 'under_review' | 'shortlisted' | 'rejected' | 'accepted';


export interface CandidateDocument {
  _id: string; originalName: string; mimeType: string; size: number;
  category: 'resume' | 'marksheet' | 'certificate' | 'id_proof' | 'other';
  verificationStatus: 'pending' | 'verified' | 'needs_revision' | 'rejected';
  reviewerNote?: string; createdAt: string; downloadUrl: string;
}

export interface ProfileCompletion { total: number; threshold: number; eligible: boolean; breakdown: { personal: number; education: number; experience: number; skills: number; documents: number }; missing: string[]; }

export interface CandidateProfile {
  phone: string;
  location: string;
  headline: string;
  summary: string;
  education: { qualification: string; institution: string; year: string }[];
  skills: string[];
  experience: { title: string; organization: string; description: string }[];
  linkedin: string;
  github: string;
  portfolio: string;
}

export interface Job {
  _id: string;
  title: string;
  organization: string;
  location: string;
  employmentType: EmploymentType;
  workplaceType: WorkplaceType;
  description: string;
  responsibilities: string[];
  requirements: string[];
  skills: string[];
  salaryMin?: number;
  salaryMax?: number;
  applicationDeadline?: string;
  status: 'open' | 'closed';
  createdAt: string;
}

export interface Application {
  _id: string;
  coverLetter: string;
  status: ApplicationStatus;
  createdAt: string;
  candidate?: { name: string; email: string };
  matchScore?: number;
  matchBreakdown?: { skills: number; experience: number; education: number; weights: { skills: number; experience: number; education: number } };
  job?: Pick<Job, '_id' | 'title' | 'organization' | 'location' | 'status'>;
}

export interface ReviewAuditEvent { _id: string; action: 'verified' | 'needs_revision' | 'rejected'; remarks: string; createdAt: string; actor?: { name: string; email: string }; }

export interface JobApplicants {
  job: Job;
  applications: Application[];
}

export interface NewJob {
  title: string;
  organization: string;
  location: string;
  employmentType: EmploymentType;
  workplaceType: WorkplaceType;
  description: string;
  responsibilities: string[];
  requirements: string[];
  skills: string[];
  salaryMin?: number;
  salaryMax?: number;
  applicationDeadline?: string;
}

export interface JobUpdate {
  title?: string;
  organization?: string;
  location?: string;
  employmentType?: EmploymentType;
  workplaceType?: WorkplaceType;
  description?: string;
  responsibilities?: string[];
  requirements?: string[];
  skills?: string[];
  salaryMin?: number | null;
  salaryMax?: number | null;
  applicationDeadline?: string | null;
  status?: Job['status'];
}

interface ApiEnvelope<T> {
  success: true;
  data: T;
}

@Injectable({ providedIn: 'root' })
export class RecruitmentApiService {
  private readonly http = inject(HttpClient);
  private readonly csrf = inject(CsrfService);

  async getCandidateProfile(): Promise<CandidateProfile> {
    return (await firstValueFrom(this.http.get<ApiEnvelope<CandidateProfile>>('/api/candidate/profile'))).data;
  }

  async saveCandidateProfile(profile: CandidateProfile): Promise<CandidateProfile> {
    return (await this.csrf.protect(() =>
      this.http.put<ApiEnvelope<CandidateProfile>>('/api/candidate/profile', profile)
    )).data;
  }

  async getProfileCompletion(): Promise<ProfileCompletion> {
    return (await firstValueFrom(this.http.get<ApiEnvelope<ProfileCompletion>>('/api/candidate/profile/completion'))).data;
  }

  async listCandidateDocuments(): Promise<CandidateDocument[]> {
    return (await firstValueFrom(this.http.get<ApiEnvelope<CandidateDocument[]>>('/api/candidate/documents'))).data;
  }

  async uploadCandidateDocument(file: File, category: CandidateDocument['category']): Promise<CandidateDocument> {
    return (await this.csrf.protect(() => this.http.post<ApiEnvelope<CandidateDocument>>('/api/candidate/documents', file, {
      headers: { 'Content-Type': file.type, 'X-File-Name': encodeURIComponent(file.name), 'X-Document-Category': category },
    }))).data;
  }

  async deleteCandidateDocument(id: string): Promise<void> {
    await this.csrf.protect(() => this.http.delete<ApiEnvelope<{id:string}>>(`/api/candidate/documents/${encodeURIComponent(id)}`));
  }

  async listJobs(): Promise<Job[]> {
    return (await firstValueFrom(this.http.get<ApiEnvelope<Job[]>>('/api/jobs'))).data;
  }

  async getJob(id: string): Promise<Job> {
    return (await firstValueFrom(
      this.http.get<ApiEnvelope<Job>>(`/api/jobs/${encodeURIComponent(id)}`)
    )).data;
  }

  async listRecruiterJobs(): Promise<Job[]> {
    return (await firstValueFrom(this.http.get<ApiEnvelope<Job[]>>('/api/recruiter/jobs'))).data;
  }

  async createJob(job: NewJob): Promise<Job> {
    return (await this.csrf.protect(() =>
      this.http.post<ApiEnvelope<Job>>('/api/recruiter/jobs', job)
    )).data;
  }

  async updateJob(id: string, updates: JobUpdate): Promise<Job> {
    return (await this.csrf.protect(() =>
      this.http.patch<ApiEnvelope<Job>>(`/api/recruiter/jobs/${encodeURIComponent(id)}`, updates)
    )).data;
  }

  async deleteJob(id: string): Promise<void> {
    await this.csrf.protect(() =>
      this.http.delete<ApiEnvelope<{ id: string }>>(`/api/recruiter/jobs/${encodeURIComponent(id)}`)
    );
  }

  async apply(jobId: string, coverLetter: string): Promise<Application> {
    return (await this.csrf.protect(() =>
      this.http.post<ApiEnvelope<Application>>(`/api/jobs/${encodeURIComponent(jobId)}/applications`, {
        coverLetter,
      })
    )).data;
  }

  async listCandidateApplications(): Promise<Application[]> {
    return (await firstValueFrom(
      this.http.get<ApiEnvelope<Application[]>>('/api/candidate/applications')
    )).data;
  }

  async listRecruiterApplications(): Promise<Application[]> {
    return (await firstValueFrom(
      this.http.get<ApiEnvelope<Application[]>>('/api/recruiter/applications')
    )).data;
  }

  async listJobApplicants(jobId: string): Promise<JobApplicants> {
    return (await firstValueFrom(
      this.http.get<ApiEnvelope<JobApplicants>>(
        `/api/recruiter/jobs/${encodeURIComponent(jobId)}/applications`
      )
    )).data;
  }

  async listReviewDocuments(applicationId: string): Promise<CandidateDocument[]> {
    return (await firstValueFrom(this.http.get<ApiEnvelope<CandidateDocument[]>>(`/api/recruiter/applications/${encodeURIComponent(applicationId)}/documents`))).data;
  }

  async reviewDocument(applicationId: string, documentId: string, status: CandidateDocument['verificationStatus'], remarks: string): Promise<CandidateDocument> {
    return (await this.csrf.protect(() => this.http.patch<ApiEnvelope<CandidateDocument>>(`/api/recruiter/applications/${encodeURIComponent(applicationId)}/documents/${encodeURIComponent(documentId)}/review`, { status, remarks }))).data;
  }

  async listReviewAudit(applicationId: string): Promise<ReviewAuditEvent[]> {
    return (await firstValueFrom(this.http.get<ApiEnvelope<ReviewAuditEvent[]>>(`/api/recruiter/applications/${encodeURIComponent(applicationId)}/audit`))).data;
  }

  async listInterviewers(): Promise<{id:string;name:string;email:string}[]> {
    return (await firstValueFrom(this.http.get<ApiEnvelope<{id:string;name:string;email:string}[]>>('/api/recruiter/interviewers'))).data;
  }

  async scheduleInterview(applicationId: string, payload: {interviewerId:string;scheduledAt:string;mode:'online'|'onsite'|'phone';location?:string;notes?:string}): Promise<unknown> {
    return (await this.csrf.protect(() => this.http.post<ApiEnvelope<unknown>>(`/api/recruiter/applications/${encodeURIComponent(applicationId)}/interviews`, payload))).data;
  }

  async listApplicationInterviews(applicationId: string): Promise<{_id:string;scheduledAt:string;mode:string;status:string;interviewer?:{name:string;email:string}}[]> {
    return (await firstValueFrom(this.http.get<ApiEnvelope<{_id:string;scheduledAt:string;mode:string;status:string;interviewer?:{name:string;email:string}}[]>>(`/api/recruiter/applications/${encodeURIComponent(applicationId)}/interviews`))).data;
  }

  async createOffer(applicationId: string, payload: {salary:number;currency:'INR'|'USD'|'EUR';joiningDate:string;notes?:string}): Promise<unknown> {
    return (await this.csrf.protect(() => this.http.post<ApiEnvelope<unknown>>(`/api/recruiter/applications/${encodeURIComponent(applicationId)}/offers`, payload))).data;
  }

  async updateApplicationStatus(id: string, status: ApplicationStatus): Promise<Application> {
    return (await this.csrf.protect(() =>
      this.http.patch<ApiEnvelope<Application>>(
        `/api/recruiter/applications/${encodeURIComponent(id)}/status`,
        { status }
      )
    )).data;
  }
}

export function apiErrorMessage(error: unknown): string {
  if (!(error instanceof HttpErrorResponse)) {
    return 'The request could not be completed. Please try again.';
  }
  if (error.status === 0) return 'Cannot reach the server. Check your connection and try again.';
  const body = error.error as { message?: string } | null;
  if (error.status === 503) return 'The database is currently unavailable. Please try again shortly.';
  if (error.status === 401) return 'Your session has expired. Please sign in again.';
  if (error.status === 403) return 'You are not allowed to perform this action.';
  return body?.message || 'The request could not be completed. Please try again.';
}
