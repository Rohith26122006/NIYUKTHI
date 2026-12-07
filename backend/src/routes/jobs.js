'use strict';

const express = require('express');
const { asyncHandler } = require('../utils/asyncHandler');
const { requireDb } = require('../middlewares/requireDb');
const { createAuthentication } = require('../middlewares/authentication');

const EMPLOYMENT_TYPES = ['full-time', 'part-time', 'contract', 'internship'];
const WORKPLACE_TYPES = ['onsite', 'remote', 'hybrid'];
const JOB_STATUSES = ['open', 'closed'];
const OBJECT_ID_PATTERN = /^[a-f\d]{24}$/i;

function validObjectId(value) {
  return typeof value === 'string' && OBJECT_ID_PATTERN.test(value);
}

function cleanTextArray(value, maxItems = 30, maxLength = 500) {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) return null;
  const items = value
    .filter((item) => typeof item === 'string')
    .map((item) => item.trim())
    .filter((item) => item.length > 0)
    .slice(0, maxItems);
  if (items.some((item) => item.length > maxLength)) return null;
  return items;
}

function cleanOptionalNumber(value) {
  if (value === '' || value === null || value === undefined) return undefined;
  const number = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
}

function createJobsRouter({ monitor, getModels }) {
  const router = express.Router();
  const { authenticate, requireRole } = createAuthentication({ getModels });

  router.get(
    '/jobs',
    requireDb(monitor),
    asyncHandler(async (_req, res) => {
      const { Job } = await getModels();
      const jobs = await Job.find({ status: 'open' }).select('-createdBy').sort({ createdAt: -1 }).lean();
      return res.status(200).json({ success: true, data: jobs });
    })
  );

  router.get(
    '/jobs/:jobId',
    requireDb(monitor),
    asyncHandler(async (req, res) => {
      const { Job } = await getModels();
      if (!validObjectId(req.params.jobId)) {
        return res.status(404).json({ success: false, code: 'JOB_NOT_FOUND', message: 'Job not found.' });
      }
      const job = await Job.findOne({ _id: req.params.jobId, status: 'open' }).select('-createdBy').lean();
      if (!job) {
        return res.status(404).json({ success: false, code: 'JOB_NOT_FOUND', message: 'Job not found.' });
      }
      return res.status(200).json({ success: true, data: job });
    })
  );

  router.get(
    '/recruiter/jobs',
    requireDb(monitor),
    authenticate,
    requireRole('recruiter', 'admin'),
    asyncHandler(async (req, res) => {
      const { Job } = await getModels();
      const jobs = await Job.find({ createdBy: req.authUser._id }).sort({ createdAt: -1 }).lean();
      return res.status(200).json({ success: true, data: jobs });
    })
  );

  router.patch(
    '/recruiter/jobs/:jobId',
    requireDb(monitor),
    authenticate,
    requireRole('recruiter', 'admin'),
    asyncHandler(async (req, res) => {
      const { Job } = await getModels();
      if (!validObjectId(req.params.jobId)) {
        return res.status(404).json({ success: false, code: 'JOB_NOT_FOUND', message: 'Job not found.' });
      }

      const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
      const allowedFields = new Set([
        'title', 'organization', 'location', 'employmentType', 'workplaceType', 'description',
        'responsibilities', 'requirements', 'skills', 'salaryMin', 'salaryMax',
        'applicationDeadline', 'status',
      ]);
      const fields = Object.keys(body);
      if (fields.length === 0 || fields.some((field) => !allowedFields.has(field))) {
        return res.status(400).json({
          success: false,
          code: 'VALIDATION_ERROR',
          message: 'Provide one or more supported job fields to update.',
        });
      }

      const updates = {};
      const textFields = {
        title: { min: 3, max: 120, label: 'Job title' },
        organization: { min: 2, max: 120, label: 'Organization' },
        location: { min: 2, max: 120, label: 'Location' },
        description: { min: 20, max: 5000, label: 'Description' },
      };
      for (const [field, rule] of Object.entries(textFields)) {
        if (!Object.prototype.hasOwnProperty.call(body, field)) continue;
        const value = typeof body[field] === 'string' ? body[field].trim() : '';
        if (value.length < rule.min || value.length > rule.max) {
          return res.status(400).json({
            success: false,
            code: 'VALIDATION_ERROR',
            message: `${rule.label} must be between ${rule.min} and ${rule.max} characters.`,
          });
        }
        updates[field] = value;
      }

      if (Object.prototype.hasOwnProperty.call(body, 'employmentType')) {
        if (!EMPLOYMENT_TYPES.includes(body.employmentType)) {
          return res.status(400).json({
            success: false,
            code: 'VALIDATION_ERROR',
            message: 'Choose a supported employment type.',
          });
        }
        updates.employmentType = body.employmentType;
      }

      if (Object.prototype.hasOwnProperty.call(body, 'workplaceType')) {
        if (!WORKPLACE_TYPES.includes(body.workplaceType)) {
          return res.status(400).json({
            success: false,
            code: 'VALIDATION_ERROR',
            message: 'Choose a valid workplace type.',
          });
        }
        updates.workplaceType = body.workplaceType;
      }

      for (const field of ['responsibilities', 'requirements', 'skills']) {
        if (!Object.prototype.hasOwnProperty.call(body, field)) continue;
        const values = cleanTextArray(body[field]);
        if (values === null) {
          return res.status(400).json({
            success: false,
            code: 'VALIDATION_ERROR',
            message: `Provide ${field} as a list of valid text values.`,
          });
        }
        updates[field] = values || [];
      }

      for (const field of ['salaryMin', 'salaryMax']) {
        if (!Object.prototype.hasOwnProperty.call(body, field)) continue;
        const value = cleanOptionalNumber(body[field]);
        if (value === null) {
          return res.status(400).json({
            success: false,
            code: 'VALIDATION_ERROR',
            message: 'Salary values must be non-negative numbers.',
          });
        }
        if (value === undefined) updates[field] = undefined;
        else updates[field] = value;
      }

      if (
        Object.prototype.hasOwnProperty.call(updates, 'salaryMin') &&
        Object.prototype.hasOwnProperty.call(updates, 'salaryMax') &&
        updates.salaryMax < updates.salaryMin
      ) {
        return res.status(400).json({
          success: false,
          code: 'VALIDATION_ERROR',
          message: 'Maximum salary must be greater than or equal to minimum salary.',
        });
      }

      if (Object.prototype.hasOwnProperty.call(body, 'applicationDeadline')) {
        if (body.applicationDeadline === '' || body.applicationDeadline === null) {
          updates.applicationDeadline = undefined;
        } else {
          const deadline = new Date(body.applicationDeadline);
          if (Number.isNaN(deadline.getTime())) {
            return res.status(400).json({
              success: false,
              code: 'VALIDATION_ERROR',
              message: 'Provide a valid application deadline.',
            });
          }
          updates.applicationDeadline = deadline;
        }
      }

      if (Object.prototype.hasOwnProperty.call(body, 'status')) {
        if (!JOB_STATUSES.includes(body.status)) {
          return res.status(400).json({
            success: false,
            code: 'VALIDATION_ERROR',
            message: 'Choose a valid job status.',
          });
        }
        updates.status = body.status;
      }

      const job = await Job.findOne({ _id: req.params.jobId, createdBy: req.authUser._id });
      if (!job) {
        return res.status(404).json({ success: false, code: 'JOB_NOT_FOUND', message: 'Job not found.' });
      }

      job.set(updates);
      await job.save();
      return res.status(200).json({ success: true, data: job });
    })
  );

  router.delete(
    '/recruiter/jobs/:jobId',
    requireDb(monitor),
    authenticate,
    requireRole('recruiter', 'admin'),
    asyncHandler(async (req, res) => {
      const { Job, Application } = await getModels();
      if (!validObjectId(req.params.jobId)) {
        return res.status(404).json({ success: false, code: 'JOB_NOT_FOUND', message: 'Job not found.' });
      }

      const job = await Job.findOne({ _id: req.params.jobId, createdBy: req.authUser._id }).select('_id');
      if (!job) {
        return res.status(404).json({ success: false, code: 'JOB_NOT_FOUND', message: 'Job not found.' });
      }
      if (await Application.exists({ job: job._id })) {
        return res.status(409).json({
          success: false,
          code: 'JOB_HAS_APPLICATIONS',
          message: 'This job has applications and cannot be deleted. Close it to stop new applications.',
        });
      }

      await Job.deleteOne({ _id: job._id, createdBy: req.authUser._id });
      return res.status(200).json({ success: true, data: { id: String(job._id) } });
    })
  );

  router.post(
    '/recruiter/jobs',
    requireDb(monitor),
    authenticate,
    requireRole('recruiter', 'admin'),
    asyncHandler(async (req, res) => {
      const { Job } = await getModels();
      const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
      const title = typeof body.title === 'string' ? body.title.trim() : '';
      const organization = typeof body.organization === 'string' ? body.organization.trim() : '';
      const location = typeof body.location === 'string' ? body.location.trim() : '';
      const employmentType = body.employmentType;
      const workplaceType = body.workplaceType || 'onsite';
      const description = typeof body.description === 'string' ? body.description.trim() : '';

      if (title.length < 3 || title.length > 120) {
        return res.status(400).json({ success: false, code: 'VALIDATION_ERROR', message: 'Job title must be between 3 and 120 characters.' });
      }
      if (organization.length < 2 || organization.length > 120) {
        return res.status(400).json({ success: false, code: 'VALIDATION_ERROR', message: 'Organization must be between 2 and 120 characters.' });
      }
      if (location.length < 2 || location.length > 120) {
        return res.status(400).json({ success: false, code: 'VALIDATION_ERROR', message: 'Location must be between 2 and 120 characters.' });
      }
      if (!EMPLOYMENT_TYPES.includes(employmentType)) {
        return res.status(400).json({ success: false, code: 'VALIDATION_ERROR', message: 'Choose a supported employment type.' });
      }
      if (!WORKPLACE_TYPES.includes(workplaceType)) {
        return res.status(400).json({ success: false, code: 'VALIDATION_ERROR', message: 'Choose a valid workplace type.' });
      }
      if (description.length < 20 || description.length > 5000) {
        return res.status(400).json({ success: false, code: 'VALIDATION_ERROR', message: 'Description must be between 20 and 5000 characters.' });
      }

      const responsibilities = cleanTextArray(body.responsibilities);
      const requirements = cleanTextArray(body.requirements);
      const skills = cleanTextArray(body.skills);
      if (responsibilities === null || requirements === null || skills === null) {
        return res.status(400).json({
          success: false,
          code: 'VALIDATION_ERROR',
          message: 'Responsibilities, requirements, and skills must be valid text lists.',
        });
      }

      const salaryMin = cleanOptionalNumber(body.salaryMin);
      const salaryMax = cleanOptionalNumber(body.salaryMax);
      if (salaryMin === null || salaryMax === null) {
        return res.status(400).json({
          success: false,
          code: 'VALIDATION_ERROR',
          message: 'Salary values must be non-negative numbers.',
        });
      }
      if (
        salaryMin !== undefined &&
        salaryMax !== undefined &&
        salaryMax < salaryMin
      ) {
        return res.status(400).json({
          success: false,
          code: 'VALIDATION_ERROR',
          message: 'Maximum salary must be greater than or equal to minimum salary.',
        });
      }

      let applicationDeadline;
      if (body.applicationDeadline) {
        applicationDeadline = new Date(body.applicationDeadline);
        if (Number.isNaN(applicationDeadline.getTime())) {
          return res.status(400).json({
            success: false,
            code: 'VALIDATION_ERROR',
            message: 'Provide a valid application deadline.',
          });
        }
      }

      const job = await Job.create({
        title,
        organization,
        location,
        employmentType,
        workplaceType,
        description,
        responsibilities: responsibilities || [],
        requirements: requirements || [],
        skills: skills || [],
        ...(salaryMin !== undefined ? { salaryMin } : {}),
        ...(salaryMax !== undefined ? { salaryMax } : {}),
        ...(applicationDeadline ? { applicationDeadline } : {}),
        createdBy: req.authUser._id,
      });
      return res.status(201).json({ success: true, data: job });
    })
  );

  return router;
}

module.exports = { createJobsRouter, EMPLOYMENT_TYPES, WORKPLACE_TYPES, validObjectId };
