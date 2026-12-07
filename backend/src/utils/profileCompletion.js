'use strict';

const clean = (value) => typeof value === 'string' && value.trim().length > 0;
const hasEducation = (profile) => Array.isArray(profile?.education) && profile.education.some((item) => clean(item.qualification) && clean(item.institution) && clean(item.year));
const hasExperience = (profile) => Array.isArray(profile?.experience) && profile.experience.some((item) => clean(item.title) && clean(item.organization) && clean(item.description));

function calculateProfileCompletion(profile = {}, documents = []) {
  const personalFields = ['phone', 'location', 'headline', 'summary'];
  const personal = Math.round(personalFields.filter((field) => clean(profile[field])).length / personalFields.length * 20);
  const education = hasEducation(profile) ? 30 : 0;
  // Candidates without employment history can satisfy this category with a complete education record.
  const experience = hasExperience(profile) || hasEducation(profile) ? 20 : 0;
  const skills = Array.isArray(profile.skills) && profile.skills.filter(clean).length >= 3 ? 15 : 0;
  const categories = new Set((documents || []).map((doc) => doc.category));
  const documentScore = categories.has('resume') && (categories.has('marksheet') || categories.has('certificate')) ? 15 : 0;
  const total = personal + education + experience + skills + documentScore;
  const missing = [];
  if (personal < 20) missing.push('Complete your personal information');
  if (!education) missing.push('Add a complete education record');
  if (!experience) missing.push('Add experience or a complete education record');
  if (!skills) missing.push('Add at least three skills');
  if (!documentScore) missing.push('Upload a resume and an academic marksheet or certificate');
  return { total, threshold: 80, eligible: total >= 80, breakdown: { personal, education, experience, skills, documents: documentScore }, missing };
}

module.exports = { calculateProfileCompletion };
