#!/usr/bin/env node
/**
 * CI dependency-audit gate.
 *
 * Fails on any HIGH or CRITICAL vulnerability in production
 * dependencies (`npm audit --omit=dev`), except packages listed in
 * scripts/audit-exceptions.json with a justification and an expiry
 * date. Expired exceptions fail the gate: renew with a fresh review
 * or remove the dependency before the expiry date.
 *
 * Rationale per exception lives in docs/security/audit-exceptions.md.
 */
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const EXCEPTIONS_PATH = path.join(__dirname, 'audit-exceptions.json');
const exceptions = JSON.parse(fs.readFileSync(EXCEPTIONS_PATH, 'utf8'));
const byPackage = new Map(exceptions.map((e) => [e.package, e]));
const today = new Date();
const isoToday = today.toISOString().slice(0, 10);

let raw;
try {
  raw = execFileSync('npm', ['audit', '--omit=dev', '--json'], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
} catch (err) {
  // npm audit exits non-zero when vulnerabilities exist; findings are on stdout.
  raw = err.stdout;
  if (!raw) {
    console.error('audit gate: failed to run `npm audit`');
    console.error(err.message);
    process.exit(2);
  }
}

let report;
try {
  report = JSON.parse(raw);
} catch {
  console.error('audit gate: could not parse npm audit output');
  process.exit(2);
}

const vulnerabilities = report.vulnerabilities || {};
const failures = [];
const excepted = [];
const expired = [];

for (const [name, info] of Object.entries(vulnerabilities)) {
  if (!['high', 'critical'].includes(info.severity)) continue;
  const exception = byPackage.get(name);
  if (!exception) {
    failures.push(`${name} [${info.severity}] — no exception on file`);
    continue;
  }
  if (exception.expires < isoToday) {
    expired.push(`${name} [${info.severity}] — exception EXPIRED ${exception.expires} (${exception.reason})`);
    continue;
  }
  excepted.push(`${name} [${info.severity}] — excepted until ${exception.expires}: ${exception.reason}`);
}

for (const line of excepted) console.warn(`audit gate: EXCEPTED ${line}`);
for (const line of expired) console.error(`audit gate: FAIL ${line}`);
for (const line of failures) console.error(`audit gate: FAIL ${line}`);

const counts = report.metadata?.vulnerabilities || {};
console.log(
  `audit gate: total=${counts.total ?? '?'} info=${counts.info ?? 0} low=${counts.low ?? 0} ` +
  `moderate=${counts.moderate ?? 0} high=${counts.high ?? 0} critical=${counts.critical ?? 0}; ` +
  `excepted=${excepted.length} failing=${failures.length + expired.length}`
);

if (failures.length || expired.length) {
  console.error('audit gate: FAILED — fix the dependency or add a reviewed, dated exception');
  process.exit(1);
}
console.log('audit gate: PASSED');
