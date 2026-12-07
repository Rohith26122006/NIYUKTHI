'use strict';

const express = require('express');
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const { asyncHandler } = require('../utils/asyncHandler');
const { requireDb } = require('../middlewares/requireDb');
const { createAuthentication } = require('../middlewares/authentication');
const { calculateProfileCompletion } = require('../utils/profileCompletion');

const PROFILE_FIELDS = [
  'phone', 'location', 'headline', 'summary', 'education', 'skills',
  'experience', 'linkedin', 'github', 'portfolio',
];

function createCandidateRouter({ monitor, getModels }) {
  const router = express.Router();
  const { authenticate, requireRole } = createAuthentication({ getModels });

  router.get('/candidate/profile', requireDb(monitor), authenticate, requireRole('candidate'), asyncHandler(async (req, res) => {
    const { CandidateProfile } = await getModels();
    const profile = await CandidateProfile.findOne({ user: req.authUser._id }).lean();
    return res.status(200).json({ success: true, data: profile || {
      phone: '', location: '', headline: '', summary: '', education: [], skills: [],
      experience: [], linkedin: '', github: '', portfolio: ''
    } });
  }));

  router.put('/candidate/profile', requireDb(monitor), authenticate, requireRole('candidate'), asyncHandler(async (req, res) => {
    const { CandidateProfile } = await getModels();
    const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
    const update = {};
    for (const key of PROFILE_FIELDS) if (Object.prototype.hasOwnProperty.call(body, key)) update[key] = body[key];

    const stringLimits = { phone: 24, location: 120, headline: 120, summary: 2000, linkedin: 300, github: 300, portfolio: 300 };
    for (const [key, max] of Object.entries(stringLimits)) {
      if (update[key] !== undefined && (typeof update[key] !== 'string' || update[key].length > max)) {
        return res.status(400).json({ success: false, code: 'VALIDATION_ERROR', message: `Invalid ${key} value.` });
      }
    }
    if (update.skills !== undefined && (!Array.isArray(update.skills) || update.skills.length > 40 || update.skills.some(x => typeof x !== 'string' || x.length > 60))) {
      return res.status(400).json({ success: false, code: 'VALIDATION_ERROR', message: 'Skills must be a list of up to 40 short text values.' });
    }
    for (const key of ['education', 'experience']) {
      if (update[key] !== undefined && (!Array.isArray(update[key]) || update[key].length > 20 || update[key].some(x => !x || typeof x !== 'object' || Array.isArray(x)))) {
        return res.status(400).json({ success: false, code: 'VALIDATION_ERROR', message: `Invalid ${key} entries.` });
      }
    }
    const profile = await CandidateProfile.findOneAndUpdate(
      { user: req.authUser._id },
      { $set: { ...update, updatedAt: new Date() }, $setOnInsert: { user: req.authUser._id } },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    ).lean();
    return res.status(200).json({ success: true, data: profile });
  }));


  const uploadRoot = path.resolve(process.env.PRIVATE_UPLOAD_DIR || path.join(process.cwd(), 'private-uploads'));
  const allowedTypes = new Set(['application/pdf', 'image/jpeg', 'image/png']);
  const categories = new Set(['resume', 'marksheet', 'certificate', 'id_proof', 'other']);

  router.get('/candidate/profile/completion', requireDb(monitor), authenticate, requireRole('candidate'), asyncHandler(async (req, res) => {
    const { CandidateProfile, CandidateDocument } = await getModels();
    const [profile, documents] = await Promise.all([
      CandidateProfile.findOne({ user: req.authUser._id }).lean(),
      CandidateDocument.find({ candidate: req.authUser._id }).select('category').lean(),
    ]);
    return res.status(200).json({ success: true, data: calculateProfileCompletion(profile || {}, documents) });
  }));

  router.get('/candidate/documents', requireDb(monitor), authenticate, requireRole('candidate'), asyncHandler(async (req, res) => {
    const { CandidateDocument } = await getModels();
    const documents = await CandidateDocument.find({ candidate: req.authUser._id }).select('-storedName').sort({ createdAt: -1 }).lean();
    res.json({ success: true, data: documents.map(d => ({ ...d, downloadUrl: `/api/candidate/documents/${d._id}/file` })) });
  }));

  router.post('/candidate/documents', requireDb(monitor), authenticate, requireRole('candidate'), express.raw({ type: ['application/pdf', 'image/jpeg', 'image/png'], limit: '10mb' }), asyncHandler(async (req, res) => {
    const { CandidateDocument } = await getModels();
    const mimeType = req.headers['content-type'];
    const category = String(req.headers['x-document-category'] || 'other');
    let incomingName = String(req.headers['x-file-name'] || 'document');
    try { incomingName = decodeURIComponent(incomingName); } catch {}
    const originalName = incomingName.replace(/[\\/\0-\x1f]/g, '_').slice(0, 180);
    if (!allowedTypes.has(mimeType) || !categories.has(category) || !Buffer.isBuffer(req.body) || !req.body.length || req.body.length > 10 * 1024 * 1024) {
      return res.status(400).json({ success: false, code: 'INVALID_DOCUMENT', message: 'Upload a PDF, JPG or PNG file up to 10 MB and choose a valid document type.' });
    }
    const signatureOk = mimeType === 'application/pdf' ? req.body.subarray(0, 5).toString() === '%PDF-' : mimeType === 'image/png' ? req.body.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])) : req.body[0] === 0xff && req.body[1] === 0xd8 && req.body[2] === 0xff;
    if (!signatureOk) return res.status(400).json({ success: false, code: 'INVALID_FILE_CONTENT', message: 'The file content does not match its declared type.' });
    await fs.mkdir(uploadRoot, { recursive: true });
    const storedName = `${crypto.randomUUID()}.bin`;
    await fs.writeFile(path.join(uploadRoot, storedName), req.body, { flag: 'wx', mode: 0o600 });
    try {
      const doc = await CandidateDocument.create({ candidate: req.authUser._id, originalName, storedName, mimeType, size: req.body.length, category });
      const safe = doc.toObject(); delete safe.storedName;
      return res.status(201).json({ success: true, data: { ...safe, downloadUrl: `/api/candidate/documents/${doc._id}/file` } });
    } catch (error) { await fs.unlink(path.join(uploadRoot, storedName)).catch(() => {}); throw error; }
  }));

  router.get('/candidate/documents/:documentId/file', requireDb(monitor), authenticate, requireRole('candidate'), asyncHandler(async (req, res) => {
    const { CandidateDocument } = await getModels();
    if (!/^[a-f0-9]{24}$/i.test(req.params.documentId)) return res.status(404).end();
    const doc = await CandidateDocument.findOne({ _id: req.params.documentId, candidate: req.authUser._id }).select('+storedName').lean();
    if (!doc) return res.status(404).json({ success: false, message: 'Document not found.' });
    const filePath = path.join(uploadRoot, doc.storedName);
    res.set({ 'Content-Type': doc.mimeType, 'Content-Disposition': `inline; filename="${doc.originalName.replace(/["\r\n]/g, '_')}"`, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, no-store' });
    return res.sendFile(filePath);
  }));

  // Recruiter document audit is scoped to applications for jobs owned by the signed-in recruiter.
  router.get('/recruiter/applications/:applicationId/documents', requireDb(monitor), authenticate, requireRole('recruiter', 'admin'), asyncHandler(async (req, res) => {
    const { Application, Job, CandidateDocument } = await getModels();
    if (!/^[a-f0-9]{24}$/i.test(req.params.applicationId)) return res.status(404).json({ success: false, message: 'Application not found.' });
    const application = await Application.findById(req.params.applicationId).lean();
    if (!application || !await Job.exists({ _id: application.job, createdBy: req.authUser._id })) return res.status(404).json({ success: false, message: 'Application not found.' });
    const documents = await CandidateDocument.find({ candidate: application.candidate }).select('-storedName').sort({ createdAt: -1 }).lean();
    return res.json({ success: true, data: documents.map(doc => ({ ...doc, downloadUrl: `/api/recruiter/applications/${application._id}/documents/${doc._id}/file` })) });
  }));

  router.get('/recruiter/applications/:applicationId/documents/:documentId/file', requireDb(monitor), authenticate, requireRole('recruiter', 'admin'), asyncHandler(async (req, res) => {
    const { Application, Job, CandidateDocument } = await getModels();
    if (!/^[a-f0-9]{24}$/i.test(req.params.applicationId) || !/^[a-f0-9]{24}$/i.test(req.params.documentId)) return res.status(404).end();
    const application = await Application.findById(req.params.applicationId).lean();
    if (!application || !await Job.exists({ _id: application.job, createdBy: req.authUser._id })) return res.status(404).end();
    const doc = await CandidateDocument.findOne({ _id: req.params.documentId, candidate: application.candidate }).select('+storedName').lean();
    if (!doc) return res.status(404).end();
    res.set({ 'Content-Type': doc.mimeType, 'Content-Disposition': `inline; filename="${doc.originalName.replace(/["\r\n]/g, '_')}"`, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, no-store' });
    return res.sendFile(path.join(uploadRoot, doc.storedName));
  }));

  router.patch('/recruiter/applications/:applicationId/documents/:documentId/review', requireDb(monitor), authenticate, requireRole('recruiter', 'admin'), asyncHandler(async (req, res) => {
    const { Application, Job, CandidateDocument, AuditEvent, Notification } = await getModels();
    if (!/^[a-f0-9]{24}$/i.test(req.params.applicationId) || !/^[a-f0-9]{24}$/i.test(req.params.documentId)) return res.status(404).json({ success: false, message: 'Document not found.' });
    const application = await Application.findById(req.params.applicationId).lean();
    if (!application || !await Job.exists({ _id: application.job, createdBy: req.authUser._id })) return res.status(404).json({ success: false, message: 'Application not found.' });
    const status = req.body?.status;
    const remarks = typeof req.body?.remarks === 'string' ? req.body.remarks.trim().slice(0, 1000) : '';
    if (!['verified', 'needs_revision', 'rejected'].includes(status)) return res.status(400).json({ success: false, message: 'Choose a valid review decision.' });
    if (status !== 'verified' && !remarks) return res.status(400).json({ success: false, message: 'Remarks are required for revision or rejection.' });
    const doc = await CandidateDocument.findOne({ _id: req.params.documentId, candidate: application.candidate });
    if (!doc) return res.status(404).json({ success: false, message: 'Document not found.' });
    doc.verificationStatus = status;
    doc.reviewerNote = remarks;
    doc.reviewedBy = req.authUser._id;
    doc.reviewedAt = new Date();
    await doc.save();
    await AuditEvent.create({ actor: req.authUser._id, candidate: application.candidate, application: application._id, document: doc._id, action: status, remarks });
    await Notification.create({ recipient: application.candidate, type: 'document_reviewed', title: 'Document review updated', message: status === 'verified' ? `${doc.originalName} has been verified.` : `${doc.originalName} requires your attention: ${remarks}`, relatedId: doc._id });
    const safe = doc.toObject(); delete safe.storedName;
    return res.json({ success: true, data: safe });
  }));

  router.get('/recruiter/applications/:applicationId/audit', requireDb(monitor), authenticate, requireRole('recruiter', 'admin'), asyncHandler(async (req, res) => {
    const { Application, Job, AuditEvent } = await getModels();
    if (!/^[a-f0-9]{24}$/i.test(req.params.applicationId)) return res.status(404).json({ success: false, message: 'Application not found.' });
    const application = await Application.findById(req.params.applicationId).lean();
    if (!application || !await Job.exists({ _id: application.job, createdBy: req.authUser._id })) return res.status(404).json({ success: false, message: 'Application not found.' });
    const events = await AuditEvent.find({ application: application._id }).populate('actor', 'name email').sort({ createdAt: -1 }).limit(100).lean();
    return res.json({ success: true, data: events });
  }));

  router.delete('/candidate/documents/:documentId', requireDb(monitor), authenticate, requireRole('candidate'), asyncHandler(async (req, res) => {
    const { CandidateDocument } = await getModels();
    const doc = await CandidateDocument.findOneAndDelete({ _id: req.params.documentId, candidate: req.authUser._id }).select('+storedName').lean();
    if (!doc) return res.status(404).json({ success: false, message: 'Document not found.' });
    await fs.unlink(path.join(uploadRoot, doc.storedName)).catch(() => {});
    return res.json({ success: true, data: { id: doc._id } });
  }));

  return router;
}

module.exports = { createCandidateRouter, PROFILE_FIELDS };
