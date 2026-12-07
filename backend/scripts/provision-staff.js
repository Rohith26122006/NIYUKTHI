'use strict';

require('dotenv').config();

const mongoose = require('mongoose');
const { hashPassword } = require('../src/security/passwords');

async function main() {
  const { BOOTSTRAP_NAME: name, BOOTSTRAP_EMAIL, BOOTSTRAP_PASSWORD: password, BOOTSTRAP_ROLE: role } = process.env;
  const email = typeof BOOTSTRAP_EMAIL === 'string' ? BOOTSTRAP_EMAIL.trim().toLowerCase() : '';
  const uri = process.env.MONGO_URI;

  if (!uri || !/^mongodb(\+srv)?:\/\/\S+$/i.test(uri)) {
    throw Object.assign(new Error('MONGO_URI is required.'), { code: 'INVALID_MONGO_URI' });
  }
  if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 80) {
    throw Object.assign(new Error('BOOTSTRAP_NAME must be between 2 and 80 characters.'), { code: 'INVALID_NAME' });
  }
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw Object.assign(new Error('BOOTSTRAP_EMAIL must be a valid email address.'), { code: 'INVALID_EMAIL' });
  }
  if (!['recruiter', 'admin', 'interviewer'].includes(role)) {
    throw Object.assign(new Error('BOOTSTRAP_ROLE must be recruiter, admin or interviewer.'), { code: 'INVALID_ROLE' });
  }
  if (typeof password !== 'string' || password.length < 12 || password.length > 128) {
    throw Object.assign(new Error('BOOTSTRAP_PASSWORD must be between 12 and 128 characters.'), { code: 'INVALID_PASSWORD' });
  }

  mongoose.set('bufferCommands', false);
  mongoose.set('sanitizeFilter', true);
  mongoose.set('strictQuery', true);

  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
    const models = require('../src/models');
    await Promise.all(Object.values(models).map((model) => model.init()));
    const { User } = models;
    const existing = await User.findOne({ email }).select('_id');
    if (existing) {
      throw Object.assign(new Error('A user with this email already exists.'), { code: 'ACCOUNT_EXISTS' });
    }

    await User.create({
      name: name.trim(),
      email,
      passwordHash: await hashPassword(password),
      role,
    });
    console.log(`Created ${role} account for ${email}.`);
  } finally {
    if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
  }
}

main().catch((error) => {
  const safeMessage = error && error.message && !/mongodb(?:\+srv)?:\/\//i.test(error.message)
    ? error.message
    : 'Could not connect to MongoDB.';
  console.error(`Staff provisioning failed (${error && error.code ? error.code : 'ERROR'}): ${safeMessage}`);
  process.exitCode = 1;
});
