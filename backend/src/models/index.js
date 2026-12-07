'use strict';

const mongoose = require('mongoose');

const { Schema } = mongoose;

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, lowercase: true, trim: true, maxlength: 254, unique: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ['candidate', 'recruiter', 'admin', 'interviewer'], required: true },
    createdAt: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

const candidateProfileSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
    phone: { type: String, trim: true, maxlength: 24, default: '' },
    location: { type: String, trim: true, maxlength: 120, default: '' },
    headline: { type: String, trim: true, maxlength: 120, default: '' },
    summary: { type: String, trim: true, maxlength: 2000, default: '' },
    education: { type: [{ qualification: { type: String, trim: true, maxlength: 120 }, institution: { type: String, trim: true, maxlength: 160 }, year: { type: String, trim: true, maxlength: 12 } }], default: [] },
    skills: { type: [String], default: [] },
    experience: { type: [{ title: { type: String, trim: true, maxlength: 120 }, organization: { type: String, trim: true, maxlength: 160 }, description: { type: String, trim: true, maxlength: 1000 } }], default: [] },
    linkedin: { type: String, trim: true, maxlength: 300, default: '' },
    github: { type: String, trim: true, maxlength: 300, default: '' },
    portfolio: { type: String, trim: true, maxlength: 300, default: '' },
    updatedAt: { type: Date, default: Date.now },
  },
  { versionKey: false }
);


const candidateDocumentSchema = new Schema(
  {
    candidate: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    originalName: { type: String, required: true, maxlength: 180 },
    storedName: { type: String, required: true, unique: true, select: false },
    mimeType: { type: String, enum: ['application/pdf', 'image/jpeg', 'image/png'], required: true },
    size: { type: Number, required: true, min: 1, max: 10485760 },
    category: { type: String, enum: ['resume', 'marksheet', 'certificate', 'id_proof', 'other'], required: true },
    verificationStatus: { type: String, enum: ['pending', 'verified', 'needs_revision', 'rejected'], default: 'pending' },
    reviewerNote: { type: String, maxlength: 1000, default: '' },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    reviewedAt: { type: Date },
    createdAt: { type: Date, default: Date.now },
  },
  { versionKey: false }
);
candidateDocumentSchema.index({ candidate: 1, createdAt: -1 });

const auditEventSchema = new Schema(
  {
    actor: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    candidate: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    application: { type: Schema.Types.ObjectId, ref: 'Application', required: true, index: true },
    document: { type: Schema.Types.ObjectId, ref: 'CandidateDocument', required: true },
    action: { type: String, enum: ['verified', 'needs_revision', 'rejected'], required: true },
    remarks: { type: String, maxlength: 1000, default: '' },
    createdAt: { type: Date, default: Date.now },
  },
  { versionKey: false }
);
auditEventSchema.index({ application: 1, createdAt: -1 });

const sessionSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    tokenHash: { type: String, required: true, unique: true, select: false },
    expiresAt: { type: Date, required: true },
    createdAt: { type: Date, default: Date.now },
  },
  { versionKey: false }
);
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const jobSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 120 },
    organization: { type: String, required: true, trim: true, maxlength: 120 },
    location: { type: String, required: true, trim: true, maxlength: 120 },
    employmentType: {
      type: String,
      enum: ['full-time', 'part-time', 'contract', 'internship'],
      required: true,
    },
    workplaceType: {
      type: String,
      enum: ['onsite', 'remote', 'hybrid'],
      default: 'onsite',
      required: true,
    },
    description: { type: String, required: true, trim: true, maxlength: 5000 },
    responsibilities: { type: [String], default: [] },
    requirements: { type: [String], default: [] },
    skills: { type: [String], default: [] },
    salaryMin: { type: Number, min: 0 },
    salaryMax: { type: Number, min: 0 },
    applicationDeadline: { type: Date },
    status: { type: String, enum: ['open', 'closed'], default: 'open', required: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    createdAt: { type: Date, default: Date.now },
  },
  { versionKey: false }
);
jobSchema.index({ status: 1, createdAt: -1 });

