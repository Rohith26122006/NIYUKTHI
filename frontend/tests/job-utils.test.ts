import assert from 'node:assert/strict';
import test from 'node:test';
import { formatSalaryRange, isJobExpired } from '../src/app/core/job-utils';

test('date-only application deadlines remain valid through their UTC calendar day', () => {
  const deadline = '2026-12-06T00:00:00.000Z';
  assert.equal(isJobExpired({ applicationDeadline: deadline }, Date.UTC(2026, 11, 6, 23, 59)), false);
  assert.equal(isJobExpired({ applicationDeadline: deadline }, Date.UTC(2026, 11, 7)), true);
});

test('timestamp application deadlines expire at their exact instant', () => {
  const deadline = '2026-12-06T12:00:00.000Z';
  assert.equal(isJobExpired({ applicationDeadline: deadline }, Date.UTC(2026, 11, 6, 11, 59)), false);
  assert.equal(isJobExpired({ applicationDeadline: deadline }, Date.UTC(2026, 11, 6, 12)), true);
});

test('salary formatting never invents a currency for unqualified numeric values', () => {
  const formatted = formatSalaryRange({ salaryMin: 12000, salaryMax: 18000 });
  assert.ok(formatted);
  assert.equal(formatted.replace(/\D/g, ''), '1200018000');
  assert.equal(formatSalaryRange({}), null);
});
