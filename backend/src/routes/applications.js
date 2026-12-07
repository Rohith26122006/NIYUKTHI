'use strict';

const express = require('express');
const mongoose = require('mongoose');
const { asyncHandler } = require('../utils/asyncHandler');
const { requireDb } = require('../middlewares/requireDb');
const { createAuthentication } = require('../middlewares/authentication');
const { validObjectId } = require('./jobs');
const { calculateProfileCompletion } = require('../utils/profileCompletion');

const APPLICATION_STATUSES = ['submitted', 'under_review', 'shortlisted', 'rejected', 'accepted'];

function isApplicationDeadlinePassed(deadline, now = Date.now()) {
  if (!deadline) return false;
  const date = new Date(deadline);
  if (Number.isNaN(date.getTime())) return false;

  let expiresAt = date.getTime();
  if (
    date.getUTCHours() === 0 &&
    date.getUTCMinutes() === 0 &&
    date.getUTCSeconds() === 0 &&
    date.getUTCMilliseconds() === 0
  ) {
    expiresAt += 24 * 60 * 60 * 1000;
  }
  return expiresAt <= now;
}

function createApplicationsRouter({ monitor, getModels }) {
  const router = express.Router();
  const { authenticate, requireRole } = createAuthentication({ getModels });

  router.post(
    '/jobs/:jobId/applications',
    requireDb(monitor),
    authenticate,
    requireRole('candidate'),
    asyncHandler(async (req, res) => {
      const { Application, Job, CandidateProfile, CandidateDocument } = await getModels();
      if (!validObjectId(req.params.jobId)) {
        return res.status(404).json({ success: false, code: 'JOB_NOT_FOUND', message: 'Job not found.' });
      }
      const job = await Job.findOne({ _id: req.params.jobId, status: 'open' });
      if (!job) {
        return res.status(404).json({ success: false, code: 'JOB_NOT_FOUND', message: 'Job not found.' });
      }
      if (isApplicationDeadlinePassed(job.applicationDeadline)) {
        return res.status(410).json({
          success: false,
          code: 'JOB_EXPIRED',
          message: 'The application deadline for this job has passed.',
        });
      }

      const [profile, documents] = await Promise.all([
        CandidateProfile.findOne({ user: req.authUser._id }).lean(),
        CandidateDocument.find({ candidate: req.authUser._id }).select('category').lean(),
      ]);
      const completion = calculateProfileCompletion(profile || {}, documents);
      if (!completion.eligible) {
        return res.status(403).json({
          success: false,
          code: 'PROFILE_COMPLETION_REQUIRED',
          message: `Your profile is ${completion.total}% complete. Reach 80% before applying.`,
          data: completion,
        });
      }

      const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
      const coverLetter = typeof body.coverLetter === 'string' ? body.coverLetter.trim() : '';
      if (coverLetter.length > 3000) {
        return res.status(400).json({ success: false, code: 'VALIDATION_ERROR', message: 'Cover letter must be 3000 characters or fewer.' });
      }

      try {
        const application = await Application.create({
          candidate: req.authUser._id,
          job: job._id,
          coverLetter,
        });
        return res.status(201).json({ success: true, data: application });
      } catch (error) {
        if (error && error.code === 11000) {
          return res.status(409).json({
            success: false,
            code: 'DUPLICATE_APPLICATION',
            message: 'You have already applied for this job.',
          });
        }
        throw error;
      }
    })
  );

  router.get(
    '/candidate/applications',
    requireDb(monitor),
    authenticate,
    requireRole('candidate'),
    asyncHandler(async (req, res) => {
      const { Application } = await getModels();
      const applications = await Application.find({ candidate: req.authUser._id })
        .populate('job', 'title organization location employmentType status')
        .sort({ createdAt: -1 })
        .lean();
      return res.status(200).json({ success: true, data: applications });
    })
  );

  router.get(
    '/recruiter/applications',
    requireDb(monitor),
    authenticate,
    requireRole('recruiter', 'admin'),
    asyncHandler(async (req, res) => {
      const { Application, Job } = await getModels();
      const jobs = await Job.find({ createdBy: req.authUser._id }).select('_id').lean();
      const jobIds = jobs.map((job) => job._id);
      const applications = await Application.find({ job: mongoose.trusted({ $in: jobIds }) })
        .populate('candidate', 'name email')
        .populate('job', 'title organization location')
        .sort({ createdAt: -1 })
        .lean();
      return res.status(200).json({ success: true, data: applications });
    })
  );

  router.get(
    '/recruiter/jobs/:jobId/applications',
    requireDb(monitor),
    authenticate,
    requireRole('recruiter', 'admin'),
    asyncHandler(async (req, res) => {
      const { Application, Job, CandidateProfile } = await getModels();
      if (!validObjectId(req.params.jobId)) {
        return res.status(404).json({ success: false, code: 'JOB_NOT_FOUND', message: 'Job not found.' });
      }

      const job = await Job.findOne({ _id: req.params.jobId, createdBy: req.authUser._id })
        .select('-createdBy')
        .lean();
      if (!job) {
        return res.status(404).json({ success: false, code: 'JOB_NOT_FOUND', message: 'Job not found.' });
      }

      const applications = await Application.find({ job: job._id })
        .populate('candidate', 'name email')
        .sort({ createdAt: -1 })
        .lean();
      const candidateIds = applications.map(item => item.candidate?._id).filter(Boolean);
      const profiles = await CandidateProfile.find({ user: mongoose.trusted({ $in: candidateIds }) }).lean();
      const profileByUser = new Map(profiles.map(profile => [String(profile.user), profile]));
      const requiredSkills = (job.skills || []).map(value => String(value).trim().toLowerCase()).filter(Boolean);
      const rankedApplications = applications.map(application => {
        const profile = profileByUser.get(String(application.candidate?._id)) || {};
        const candidateSkills = new Set((profile.skills || []).map(value => String(value).trim().toLowerCase()));
        const skills = requiredSkills.length ? Math.round(requiredSkills.filter(skill => candidateSkills.has(skill)).length / requiredSkills.length * 100) : 0;
        const experience = Array.isArray(profile.experience) && profile.experience.some(item => item.title && item.organization) ? 100 : 0;
        const education = Array.isArray(profile.education) && profile.education.some(item => item.qualification && item.institution) ? 100 : 0;
        const score = Math.round(skills * 0.5 + experience * 0.3 + education * 0.2);
        return { ...application, matchScore: score, matchBreakdown: { skills, experience, education, weights: { skills: 50, experience: 30, education: 20 } } };
      }).sort((a, b) => b.matchScore - a.matchScore || Date.parse(b.createdAt) - Date.parse(a.createdAt));
      return res.status(200).json({ success: true, data: { job, applications: rankedApplications } });
    })
  );

  router.patch(
    '/recruiter/applications/:applicationId/status',
    requireDb(monitor),
    authenticate,
    requireRole('recruiter', 'admin'),
    asyncHandler(async (req, res) => {
      const { Application, Job, Notification } = await getModels();
      if (!validObjectId(req.params.applicationId)) {
        return res.status(404).json({ success: false, code: 'APPLICATION_NOT_FOUND', message: 'Application not found.' });
      }
      const status = req.body && req.body.status;
      if (!APPLICATION_STATUSES.includes(status)) {
        return res.status(400).json({ success: false, code: 'VALIDATION_ERROR', message: 'Choose a valid application status.' });
      }

      const application = await Application.findById(req.params.applicationId);
      if (!application) {
        return res.status(404).json({ success: false, code: 'APPLICATION_NOT_FOUND', message: 'Application not found.' });
      }
      const job = await Job.findOne({ _id: application.job, createdBy: req.authUser._id }).select('_id');
      if (!job) {
        return res.status(404).json({ success: false, code: 'APPLICATION_NOT_FOUND', message: 'Application not found.' });
      }

      application.status = status;
      application.updatedAt = new Date();
      await application.save();
      await Notification.create({ recipient: application.candidate, type: 'application_status', title: 'Application status updated', message: `Your application status is now ${status.replaceAll('_', ' ')}.`, relatedId: application._id });
      return res.status(200).json({ success: true, data: application });
    })
  );

  return router;
}

module.exports = { createApplicationsRouter, APPLICATION_STATUSES, isApplicationDeadlinePassed };
