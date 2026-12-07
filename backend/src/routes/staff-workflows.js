'use strict';

const express = require('express');
const mongoose = require('mongoose');
const { asyncHandler } = require('../utils/asyncHandler');
const { requireDb } = require('../middlewares/requireDb');
const { createAuthentication } = require('../middlewares/authentication');
const { validObjectId } = require('./jobs');

const DEFAULT_RUBRIC = ['Role knowledge', 'Problem solving', 'Communication', 'Practical skills', 'Collaboration'];

function createStaffWorkflowRouter({ monitor, getModels }) {
  const router = express.Router();
  const { authenticate, requireRole } = createAuthentication({ getModels });

  router.get('/recruiter/interviewers', requireDb(monitor), authenticate, requireRole('recruiter', 'admin'), asyncHandler(async (req, res) => {
    const { User } = await getModels();
    const rows = await User.find({ role: 'interviewer' }).select('name email').sort({ name: 1 }).limit(200).lean();
    return res.json({ success: true, data: rows.map(row => ({ id: String(row._id), name: row.name, email: row.email })) });
  }));

  router.post('/recruiter/applications/:applicationId/interviews', requireDb(monitor), authenticate, requireRole('recruiter', 'admin'), asyncHandler(async (req, res) => {
    const { Application, Job, User, Interview, Notification } = await getModels();
    const { applicationId } = req.params;
    if (!validObjectId(applicationId)) return res.status(404).json({ success: false, message: 'Application not found.' });
    const application = await Application.findById(applicationId).lean();
    if (!application || !await Job.exists({ _id: application.job, createdBy: req.authUser._id })) return res.status(404).json({ success: false, message: 'Application not found.' });
    const body = req.body || {};
    if (!validObjectId(body.interviewerId)) return res.status(400).json({ success: false, message: 'Choose a valid interviewer.' });
    const interviewer = await User.findOne({ _id: body.interviewerId, role: 'interviewer' }).select('_id name');
    if (!interviewer) return res.status(400).json({ success: false, message: 'The selected account is not an interviewer.' });
    const scheduledAt = new Date(body.scheduledAt);
    if (!body.scheduledAt || Number.isNaN(scheduledAt.getTime()) || scheduledAt.getTime() < Date.now() - 60000) return res.status(400).json({ success: false, message: 'Choose a valid future interview date.' });
    const mode = ['online', 'onsite', 'phone'].includes(body.mode) ? body.mode : null;
    if (!mode) return res.status(400).json({ success: false, message: 'Choose online, onsite or phone interview mode.' });
    const interview = await Interview.create({ application: application._id, job: application.job, candidate: application.candidate, recruiter: req.authUser._id, interviewer: interviewer._id, scheduledAt, mode, location: String(body.location || '').slice(0, 300), notes: String(body.notes || '').slice(0, 2000) });
    await Notification.create({ recipient: interviewer._id, type: 'interview_scheduled', title: 'Interview assigned', message: `A candidate interview has been assigned for ${scheduledAt.toLocaleString('en-IN')}.`, relatedId: interview._id });
    await Notification.create({ recipient: application.candidate, type: 'interview_scheduled', title: 'Interview scheduled', message: `Your interview is scheduled for ${scheduledAt.toLocaleString('en-IN')}.`, relatedId: interview._id });
    return res.status(201).json({ success: true, data: interview });
  }));

  router.get('/interviewer/interviews', requireDb(monitor), authenticate, requireRole('interviewer'), asyncHandler(async (req, res) => {
    const { Interview } = await getModels();
    const rows = await Interview.find({ interviewer: req.authUser._id }).populate('candidate', 'name email').populate('job', 'title organization').sort({ scheduledAt: 1 }).lean();
    return res.json({ success: true, data: rows });
  }));

  router.patch('/interviewer/interviews/:interviewId/evaluation', requireDb(monitor), authenticate, requireRole('interviewer'), asyncHandler(async (req, res) => {
    const { Interview, Notification } = await getModels();
    if (!validObjectId(req.params.interviewId)) return res.status(404).json({ success: false, message: 'Interview not found.' });
    const interview = await Interview.findOne({ _id: req.params.interviewId, interviewer: req.authUser._id });
    if (!interview) return res.status(404).json({ success: false, message: 'Interview not found.' });
    const body = req.body || {};
    if (!Array.isArray(body.evaluation) || body.evaluation.length !== DEFAULT_RUBRIC.length) return res.status(400).json({ success: false, message: 'Complete all five evaluation criteria.' });
    const evaluation = [];
    for (const criterion of DEFAULT_RUBRIC) {
      const item = body.evaluation.find(value => value && value.criterion === criterion);
      if (!item || !Number.isInteger(item.score) || item.score < 1 || item.score > 5) return res.status(400).json({ success: false, message: `Provide a score from 1 to 5 for ${criterion}.` });
      evaluation.push({ criterion, score: item.score, comments: typeof item.comments === 'string' ? item.comments.trim().slice(0, 1000) : '' });
    }
    const recommendation = ['strong_yes', 'yes', 'hold', 'no'].includes(body.recommendation) ? body.recommendation : null;
    const overallFeedback = typeof body.overallFeedback === 'string' ? body.overallFeedback.trim().slice(0, 3000) : '';
    if (!recommendation || !overallFeedback) return res.status(400).json({ success: false, message: 'Recommendation and overall feedback are required.' });
    interview.evaluation = evaluation;
    interview.recommendation = recommendation;
    interview.overallFeedback = overallFeedback;
    interview.status = 'completed';
    interview.evaluatedAt = new Date();
    interview.updatedAt = new Date();
    await interview.save();
    await Notification.create({ recipient: interview.recruiter, type: 'interview_updated', title: 'Interview feedback submitted', message: `Interview evaluation is ready for recruiter review.`, relatedId: interview._id });
    return res.json({ success: true, data: interview });
  }));

  router.get('/recruiter/applications/:applicationId/interviews', requireDb(monitor), authenticate, requireRole('recruiter', 'admin'), asyncHandler(async (req, res) => {
    const { Application, Job, Interview } = await getModels();
    if (!validObjectId(req.params.applicationId)) return res.status(404).json({ success: false, message: 'Application not found.' });
    const application = await Application.findById(req.params.applicationId).lean();
    if (!application || !await Job.exists({ _id: application.job, createdBy: req.authUser._id })) return res.status(404).json({ success: false, message: 'Application not found.' });
    const rows = await Interview.find({ application: application._id }).populate('interviewer', 'name email').sort({ scheduledAt: -1 }).lean();
    return res.json({ success: true, data: rows });
  }));

  router.post('/recruiter/applications/:applicationId/offers', requireDb(monitor), authenticate, requireRole('recruiter', 'admin'), asyncHandler(async (req, res) => {
    const { Application, Job, Offer, Notification } = await getModels();
    if (!validObjectId(req.params.applicationId)) return res.status(404).json({ success: false, message: 'Application not found.' });
    const application = await Application.findById(req.params.applicationId).lean();
    if (!application || !await Job.exists({ _id: application.job, createdBy: req.authUser._id })) return res.status(404).json({ success: false, message: 'Application not found.' });
    if (!['shortlisted', 'accepted'].includes(application.status)) return res.status(409).json({ success: false, message: 'Only shortlisted or selected candidates can receive an offer.' });
    if (await Offer.exists({ application: application._id })) return res.status(409).json({ success: false, message: 'An offer already exists for this application.' });
    const salary = Number(req.body?.salary);
    const joiningDate = new Date(req.body?.joiningDate);
    const currency = ['INR', 'USD', 'EUR'].includes(req.body?.currency) ? req.body.currency : 'INR';
    if (!Number.isFinite(salary) || salary < 0 || salary > 1000000000 || Number.isNaN(joiningDate.getTime()) || joiningDate.getTime() < Date.now()) return res.status(400).json({ success: false, message: 'Provide a valid salary and future joining date.' });
    const offer = await Offer.create({ application: application._id, job: application.job, candidate: application.candidate, recruiter: req.authUser._id, salary, currency, joiningDate, notes: String(req.body?.notes || '').slice(0, 2000) });
    await Notification.create({ recipient: application.candidate, type: 'offer_created', title: 'Offer submitted for approval', message: 'Your hiring team has prepared an offer. You will be notified when it is approved.', relatedId: offer._id });
    return res.status(201).json({ success: true, data: offer });
  }));

  router.get('/candidate/offers', requireDb(monitor), authenticate, requireRole('candidate'), asyncHandler(async (req, res) => {
    const { Offer } = await getModels();
    const rows = await Offer.find({ candidate: req.authUser._id, status: { $in: ['approved', 'sent', 'accepted', 'declined'] } }).populate('job', 'title organization').sort({ createdAt: -1 }).lean();
    return res.json({ success: true, data: rows });
  }));

  router.patch('/candidate/offers/:offerId/response', requireDb(monitor), authenticate, requireRole('candidate'), asyncHandler(async (req, res) => {
    const { Offer, Notification } = await getModels();
    if (!validObjectId(req.params.offerId)) return res.status(404).json({ success: false, message: 'Offer not found.' });
    const status = req.body?.status;
    if (!['accepted', 'declined'].includes(status)) return res.status(400).json({ success: false, message: 'Choose accept or decline.' });
    const offer = await Offer.findOne({ _id: req.params.offerId, candidate: req.authUser._id, status: { $in: ['approved', 'sent'] } });
    if (!offer) return res.status(404).json({ success: false, message: 'Approved offer not found.' });
    offer.status = status;
    offer.updatedAt = new Date();
    await offer.save();
    await Notification.create({ recipient: offer.recruiter, type: 'offer_decision', title: `Candidate ${status} offer`, message: `The candidate has ${status} the offer.`, relatedId: offer._id });
    return res.json({ success: true, data: offer });
  }));

  router.get('/admin/offers/pending', requireDb(monitor), authenticate, requireRole('admin'), asyncHandler(async (req, res) => {
    const { Offer } = await getModels();
    const rows = await Offer.find({ status: 'pending_approval' }).populate('candidate', 'name email').populate('job', 'title organization').populate('recruiter', 'name email').sort({ createdAt: 1 }).lean();
    return res.json({ success: true, data: rows });
  }));

  router.patch('/admin/offers/:offerId/decision', requireDb(monitor), authenticate, requireRole('admin'), asyncHandler(async (req, res) => {
    const { Offer, Notification } = await getModels();
    if (!validObjectId(req.params.offerId)) return res.status(404).json({ success: false, message: 'Offer not found.' });
    const status = req.body?.status;
    const decisionNote = typeof req.body?.decisionNote === 'string' ? req.body.decisionNote.trim().slice(0, 1000) : '';
    if (!['approved', 'rejected'].includes(status) || (status === 'rejected' && !decisionNote)) return res.status(400).json({ success: false, message: 'Choose approve or reject; rejection requires a reason.' });
    const offer = await Offer.findOne({ _id: req.params.offerId, status: 'pending_approval' });
    if (!offer) return res.status(404).json({ success: false, message: 'Pending offer not found.' });
    offer.status = status;
    offer.decidedBy = req.authUser._id;
    offer.decidedAt = new Date();
    offer.decisionNote = decisionNote;
    offer.updatedAt = new Date();
    await offer.save();
    await Notification.create({ recipient: offer.candidate, type: 'offer_decision', title: status === 'approved' ? 'Offer approved' : 'Offer not approved', message: status === 'approved' ? 'Your offer has been approved by the hiring administrator.' : `Your offer was not approved: ${decisionNote}`, relatedId: offer._id });
    return res.json({ success: true, data: offer });
  }));

  router.get('/notifications', requireDb(monitor), authenticate, asyncHandler(async (req, res) => {
    const { Notification } = await getModels();
    const rows = await Notification.find({ recipient: req.authUser._id }).sort({ createdAt: -1 }).limit(50).lean();
    return res.json({ success: true, data: rows });
  }));

  router.patch('/notifications/:notificationId/read', requireDb(monitor), authenticate, asyncHandler(async (req, res) => {
    const { Notification } = await getModels();
    if (!validObjectId(req.params.notificationId)) return res.status(404).json({ success: false, message: 'Notification not found.' });
    const row = await Notification.findOneAndUpdate({ _id: req.params.notificationId, recipient: req.authUser._id }, { $set: { readAt: new Date() } }, { new: true }).lean();
    if (!row) return res.status(404).json({ success: false, message: 'Notification not found.' });
    return res.json({ success: true, data: row });
  }));

  return router;
}

module.exports = { createStaffWorkflowRouter, DEFAULT_RUBRIC };
