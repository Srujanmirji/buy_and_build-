import { describe, expect, test } from 'vitest';
import { safeRedirect } from './safe-redirect';

describe('safeRedirect', () => {
  test.each(['/agent/dashboard', '/agent/earnings?tab=paid', '/listings/abc#photos'])(
    'keeps the in-app path %s',
    (path) => expect(safeRedirect(path)).toBe(path),
  );

  test.each([
    null,
    '',
    'https://evil.com',
    '//evil.com',
    '/\\evil.com',
    '/%5Cevil.com',
    '/%09/evil.com',
    '/%2F/evil.com',
    '/%E0%A4%A',
    '/.//evil.com',
    '/a/..//evil.com',
    '/%2e//evil.com',
  ])('refuses %s', (value) => expect(safeRedirect(value)).toBeNull());
});