const applicationSchema = new Schema(
  {
    candidate: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    job: { type: Schema.Types.ObjectId, ref: 'Job', required: true },
    coverLetter: { type: String, trim: true, maxlength: 3000, default: '' },
    status: {
      type: String,
      enum: ['submitted', 'under_review', 'shortlisted', 'rejected', 'accepted'],
      default: 'submitted',
      required: true,
    },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
  },
  { versionKey: false }
);
applicationSchema.index({ candidate: 1, job: 1 }, { unique: true });
applicationSchema.index({ job: 1, createdAt: -1 });



const interviewSchema = new Schema(
  {
    application: { type: Schema.Types.ObjectId, ref: 'Application', required: true, index: true },
    job: { type: Schema.Types.ObjectId, ref: 'Job', required: true, index: true },
    candidate: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    recruiter: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    interviewer: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    scheduledAt: { type: Date, required: true },
    mode: { type: String, enum: ['online', 'onsite', 'phone'], required: true },
    location: { type: String, trim: true, maxlength: 300, default: '' },
    notes: { type: String, trim: true, maxlength: 2000, default: '' },
    status: { type: String, enum: ['scheduled', 'completed', 'cancelled'], default: 'scheduled' },
    evaluation: { type: [{ criterion: { type: String, required: true, maxlength: 100 }, score: { type: Number, min: 1, max: 5, required: true }, comments: { type: String, maxlength: 1000, default: '' } }], default: [] },
    overallFeedback: { type: String, maxlength: 3000, default: '' },
    recommendation: { type: String, enum: ['strong_yes', 'yes', 'hold', 'no'], default: 'hold' },
    evaluatedAt: { type: Date },
    updatedAt: { type: Date, default: Date.now },
  },
  { versionKey: false }
);
interviewSchema.index({ interviewer: 1, scheduledAt: 1 });

const offerSchema = new Schema(
  {
    application: { type: Schema.Types.ObjectId, ref: 'Application', required: true, unique: true },
    job: { type: Schema.Types.ObjectId, ref: 'Job', required: true },
    candidate: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    recruiter: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    salary: { type: Number, min: 0, required: true },
    currency: { type: String, enum: ['INR', 'USD', 'EUR'], default: 'INR' },
    joiningDate: { type: Date, required: true },
    notes: { type: String, maxlength: 2000, default: '' },
    status: { type: String, enum: ['pending_approval', 'approved', 'rejected', 'sent', 'accepted', 'declined'], default: 'pending_approval' },
    decidedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    decidedAt: { type: Date },
    decisionNote: { type: String, maxlength: 1000, default: '' },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

const notificationSchema = new Schema(
  {
    recipient: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: { type: String, enum: ['interview_scheduled', 'interview_updated', 'offer_created', 'offer_decision', 'document_reviewed', 'application_status'], required: true },
    title: { type: String, required: true, maxlength: 160 },
    message: { type: String, required: true, maxlength: 500 },
    relatedId: { type: Schema.Types.ObjectId },
    readAt: { type: Date },
    createdAt: { type: Date, default: Date.now },
  },
  { versionKey: false }
);
notificationSchema.index({ recipient: 1, createdAt: -1 });

const model = (name, schema) => mongoose.models[name] || mongoose.model(name, schema);

module.exports = {
  User: model('User', userSchema),
  CandidateProfile: model('CandidateProfile', candidateProfileSchema),
  CandidateDocument: model('CandidateDocument', candidateDocumentSchema),
  AuditEvent: model('AuditEvent', auditEventSchema),
  Session: model('Session', sessionSchema),
  Job: model('Job', jobSchema),
  Application: model('Application', applicationSchema),
  Interview: model('Interview', interviewSchema),
  Offer: model('Offer', offerSchema),
  Notification: model('Notification', notificationSchema),
};
