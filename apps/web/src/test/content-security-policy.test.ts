// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { contentSecurityPolicy } from '../entry.server';

describe('the page’s Content-Security-Policy', () => {
  const directives = new Map(
    contentSecurityPolicy('abc').split('; ').map((line) => {
      const [name = '', ...sources] = line.split(' ');
      return [name, sources];
    }),
  );

  // A photo, video or voice note just picked is previewed from a blob: address.
  it.each(['img-src', 'media-src'])('lets %s show a file picked in the browser, and stored ones', (name) => {
    expect(directives.get(name)).toEqual(expect.arrayContaining(["'self'", 'blob:', 'https:']));
  });

  it('gives scripts no such opening', () => {
    expect(directives.get('script-src')).not.toContain('blob:');
    expect(directives.get('script-src')).not.toContain('https:');
  });
});
