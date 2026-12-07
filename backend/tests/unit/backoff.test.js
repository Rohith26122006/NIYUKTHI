'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { computeDelay } = require('../../src/db/backoff');

test('delay stays within [ceiling/2, ceiling] for every random value', () => {
  for (const r of [0, 0.25, 0.5, 0.999999]) {
    const d = computeDelay({ attempt: 0, minMs: 1000, maxMs: 30000, random: () => r });
    assert.ok(d >= 500 && d <= 1000, `attempt 0 delay ${d}`);
  }
});

test('ceiling doubles per attempt (random fixed at 0.5 -> 75% of ceiling)', () => {
  const at = (attempt) => computeDelay({ attempt, minMs: 1000, maxMs: 30000, random: () => 0.5 });
  assert.equal(at(0), 750);
  assert.equal(at(1), 1500);
  assert.equal(at(2), 3000);
  assert.equal(at(3), 6000);
});

test('delay never exceeds the configured maximum, even for huge attempt numbers', () => {
  for (const attempt of [10, 50, 1000, 1e9]) {
    const d = computeDelay({ attempt, minMs: 1000, maxMs: 30000, random: () => 0.999999 });
    assert.ok(d <= 30000, `attempt ${attempt} gave ${d}`);
    assert.ok(d >= 15000);
  }
});

test('jitter actually varies the delay', () => {
  const values = new Set();
  for (let i = 0; i < 50; i++) values.add(computeDelay({ attempt: 4, minMs: 1000, maxMs: 30000 }));
  assert.ok(values.size > 10, 'expected varied delays');
});

test('negative or fractional attempts are handled', () => {
  assert.equal(computeDelay({ attempt: -5, minMs: 1000, maxMs: 30000, random: () => 0 }), 500);
  assert.equal(computeDelay({ attempt: 1.9, minMs: 1000, maxMs: 30000, random: () => 0 }), 1000);
});
