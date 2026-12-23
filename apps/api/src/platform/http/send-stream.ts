import type { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

import type { Response } from 'express';

/**
 * Sends a stored file, and lets go of it when the visitor leaves.
 *
 * `stream.pipe(response)` does not: an abandoned download keeps its connection
 * to storage, and once every connection is held no file can be read at all.
 * `pipeline` closes the stream, except when the visitor had already gone before
 * storage answered, so that case is checked first.
 */
export async function sendStream(stream: Readable, response: Response): Promise<void> {
  if (response.destroyed) {
    stream.destroy();
    return;
  }

  // Either side closing early gives the same error, and `pipeline` then closes
  // the other, so who went first is noted as it happens.
  let hasVisitorLeft = false;
  response.once('close', () => {
    // A stream that gave everything closes itself too, so ending counts as storage doing its part.
    hasVisitorLeft = !stream.destroyed || stream.readableEnded;
  });

  try {
    await pipeline(stream, response);
  } catch (error) {
    // The visitor closed the page or moved the video on. Nothing went wrong.
    // Storage hanging up without saying why is a broken file: thrown, so it is logged.
    if (hasVisitorLeft && (error as NodeJS.ErrnoException).code === 'ERR_STREAM_PREMATURE_CLOSE') return;
    throw error;
  }
}
