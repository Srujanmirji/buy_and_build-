import { finished } from 'node:stream';

import express, { type Request, type Response } from 'express';

import { shareOf } from '../runtime/workers.js';
import { RequestTimeoutError, ServiceUnavailableError } from './app-error.js';

/**
 * Uploads held in memory at once, at most 8MB each. The replica's total is
 * shared between its processes, as the rate limits are.
 */
const UPLOADS_PER_REPLICA = 64;
/**
 * So one account cannot take every place. The website and app send one file at
 * a time; the most one screen offers side by side is the five seller documents.
 */
export const UPLOADS_PER_ACCOUNT = 6;
const RETRY_AFTER_SECONDS = 5;
/** Nothing at all for this long and the sender has gone: a slow phone still sends something. */
const STALL_MS = 15_000;
/** A cancelled sender's goodbye travels just behind the last bytes it had already handed over. */
const GOODBYE_MS = 50;

let reading = 0;
const readingBy = new Map<string, number>();

/**
 * The body of an upload route: one file as raw bytes, read only after
 * `authorize` has said who is sending it. Reading first would let anybody fill
 * the process with half-sent files.
 *
 * The place is held until the answer has gone, not until the body has arrived:
 * the file is in memory all that time. A sender that stops part-way is dropped,
 * and so is one that has gone by the time its file is whole: it cancelled.
 */
export function uploadBody(
  authorize: (request: Request) => Promise<{ id: string }>,
  {
    stallMs = STALL_MS,
    ...options
  }: {
    type: string | string[];
    limit: string | number;
    stallMs?: number;
  },
): ReturnType<typeof express.raw> {
  // Typed as express.raw is, so the route keeps its own params.
  // Photos and PDFs are compressed already, and neither the website nor the apps
  // compress them again: `limit` is then the size that was really sent.
  const read = express.raw({ ...options, inflate: false });

  // Express 5 passes a rejection from here to the error handler.
  return async (incoming, outgoing, next) => {
    const request = incoming as Request;
    const response = outgoing as Response;
    const { id } = await authorize(request);
    const mine = readingBy.get(id) ?? 0;
    if (mine >= UPLOADS_PER_ACCOUNT || reading >= shareOf(UPLOADS_PER_REPLICA)) {
      response.setHeader('retry-after', RETRY_AFTER_SECONDS);
      throw new ServiceUnavailableError(
        'UPLOADS_BUSY',
        'Too many files are arriving at once. Try again in a few seconds.',
      );
    }

    reading += 1;
    readingBy.set(id, mine + 1);
    // Fires once however the request ends, an upload dropped part-way included.
    finished(response, () => {
      reading -= 1;
      const left = readingBy.get(id)! - 1;
      if (left === 0) readingBy.delete(id);
      else readingBy.set(id, left);
    });

    let isStalled = false;
    // The socket's own idle timer: any byte that arrives starts it again.
    request.setTimeout(stallMs, () => {
      if (response.headersSent) return void request.destroy();
      isStalled = true;
      // Ends the connection once this is sent: the rest of the body is never coming.
      response.setHeader('connection', 'close');
      next(new RequestTimeoutError('UPLOAD_STALLED', 'The file stopped arriving. Try again.'));
    });
    read(request, response, (error) => {
      // Already answered: this is the reader noticing that the connection closed.
      if (isStalled) return;
      request.setTimeout(0);
      if (error) return next(error);
      setTimeout(() => {
        if (!response.closed) next();
      }, GOODBYE_MS);
    });
  };
}
