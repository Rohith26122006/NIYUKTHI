'use strict';

/**
 * Test runner with a strict policy: a SKIPPED or TODO test is a FAILURE, never a pass.
 *
 *   node scripts/run-tests.js                 unit + integration  (what `npm test` runs)
 *   node scripts/run-tests.js unit            unit only
 *   node scripts/run-tests.js integration     integration only
 *   node scripts/run-tests.js real            real-MongoDB drill (downloads mongod on first run)
 *
 * It prints one summary line per suite so unit, integration and real-database results can
 * never be blended together, and exits non-zero on any failure, skip, todo, or empty suite.
 */
const path = require('node:path');
const fs = require('node:fs');
const { run } = require('node:test');

const root = path.join(__dirname, '..');
const SUITES = {
  unit: 'tests/unit',
  integration: 'tests/integration',
  real: 'tests/real',
};

function files(dir) {
  return fs
    .readdirSync(path.join(root, dir))
    .filter((f) => f.endsWith('.test.js'))
    .map((f) => path.join(root, dir, f));
}

async function runSuite(name) {
  const result = { name, passed: 0, failed: 0, skipped: 0, todo: 0, failures: [] };
  const list = files(SUITES[name]);

  await new Promise((resolve) => {
    const stream = run({ files: list, timeout: name === 'real' ? 120000 : 30000 });
    stream.on('test:pass', (d) => {
      if (d.nesting !== 0) return;
      if (d.skip !== undefined && d.skip !== false) result.skipped += 1;
      else if (d.todo !== undefined && d.todo !== false) result.todo += 1;
      else result.passed += 1;
    });
    stream.on('test:fail', (d) => {
      if (d.nesting !== 0) return;
      result.failed += 1;
      const cause = d.details && d.details.error ? (d.details.error.cause || d.details.error) : null;
      result.failures.push(`${d.name}${cause && cause.message ? `\n      ${String(cause.message).split('\n')[0]}` : ''}`);
    });
    stream.on('end', resolve);
    stream.on('error', (err) => {
      result.failed += 1;
      result.failures.push(`runner error: ${err.message}`);
      resolve();
    });
    stream.resume();
  });
  return result;
}

(async () => {
  const arg = process.argv[2];
  const names = arg ? [arg] : ['unit', 'integration'];
  if (names.some((n) => !SUITES[n])) {
    console.error(`Unknown suite "${arg}". Use: unit | integration | real`);
    process.exit(2);
  }

  let bad = false;
  console.log('');
  for (const name of names) {
    const r = await runSuite(name);
    const total = r.passed + r.failed + r.skipped + r.todo;
    const ok = r.failed === 0 && r.skipped === 0 && r.todo === 0 && r.passed > 0;
    if (!ok) bad = true;
    console.log(
      `${ok ? 'PASS' : 'FAIL'}  ${name.padEnd(12)} executed=${total}  passed=${r.passed}  failed=${r.failed}  skipped=${r.skipped}  todo=${r.todo}`
    );
    for (const f of r.failures) console.log(`      x ${f}`);
    if (r.skipped > 0) console.log('      ! skipped tests are counted as FAILURES');
    if (total === 0) console.log('      ! no tests were executed');
  }
  console.log('');
  console.log(bad ? 'RESULT: FAILED' : 'RESULT: ALL EXECUTED TESTS PASSED (no skips)');
  process.exit(bad ? 1 : 0);
})();
