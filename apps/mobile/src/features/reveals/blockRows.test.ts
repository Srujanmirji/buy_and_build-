import assert from 'node:assert/strict';
import { test } from 'node:test';
import { blockRows } from './blockRows.ts';
import { REPORT_COPY } from './reportSubjects.ts';

const words = (kind: Parameters<typeof blockRows>[0]) => blockRows(kind).map((row) => row.text);

test('blocking a contact says their leads and what they list leave', () => {
  for (const kind of ['listing', 'provider', 'lead'] as const) {
    assert.deepEqual(words(kind), [
      'They won’t be able to reveal your number or send you enquiries.',
      'Their leads leave your Leads.',
      'Their properties and businesses leave your app.',
      'They are not told, and nothing is deleted. You can unblock them in the You tab.',
    ]);
  }
});

test('a block from the board or a response says exactly what the old confirmation said', () => {
  for (const kind of ['requirement', 'response'] as const) {
    assert.equal(words(kind).join(' '), REPORT_COPY[kind].confirmText);
    assert.doesNotMatch(words(kind).join(' '), /leads leave|leave your app/);
  }
});

test('a block from a project or a builder never says their projects leave', () => {
  for (const kind of ['project', 'builder'] as const) {
    assert.deepEqual(words(kind), [
      'They won’t be able to reveal your number or send you enquiries.',
      'Their leads leave your Leads.',
      'Homes and businesses they list leave your app. Their projects and builder page still show.',
      'They are not told, and nothing is deleted. You can unblock them in the You tab.',
    ]);
    assert.equal(words(kind).join(' '), REPORT_COPY[kind].confirmText);
    assert.match(REPORT_COPY[kind].blockText, /Their projects and builder page still show\./);
    assert.doesNotMatch(REPORT_COPY[kind].blockText, /their properties/i);
  }
});
