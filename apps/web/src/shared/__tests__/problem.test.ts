import { describe, expect, it } from 'vitest';
import { problemFrom, problemMessage } from '../api/problem';

describe('problemMessage', () => {
  it('prefers the sentence written for a person', () => {
    expect(
      problemMessage(
        { type: 'about:blank', title: 'Conflict', status: 409, code: 'QUOTA', detail: 'You have used all 5.' },
        'fallback',
      ),
    ).toBe('You have used all 5.');
  });

  it('falls back to the short title when there is no detail', () => {
    expect(problemMessage({ type: 'about:blank', title: 'Conflict', status: 409, code: 'QUOTA' }, 'fallback')).toBe(
      'Conflict',
    );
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
