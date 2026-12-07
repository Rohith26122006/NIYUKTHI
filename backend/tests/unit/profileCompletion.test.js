'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { calculateProfileCompletion } = require('../../src/utils/profileCompletion');

test('profile completion applies the weighted categories and document requirements', () => {
  const profile = { phone: '123', location: 'City', headline: 'Engineer', summary: 'Summary', education: [{ qualification: 'BTech', institution: 'University', year: '2028' }], skills: ['JS', 'Angular', 'Node'], experience: [] };
  const docs = [{ category: 'resume' }, { category: 'marksheet' }];
  const result = calculateProfileCompletion(profile, docs);
  assert.equal(result.total, 100);
  assert.equal(result.eligible, true);
});

test('profile completion blocks incomplete profiles and reports missing items', () => {
  const result = calculateProfileCompletion({}, []);
  assert.equal(result.total, 0);
  assert.equal(result.eligible, false);
  assert.ok(result.missing.length >= 4);
});

test('fresh graduates can satisfy the experience category with complete education', () => {
  const result = calculateProfileCompletion({ phone: '1', location: 'x', headline: 'x', summary: 'x', education: [{ qualification: 'BTech', institution: 'LPU', year: '2028' }], skills: ['a', 'b', 'c'] }, [{ category: 'resume' }, { category: 'certificate' }]);
  assert.equal(result.total, 100);
});
