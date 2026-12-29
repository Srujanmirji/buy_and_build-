import { describe, expect, it } from 'vitest';
import { ApiError, loaded, problemError, problemFrom, problemMessage } from '../api/problem';

describe('problemMessage', () => {
  it('prefers the sentence written for a person', () => {
    expect(
      problemMessage(
        { type: 'about:blank', title: 'Conflict', status: 409, code: 'QUOTA', detail: 'You have used all 5.' },
        'fallback',
      ),
    ).toBe('You have used all 5.');
  });

  it('uses the caller’s sentence rather than the short title when there is no detail', () => {
    expect(problemMessage({ type: 'about:blank', title: 'Gateway Timeout', status: 504, code: 'X' }, 'fallback')).toBe(
      'fallback',
    );
    // What the web server's proxy sends: no code at all.
    expect(problemMessage({ type: 'about:blank', title: 'Bad Gateway', status: 502 }, 'fallback')).toBe('fallback');
  });

  it('uses the caller’s fallback for anything that is not a problem document', () => {
    // A proxy's HTML error page, or a body that never arrived.
    for (const notAProblem of [null, undefined, '<html>502</html>', { oops: true }]) {
      expect(problemMessage(notAProblem, 'Could not load.')).toBe('Could not load.');
    }
  });
});

describe('problemFrom', () => {
  it('reads the body and returns the server’s words', async () => {
    const response = new Response(
      JSON.stringify({ type: 'about:blank', title: 'Not Found', status: 404, code: 'NO_USER', detail: 'No such account.' }),
      { status: 404 },
    );

    expect((await problemFrom(response, 'fallback')).message).toBe('No such account.');
  });

  it('does not throw on a body that is not JSON', async () => {
    const response = new Response('<html>502 Bad Gateway</html>', { status: 502 });

    expect((await problemFrom(response, 'Could not reach the server.')).message).toBe(
      'Could not reach the server.',
    );
  });
});

describe('ApiError', () => {
  it('keeps the HTTP status alongside the message', () => {
    const response = new Response(null, { status: 503 });
    const problem = { type: 'about:blank', title: 'Service Unavailable', status: 503, code: 'SERVICE_UNAVAILABLE' };

    const error = problemError(response, problem, 'Could not load listings.');

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toBeInstanceOf(Error);
    expect(error.status).toBe(503);
    expect(error.message).toBe('Could not load listings.');
    expect(error.code).toBe('SERVICE_UNAVAILABLE');
  });

  it('has no code when the body was not a problem document', async () => {
    const error = await problemFrom(new Response('<html>', { status: 502 }), 'Could not load.');

    expect(error.code).toBeUndefined();
  });

  it('is what problemFrom hands back too', async () => {
    const error = await problemFrom(new Response('<html>', { status: 502 }), 'Could not load.');

    expect(error.status).toBe(502);
  });
});

describe('loaded', () => {
  it('passes a successful result straight through', async () => {
    await expect(loaded(Promise.resolve(42))).resolves.toBe(42);
  });

  it('leaves any other failure alone', async () => {
    const network = new TypeError('fetch failed');

    await expect(loaded(Promise.reject(network))).rejects.toBe(network);
  });
});
