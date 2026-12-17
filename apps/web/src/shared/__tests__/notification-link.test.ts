import { describe, expect, it } from 'vitest';
import { webLinkFor } from '../lib/notification-link';

/** Every link the API writes, and where it must open on the website. */
describe('where a notification opens on the website', () => {
  it('sends app-only paths to the website page that does the same job', () => {
    // The expiry reminder's /sell/listed is not a website route: it used to 404.
    expect(webLinkFor('/sell/listed')).toBe('/account/listings');
    expect(webLinkFor('/sell')).toBe('/properties/post');
    expect(webLinkFor('/order/BNB-2026-000123')).toBe('/account/orders');
  });

  it('keeps website paths as they are', () => {
    for (const link of [
      '/properties/PROP-2026-000001',
      '/properties/requirements/mine',
      '/properties/projects/PRJ-2026-000001',
      '/account',
      '/account/leads',
      '/account/searches',
      '/seller',
      '/seller/orders',
      '/seller/enquiries',
      '/support',
      '/agent/dashboard',
      '/agent/application-status',
      '/agent/projects/0b7a1c2e-0000-4000-8000-000000000000',
    ]) {
      expect(webLinkFor(link)).toBe(link);
    }
  });

  it('leads nowhere for anything that is not an in-app path', () => {
    for (const link of [null, 'https://evil.example', '//evil.example', 'javascript:alert(1)', '/a?b=c']) {
      expect(webLinkFor(link)).toBeNull();
    }
  });
});
