import assert from 'node:assert/strict';
import test from 'node:test';
import { ServerResponse, IncomingMessage } from 'node:http';
import { Socket } from 'node:net';

import { inlineDisposition } from './content-disposition.js';

test('names that used to crash setHeader produce a valid header', () => {
  const response = new ServerResponse(new IncomingMessage(new Socket()));

  for (const name of ['आधार.pdf', 'Screenshot 2026-10-20 at 9.16\u202fPM.png', 'a"b\\c\n.pdf']) {
    const header = inlineDisposition(name);
    assert.doesNotThrow(() => response.setHeader('Content-Disposition', header));
    assert.match(header, /^inline; filename="[\x20-\x7e]*"; filename\*=UTF-8''/);
  }
});

test('a plain name stays readable', () => {
  assert.equal(
    inlineDisposition('pan card.pdf'),
    `inline; filename="pan card.pdf"; filename*=UTF-8''pan%20card.pdf`,
  );
});
