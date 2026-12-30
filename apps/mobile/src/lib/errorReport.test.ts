import assert from 'node:assert/strict';
import { test } from 'node:test';
import { zClientErrorReport } from '@buybuild/contracts/schemas';
import { errorReport } from './errorReport.ts';

const app = { platform: 'android', version: '1.0.0' };

test('a report names the app and its version, and the server takes it at any length', () => {
  const error = new Error('x'.repeat(9000));
  const report = errorReport(error, { ...app, path: `/properties/${'a'.repeat(400)}`, componentStack: 'y'.repeat(9000) });
  assert.match(report.message, /^\[app android 1\.0\.0\] x/);
  assert.equal(zClientErrorReport.safeParse(report).success, true);
});

test('no phone number and nothing the person searched for leaves the phone', () => {
  const report = errorReport(new Error('Cannot call +91 98765 43210'), { ...app, path: '/properties?q=my+street#top' });
  assert.doesNotMatch(JSON.stringify(report), /98765|street|top/);
  assert.equal(report.path, '/properties');
});

test('an address in the message or the stack loses its query, and keeps its line and column', () => {
  const error = new Error("Unable to open URL: https://maps.test/search?api=1&query=15.36,75.12");
  error.stack = 'at open (http://phone.test/index.bundle?q=my+street:12:34)';
  const report = errorReport(error, app);
  assert.equal(report.message, '[app android 1.0.0] Unable to open URL: https://maps.test/search');
  assert.equal(report.stack, 'at open (http://phone.test/index.bundle:12:34)');
});

test('something thrown that is not an error still makes a report', () => {
  assert.equal(errorReport('stopped', app).message, '[app android 1.0.0] stopped');
});
