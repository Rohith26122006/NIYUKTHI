'use strict';

/**
 * HTTP-level tests through the real Express app and a temporary real MongoDB server.
 * The fake connector drives deterministic outage-state tests; business persistence uses MongoDB.
 *
 * These tests never skip. If Express or supertest cannot be loaded, a single test FAILS with
 * an explanation, so a missing install can never be mistaken for a pass.
 */
const { test, before, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');

let request;
let createApp;
let loadError = null;
try {
  request = require('supertest');
  ({ createApp } = require('../../src/app'));
} catch (err) {
  loadError = err;
}

if (loadError) {
  test('integration dependencies are installed (run "npm install" in backend/)', () => {
    assert.fail(`Cannot load Express/supertest: ${loadError.message}`);
  });
} else {
  defineTests();
}

function defineTests() {
  const mongoose = require('mongoose');
  const { MongoMemoryServer } = require('mongodb-memory-server');
  mongoose.set('bufferCommands', false);
  mongoose.set('sanitizeFilter', true);
  mongoose.set('strictQuery', true);

  let models;
  const { ConnectionMonitor } = require('../../src/db/connectionMonitor');
  const { createLogger } = require('../../src/utils/logger');
  const { FakeScheduler, FakeConnector, flush, testConfig } = require('../helpers/fakes');
  let mongo;

  before(async () => {
    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri());
    await mongoose.connection.db.admin().ping();
    models = require('../../src/models');
    await Promise.all(Object.values(models).map((model) => model.init()));
  });

  beforeEach(async () => {
    await Promise.all(Object.values(models).map((model) => model.deleteMany({})));
  });

  after(async () => {
    if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
    if (mongo) await mongo.stop();
  });

  async function setup({ up }) {
    const scheduler = new FakeScheduler();
    const connector = new FakeConnector({ up });
    const monitor = new ConnectionMonitor({
      connector,
      scheduler,
      now: () => scheduler.now(),
      random: () => 0.5,
      pingIntervalMs: 0,
    });
    monitor.start();
    await flush();
    const config = testConfig();
    const app = createApp({ config, monitor, logger: createLogger({ level: 'silent' }) });
    return { app, monitor, connector, scheduler, config };
  }

  /** Fetches a CSRF cookie the way the Angular app does and returns headers for a POST. */
  async function csrfHeaders(app, extra = {}) {
    const res = await request(app).get('/api/csrf-token');
    assert.equal(res.status, 204);
    const setCookie = (res.headers['set-cookie'] || []).find((c) => c.startsWith('XSRF-TOKEN='));
    assert.ok(setCookie, 'CSRF cookie issued');
    const raw = setCookie.split(';')[0].split('=').slice(1).join('=');
    return {
      Cookie: `XSRF-TOKEN=${raw}`,
      'X-XSRF-TOKEN': decodeURIComponent(raw),
      Origin: 'http://localhost:4200',
      ...extra,
    };
  }

  async function browserAgent(app) {
    const agent = request.agent(app);
    const res = await agent.get('/api/csrf-token');
    assert.equal(res.status, 204);
    const cookie = (res.headers['set-cookie'] || []).find((c) => c.startsWith('XSRF-TOKEN='));
    assert.ok(cookie, 'CSRF cookie issued');
    const raw = cookie.split(';')[0].split('=').slice(1).join('=');
    return {
      agent,
      headers: {
        'X-XSRF-TOKEN': decodeURIComponent(raw),
        Origin: 'http://localhost:4200',
      },
    };
  }

  const login = (app, headers) =>
    request(app).post('/api/auth/login').set(headers).send({ email: 'a@example.com', password: 'whatever' });

  // ------------------------------------------------------------------ database DOWN
  test('database DOWN: health is reachable (200, degraded)', async () => {
    const { app, monitor } = await setup({ up: false });
    const res = await request(app).get('/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'degraded');
    assert.equal(res.body.database.available, false);
    await monitor.stop();
  });

  test('database DOWN: readiness probe is 503, liveness is 200', async () => {
    const { app, monitor } = await setup({ up: false });
    assert.equal((await request(app).get('/api/health/ready')).status, 503);
    assert.equal((await request(app).get('/api/health/live')).status, 200);
    await monitor.stop();
  });

  test('database DOWN: CSRF endpoint still works; cookie is Strict and readable by JS', async () => {
    const { app, monitor } = await setup({ up: false });
    const res = await request(app).get('/api/csrf-token');
    assert.equal(res.status, 204);
    const cookie = res.headers['set-cookie'].find((c) => c.startsWith('XSRF-TOKEN='));
    assert.match(cookie, /SameSite=Strict/i);
    assert.match(cookie, /Path=\//);
    assert.doesNotMatch(cookie, /HttpOnly/i);
    await monitor.stop();
  });

  test('database DOWN: login returns 503 + Retry-After, never a success', async () => {
    const { app, monitor } = await setup({ up: false });
    const res = await login(app, await csrfHeaders(app));
    assert.equal(res.status, 503);
    assert.equal(res.body.code, 'DATABASE_UNAVAILABLE');
    assert.equal(res.body.success, false);
    assert.ok(Number(res.headers['retry-after']) >= 1);
    await monitor.stop();
  });

  test('database DOWN: register returns 503 too', async () => {
    const { app, monitor } = await setup({ up: false });
    const res = await request(app).post('/api/auth/register').set(await csrfHeaders(app)).send({});
    assert.equal(res.status, 503);
    await monitor.stop();
  });

  test('CSRF is enforced even when the database is down: no token -> 403', async () => {
    const { app, monitor } = await setup({ up: false });
    const res = await request(app).post('/api/auth/login').send({ email: 'a@example.com', password: 'x' });
    assert.equal(res.status, 403);
    assert.equal(res.body.code, 'CSRF_INVALID');
    await monitor.stop();
  });

  // ------------------------------------------------------------------ database UP
  test('database UP: login rejects unknown accounts without reporting success', async () => {
    const { app, monitor } = await setup({ up: true });
    const res = await login(app, await csrfHeaders(app));
    assert.equal(res.status, 401);
    assert.equal(res.body.success, false);
    assert.equal(res.body.code, 'INVALID_CREDENTIALS');
    await monitor.stop();
  });

  test('full cycle over HTTP: up -> outage -> 503 -> recovery -> back to normal', async () => {
    const { app, monitor, connector, scheduler } = await setup({ up: true });
    const headers = await csrfHeaders(app);

    assert.equal((await login(app, headers)).status, 401);
    assert.equal((await request(app).get('/api/health')).body.status, 'ok');

    connector.dropConnection();
    await flush();
    assert.equal((await login(app, headers)).status, 503);
    assert.equal((await request(app).get('/api/health')).body.status, 'degraded');
    assert.equal((await request(app).get('/api/health/ready')).status, 503);

    connector.up = true;
    await scheduler.advance(750);
    assert.equal((await request(app).get('/api/health')).body.status, 'ok');
    assert.equal((await request(app).get('/api/health/ready')).status, 200);
    assert.equal((await login(app, headers)).status, 401);
    await monitor.stop();
  });

  test('candidate-to-recruiter workflow persists users, jobs, applications, and status in MongoDB', async () => {
    const { app, monitor } = await setup({ up: true });
    const candidate = await browserAgent(app);
    const password = 'correct-horse-battery-42';

    const registration = await candidate.agent
      .post('/api/auth/register')
      .set(candidate.headers)
      .send({ name: 'Candidate One', email: 'Candidate@Example.com', password, role: 'admin' });
    assert.equal(registration.status, 201);
    assert.equal(registration.body.data.role, 'candidate');
    assert.equal(registration.body.data.email, 'candidate@example.com');
    assert.equal(registration.body.data.passwordHash, undefined);
    const sessionCookie = registration.headers['set-cookie'].find((cookie) => cookie.startsWith('niyukthi_session='));
    assert.ok(sessionCookie);
    assert.match(sessionCookie, /HttpOnly/i);
    assert.match(sessionCookie, /SameSite=Strict/i);

    const storedCandidate = await models.User.findOne({ email: 'candidate@example.com' }).select('+passwordHash');
    assert.ok(storedCandidate.passwordHash.startsWith('scrypt$'));
    assert.notEqual(storedCandidate.passwordHash, password);
    assert.equal((await candidate.agent.get('/api/auth/me')).body.data.role, 'candidate');
    assert.equal(
      (await candidate.agent.post('/api/recruiter/jobs').set(candidate.headers).send({})).status,
      403
    );

    const recruiterPassword = 'recruiter-password-42';
    await models.User.create({
      name: 'Recruiter One',
      email: 'recruiter@example.com',
      passwordHash: await require('../../src/security/passwords').hashPassword(recruiterPassword),
      role: 'recruiter',
    });
    const recruiter = await browserAgent(app);
    const loginResponse = await recruiter.agent
      .post('/api/auth/login')
      .set(recruiter.headers)
      .send({ email: 'recruiter@example.com', password: recruiterPassword });
    assert.equal(loginResponse.status, 200);
    assert.equal(loginResponse.body.data.role, 'recruiter');

    const jobResponse = await recruiter.agent
      .post('/api/recruiter/jobs')
      .set(recruiter.headers)
      .send({
        title: 'Junior Software Engineer',
        organization: 'NIYUKTHI Demo',
        location: 'Hyderabad',
        employmentType: 'internship',
        workplaceType: 'hybrid',
        description: 'Build and test web applications with our engineering team.',
        responsibilities: ['Build features'],
        requirements: ['JavaScript experience'],
        skills: ['TypeScript', 'Angular'],
        salaryMin: 70000,
        salaryMax: 90000,
      });
    assert.equal(jobResponse.status, 201);
    const jobId = jobResponse.body.data._id;
    assert.equal((await request(app).get('/api/jobs')).body.data.length, 1);
    assert.equal((await request(app).get(`/api/jobs/${jobId}`)).body.data.title, 'Junior Software Engineer');

    const expiredJobResponse = await recruiter.agent
      .post('/api/recruiter/jobs')
      .set(recruiter.headers)
      .send({
        title: 'Expired Opening',
        organization: 'NIYUKTHI Demo',
        location: 'Hyderabad',
        employmentType: 'full-time',
        description: 'This role is no longer accepting applications.',
        applicationDeadline: '2020-01-01',
      });
    assert.equal(expiredJobResponse.status, 201);
    const expiredApplication = await candidate.agent
      .post(`/api/jobs/${expiredJobResponse.body.data._id}/applications`)
      .set(candidate.headers)
      .send({ coverLetter: 'I would like to apply.' });
    assert.equal(expiredApplication.status, 410);
    assert.equal(expiredApplication.body.code, 'JOB_EXPIRED');

      const updatedJob = await recruiter.agent
        .patch(`/api/recruiter/jobs/${jobId}`)
        .set(recruiter.headers)
        .send({
          organization: 'NIYUKTHI Engineering',
          location: 'Remote',
          employmentType: 'full-time',
          workplaceType: 'remote',
          responsibilities: ['Build and maintain features'],
          requirements: ['Professional experience'],
          skills: ['TypeScript'],
          salaryMin: null,
          salaryMax: 120000,
          applicationDeadline: null,
        });
      assert.equal(updatedJob.status, 200);
      assert.equal(updatedJob.body.data.location, 'Remote');
      assert.equal(updatedJob.body.data.organization, 'NIYUKTHI Engineering');
      assert.equal(updatedJob.body.data.employmentType, 'full-time');
      assert.equal(updatedJob.body.data.workplaceType, 'remote');
      assert.deepEqual(updatedJob.body.data.responsibilities, ['Build and maintain features']);
      assert.deepEqual(updatedJob.body.data.requirements, ['Professional experience']);
      assert.deepEqual(updatedJob.body.data.skills, ['TypeScript']);
      assert.equal(updatedJob.body.data.salaryMin, undefined);
      assert.equal(updatedJob.body.data.salaryMax, 120000);
      assert.equal(updatedJob.body.data.applicationDeadline, undefined);
      const invalidJobUpdate = await recruiter.agent
        .patch(`/api/recruiter/jobs/${jobId}`)
        .set(recruiter.headers)
        .send({ status: 'published' });
      assert.equal(invalidJobUpdate.status, 400);
      assert.equal(
        (
          await candidate.agent
            .patch(`/api/recruiter/jobs/${jobId}`)
            .set(candidate.headers)
            .send({ location: 'Elsewhere' })
        ).status,
        403
      );
      assert.equal(
        (
          await candidate.agent
            .delete(`/api/recruiter/jobs/${jobId}`)
            .set(candidate.headers)
        ).status,
        403
      );

    const applicationResponse = await candidate.agent
      .post(`/api/jobs/${jobId}/applications`)
      .set(candidate.headers)
      .send({ coverLetter: 'I would like to contribute to the engineering team.' });
    assert.equal(applicationResponse.status, 201);
    assert.equal(applicationResponse.body.data.status, 'submitted');
    const duplicate = await candidate.agent
      .post(`/api/jobs/${jobId}/applications`)
      .set(candidate.headers)
      .send({ coverLetter: 'Duplicate submission.' });
    assert.equal(duplicate.status, 409);
    assert.equal(duplicate.body.code, 'DUPLICATE_APPLICATION');

    const recruiterApplications = await recruiter.agent.get('/api/recruiter/applications');
    assert.equal(recruiterApplications.status, 200);
    assert.equal(recruiterApplications.body.data.length, 1);
    assert.equal(recruiterApplications.body.data[0].candidate.email, 'candidate@example.com');

    const applicationId = applicationResponse.body.data._id;
    const jobApplicants = await recruiter.agent.get(`/api/recruiter/jobs/${jobId}/applications`);
    assert.equal(jobApplicants.status, 200);
    assert.equal(jobApplicants.body.data.job.title, 'Junior Software Engineer');
    assert.equal(jobApplicants.body.data.applications.length, 1);
    assert.equal(jobApplicants.body.data.applications[0].candidate.email, 'candidate@example.com');
    assert.equal(
      (
        await candidate.agent.get(`/api/recruiter/jobs/${jobId}/applications`)
      ).status,
      403
    );

    await models.User.create({
      name: 'Other Recruiter',
      email: 'other-recruiter@example.com',
      passwordHash: await require('../../src/security/passwords').hashPassword('other-recruiter-password-42'),
      role: 'recruiter',
    });
    const otherRecruiter = await browserAgent(app);
    const otherLogin = await otherRecruiter.agent
      .post('/api/auth/login')
      .set(otherRecruiter.headers)
      .send({ email: 'other-recruiter@example.com', password: 'other-recruiter-password-42' });
    assert.equal(otherLogin.status, 200);
    const otherOwnedJob = await otherRecruiter.agent
      .post('/api/recruiter/jobs')
      .set(otherRecruiter.headers)
      .send({
        title: 'Other Recruiter Opening',
        organization: 'Other Organization',
        location: 'Remote',
        employmentType: 'full-time',
        description: 'An opening belonging to a different recruiter account.',
      });
    assert.equal(otherOwnedJob.status, 201);
    const otherOwnedApplicants = await otherRecruiter.agent
      .get(`/api/recruiter/jobs/${otherOwnedJob.body.data._id}/applications`);
    assert.equal(otherOwnedApplicants.status, 200);
    assert.equal(otherOwnedApplicants.body.data.applications.length, 0);
    const otherRecruiterApplicants = await otherRecruiter.agent
      .get(`/api/recruiter/jobs/${jobId}/applications`);
    assert.equal(otherRecruiterApplicants.status, 404);
    assert.equal(otherRecruiterApplicants.body.code, 'JOB_NOT_FOUND');
    const invalidJobApplicants = await otherRecruiter.agent
      .get('/api/recruiter/jobs/not-an-object-id/applications');
    assert.equal(invalidJobApplicants.status, 404);

    assert.equal(
      (
        await otherRecruiter.agent
          .patch(`/api/recruiter/jobs/${jobId}`)
          .set(otherRecruiter.headers)
          .send({ location: 'Unauthorized edit' })
      ).status,
      404
    );
    assert.equal(
      (
        await otherRecruiter.agent
          .delete(`/api/recruiter/jobs/${jobId}`)
          .set(otherRecruiter.headers)
      ).status,
      404
    );
    const outsideJobReview = await otherRecruiter.agent
      .patch(`/api/recruiter/applications/${applicationId}/status`)
      .set(otherRecruiter.headers)
      .send({ status: 'accepted' });
    assert.equal(outsideJobReview.status, 404);

    const reviewed = await recruiter.agent
      .patch(`/api/recruiter/applications/${applicationId}/status`)
      .set(recruiter.headers)
      .send({ status: 'shortlisted' });
    assert.equal(reviewed.status, 200);
    assert.equal(reviewed.body.data.status, 'shortlisted');
    const appliedJobDelete = await recruiter.agent
      .delete(`/api/recruiter/jobs/${jobId}`)
      .set(recruiter.headers);
    assert.equal(appliedJobDelete.status, 409);
    assert.equal(appliedJobDelete.body.code, 'JOB_HAS_APPLICATIONS');

    const unusedJob = await recruiter.agent
      .post('/api/recruiter/jobs')
      .set(recruiter.headers)
      .send({
        title: 'Temporary Opening',
        organization: 'NIYUKTHI Demo',
        location: 'Remote',
        employmentType: 'full-time',
        description: 'This opening exists to verify safe job deletion behavior.',
      });
    assert.equal(unusedJob.status, 201);
    const unusedJobId = unusedJob.body.data._id;
    const deletedJob = await recruiter.agent
      .delete(`/api/recruiter/jobs/${unusedJobId}`)
      .set(recruiter.headers);
    assert.equal(deletedJob.status, 200);
    assert.equal(deletedJob.body.data.id, unusedJobId);
    assert.equal((await request(app).get(`/api/jobs/${unusedJobId}`)).status, 404);

    const candidateApplications = await candidate.agent.get('/api/candidate/applications');
    assert.equal(candidateApplications.body.data[0].status, 'shortlisted');
    assert.equal(candidateApplications.body.data[0].job.title, 'Junior Software Engineer');

    const forbiddenReview = await candidate.agent
      .patch(`/api/recruiter/applications/${applicationId}/status`)
      .set(candidate.headers)
      .send({ status: 'accepted' });
    assert.equal(forbiddenReview.status, 403);

    assert.equal((await candidate.agent.post('/api/auth/logout').set(candidate.headers).send({})).status, 200);
    assert.equal((await candidate.agent.get('/api/auth/me')).status, 401);
    await monitor.stop();
  });

  test('registration validates input and cannot assign a privileged role', async () => {
    const { app, monitor } = await setup({ up: true });
    const browser = await browserAgent(app);
    const weakPassword = await browser.agent
      .post('/api/auth/register')
      .set(browser.headers)
      .send({ name: 'Candidate', email: 'weak@example.com', password: 'short' });
    assert.equal(weakPassword.status, 400);
    assert.equal(weakPassword.body.code, 'VALIDATION_ERROR');
    assert.equal(await models.User.countDocuments(), 0);

    const valid = await browser.agent
      .post('/api/auth/register')
      .set(browser.headers)
      .send({ name: 'Candidate', email: 'candidate@example.com', password: 'long-enough-password-42', role: 'admin' });
    assert.equal(valid.status, 201);
    assert.equal(valid.body.data.role, 'candidate');

    const duplicate = await browser.agent
      .post('/api/auth/register')
      .set(browser.headers)
      .send({ name: 'Candidate', email: 'candidate@example.com', password: 'another-long-password-42' });
    assert.equal(duplicate.status, 409);
    await monitor.stop();
  });

  test('authentication rate limiting does not block session lookups', async () => {
    const { app, monitor } = await setup({ up: true });
    for (let attempt = 0; attempt < 12; attempt++) {
      assert.equal((await request(app).get('/api/auth/me')).status, 401);
    }
    await monitor.stop();
  });

  // ------------------------------------------------------------------ hardening
  test('security headers present, no X-Powered-By, request id, no-store', async () => {
    const { app, monitor } = await setup({ up: true });
    const res = await request(app).get('/api/health');
    assert.equal(res.headers['x-powered-by'], undefined);
    assert.equal(res.headers['x-content-type-options'], 'nosniff');
    assert.ok(res.headers['x-request-id']);
    assert.equal(res.headers['cache-control'], 'no-store');
    await monitor.stop();
  });

  test('errors are generic: malformed JSON -> 400, unknown route -> 404', async () => {
    const { app, monitor } = await setup({ up: true });
    const bad = await request(app)
      .post('/api/auth/login')
      .set(await csrfHeaders(app))
      .set('Content-Type', 'application/json')
      .send('{"broken');
    assert.equal(bad.status, 400);
    assert.equal(bad.body.code, 'INVALID_JSON');
    assert.ok(!JSON.stringify(bad.body).includes('Unexpected'), 'no parser internals leaked');

    const unknown = await request(app).get('/api/does-not-exist');
    assert.equal(unknown.status, 404);
    assert.equal(unknown.body.code, 'NOT_FOUND');
    await monitor.stop();
  });

  test('request bodies over 10kb are rejected with 413', async () => {
    const { app, monitor } = await setup({ up: true });
    const res = await request(app).post('/api/auth/login').set(await csrfHeaders(app)).send({ password: 'x'.repeat(20000) });
    assert.equal(res.status, 413);
    await monitor.stop();
  });

  // ------------------------------------------------------------------ origin / CORS / CSRF
  test('disallowed Origin is blocked on any method (GET too)', async () => {
    const { app, monitor } = await setup({ up: true });
    const res = await request(app).get('/api/health').set('Origin', 'https://evil.example');
    assert.equal(res.status, 403);
    assert.equal(res.body.code, 'ORIGIN_NOT_ALLOWED');
    assert.equal(res.headers['access-control-allow-origin'], undefined);
    await monitor.stop();
  });

  test('CORS: an allowed origin gets its exact origin echoed with credentials, never a wildcard', async () => {
    const { app, monitor } = await setup({ up: true });
    const res = await request(app).get('/api/health').set('Origin', 'http://localhost:4200');
    assert.equal(res.status, 200);
    assert.equal(res.headers['access-control-allow-origin'], 'http://localhost:4200');
    assert.equal(res.headers['access-control-allow-credentials'], 'true');
    assert.match(res.headers.vary || '', /Origin/i);
    await monitor.stop();
  });

  test('CORS preflight: allowed origin is answered, disallowed origin is refused', async () => {
    const { app, monitor } = await setup({ up: true });
    const ok = await request(app)
      .options('/api/auth/login')
      .set('Origin', 'http://localhost:4200')
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'content-type,x-xsrf-token');
    assert.ok([200, 204].includes(ok.status));
    assert.equal(ok.headers['access-control-allow-origin'], 'http://localhost:4200');
    assert.match(ok.headers['access-control-allow-headers'] || '', /x-xsrf-token/i);

    const bad = await request(app)
      .options('/api/auth/login')
      .set('Origin', 'https://evil.example')
      .set('Access-Control-Request-Method', 'POST');
    assert.equal(bad.status, 403);
    await monitor.stop();
  });

  test('CSRF: a valid token pair is still refused when the browser says the request is cross-site', async () => {
    const { app, monitor } = await setup({ up: true });
    const headers = await csrfHeaders(app, { 'Sec-Fetch-Site': 'cross-site' });
    const res = await login(app, headers);
    assert.equal(res.status, 403);
    assert.equal(res.body.code, 'CSRF_INVALID');
    await monitor.stop();
  });

  test('CSRF: a forged cookie/header pair with a bad signature is refused', async () => {
    const { app, monitor } = await setup({ up: true });
    const res = await login(app, {
      Cookie: 'XSRF-TOKEN=attackernonce.fakesignature',
      'X-XSRF-TOKEN': 'attackernonce.fakesignature',
      Origin: 'http://localhost:4200',
    });
    assert.equal(res.status, 403);
    await monitor.stop();
  });
}
