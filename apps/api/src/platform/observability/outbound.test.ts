import assert from 'node:assert/strict';
import test from 'node:test';

import { sendPushes, type PushMessage } from '../../modules/notifications/push-sender.js';
import { R2Blobs } from '../storage/r2-blobs.js';
import { logOutboundCalls } from './outbound.js';

const lines: { level: string; fields: Record<string, unknown> }[] = [];
logOutboundCalls({
  info: (fields: Record<string, unknown>) => lines.push({ level: 'info', fields }),
  warn: (fields: Record<string, unknown>) => lines.push({ level: 'warn', fields }),
} as never);

const MESSAGE: PushMessage = {
  to: 'ExponentPushToken[abc]',
  title: 'T',
  body: 'B',
  data: { link: null },
  sound: 'default',
  channelId: 'default',
};

test('a call to an outside service is logged with its name, status and time only', async () => {
  lines.length = 0;
  await sendPushes([MESSAGE], async () => Response.json({ data: [{ status: 'ok' }] }));

  assert.equal(lines.length, 1);
  const { level, fields } = lines[0]!;
  assert.equal(level, 'info');
  assert.deepEqual(Object.keys(fields).sort(), ['durationMs', 'error', 'service', 'statusCode']);
  assert.equal(fields.service, 'expo');
  assert.equal(fields.statusCode, 200);
  assert.equal(typeof fields.durationMs, 'number');
});

test('a call that gets no answer is logged as a warning with the kind of failure', async () => {
  lines.length = 0;
  await sendPushes([MESSAGE], async () => {
    throw new DOMException('https://example.test/?q=1', 'TimeoutError');
  });

  assert.equal(lines[0]!.level, 'warn');
  assert.equal(lines[0]!.fields.error, 'TimeoutError');
  assert.ok(!JSON.stringify(lines).includes('example.test'));
});

test('a call to file storage is logged too', async () => {
  lines.length = 0;
  const blobs = new R2Blobs(
    { accountId: 'a', accessKeyId: 'k', secretAccessKey: 's', bucket: 'b' },
    { send: async () => ({ $metadata: { httpStatusCode: 204 } }) },
  );
  await blobs.put('listings/a.jpg', Buffer.from('x'), 'image/jpeg');

  assert.equal(lines[0]!.fields.service, 'r2');
  assert.equal(lines[0]!.fields.statusCode, 204);
});
