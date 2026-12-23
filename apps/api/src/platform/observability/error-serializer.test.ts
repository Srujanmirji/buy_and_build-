import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';

import { DrizzleQueryError } from 'drizzle-orm/errors';
import express from 'express';
import pino from 'pino';

import { createErrorHandler } from '../http/error.middleware.js';
import { serializeError } from './error-serializer.js';

const PHONE = '+919845012345';
const NAME = 'Asha\nparams: Rao';
const SQL_TEXT = 'select "locked_until" from "identity"."otp_attempts" where "phone" = $1';

/** The one line the real error handler logs for this failure. */
async function logLineFor(error: Error) {
  const lines: string[] = [];
  const logger = pino(
    { serializers: { err: serializeError } },
    { write: (line: string) => void lines.push(line) },
  );
  const app = express();
  app.get('/query', () => {
    throw error;
  });
  app.use(createErrorHandler(logger));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const address = server.address();
    assert(address && typeof address === 'object');
    const { status } = await fetch(`http://127.0.0.1:${address.port}/query`);
    return { line: lines.join(''), status };
  } finally {
    server.close();
    await once(server, 'close');
  }
}

function assertNoValues(line: string) {
  assert.equal(line.includes('9845012345'), false, line);
  assert.equal(line.includes('Asha'), false, line);
  assert.equal(line.includes('Rao'), false, line);
}

test('a failed query is logged with its SQL and constraint, never its values', async () => {
  const cause = Object.assign(new Error('duplicate key value violates unique constraint "users_phone_key"'), {
    code: '23505',
    constraint: 'users_phone_key',
    detail: `Key (phone)=(${PHONE}) already exists.`,
  });
  const { line, status } = await logLineFor(new DrizzleQueryError(SQL_TEXT, [PHONE, NAME], cause));

  assert.equal(status, 500);
  assertNoValues(line);
  assert.match(line, /otp_attempts/);
  assert.match(line, /users_phone_key/);
  assert.match(line, /error-serializer\.test/, 'the stack is kept');
});

test('a query that could not reach the database is logged without its values', async () => {
  const cause = Object.assign(new Error('connect ECONNREFUSED 127.0.0.1:1'), { code: 'ECONNREFUSED' });
  const { line, status } = await logLineFor(new DrizzleQueryError(SQL_TEXT, [PHONE, NAME], cause));

  assert.equal(status, 503);
  assertNoValues(line);
  assert.match(line, /ECONNREFUSED/);
});

test("Postgres's own error, which can quote a row or a bad value, is logged without either", () => {
  const error = Object.assign(new Error(`invalid input syntax for type uuid: "${PHONE}"`), {
    code: '22P02',
    detail: `Key (phone)=(${PHONE}) already exists.`,
    where: `unnamed portal parameter $1 = '${PHONE}'`,
  });
  const line = JSON.stringify(serializeError(error));

  assertNoValues(line);
  assert.match(line, /22P02/);
  assert.match(line, /invalid input syntax for type uuid/);
});

test('an ordinary error is logged whole, and what is not an error is left alone', () => {
  const line = JSON.stringify(serializeError(new Error('MSG91 said "no"')));
  assert.match(line, /MSG91 said/);
  assert.match(line, /no/);
  assert.equal(serializeError('plain text'), 'plain text');
});
