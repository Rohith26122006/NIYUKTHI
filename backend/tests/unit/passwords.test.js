'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { hashPassword, verifyPassword } = require('../../src/security/passwords');

test('password hashes are salted, one-way encodings and verify only the matching password', async () => {
  const firstHash = await hashPassword('correct-horse-battery-42');
  const secondHash = await hashPassword('correct-horse-battery-42');

  assert.match(firstHash, /^scrypt\$/);
  assert.notEqual(firstHash, secondHash);
  assert.equal(await verifyPassword('correct-horse-battery-42', firstHash), true);
  assert.equal(await verifyPassword('incorrect-password', firstHash), false);
  assert.equal(await verifyPassword('correct-horse-battery-42', 'invalid'), false);
});
