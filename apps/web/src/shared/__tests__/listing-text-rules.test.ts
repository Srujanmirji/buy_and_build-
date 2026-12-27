import { afterEach, describe, expect, test, vi } from 'vitest';
import { listingTextProblem } from '@buybuild/contracts/contact-details';
import { normaliseYouTubeUrl } from '@buybuild/contracts/youtube';
import { removeListingPhotoByAdmin, uploadListingPhoto } from '../api/listings.api';

/**
 * The checks the post form shares with the API, so the form refuses exactly
 * what the server would. The API's own tests hold the same cases.
 */
const ID = 'dQw4w9WgXcQ';
const STORED = `https://www.youtube.com/watch?v=${ID}`;

describe('normaliseYouTubeUrl', () => {
  test('every accepted shape becomes one watch link', () => {
    for (const link of [
      `https://youtube.com/watch?v=${ID}`,
      `https://m.youtube.com/watch?v=${ID}`,
      `https://youtu.be/${ID}`,
      `https://www.youtube.com/shorts/${ID}`,
      `http://youtu.be/${ID}?si=abc`,
      `  https://www.youtube.com/watch?v=${ID}&t=42s  `,
    ]) {
      expect(normaliseYouTubeUrl(link), link).toBe(STORED);
    }
  });

  test('anything else is not a YouTube link', () => {
    for (const link of [
      '',
      `youtube.com/watch?v=${ID}`,
      `https://vimeo.com/${ID}`,
      `https://www.youtube.com.evil.example/watch?v=${ID}`,
      `https://www.youtube.com/embed/${ID}`,
      `javascript:alert(1)//youtu.be/${ID}`,
      `https://user@youtu.be/${ID}`,
    ]) {
      expect(normaliseYouTubeUrl(link), link).toBeNull();
    }
  });
});

describe('listingTextProblem', () => {
  test('a phone number, email or link is refused, with the API’s words', () => {
    expect(listingTextProblem('description', 'Call 98450 12345')).toBe(
      'Remove phone numbers, emails and links from the description; buyers reach you through Buy N Build.',
    );
    expect(listingTextProblem('title', 'Mail owner@example.com')).toBe(
      'Remove phone numbers, emails and links from the title; buyers reach you through Buy N Build.',
    );
    expect(listingTextProblem('description', 'See www.example.in')).not.toBeNull();
  });

  test('a listing code, a price and a pincode pass', () => {
    expect(
      listingTextProblem('description', 'Listed as PROP-2026-000001. Vidyanagar, Hubballi 580029. Asking ₹65,00,000.'),
    ).toBeNull();
    expect(listingTextProblem('title', '2 BHK at ₹65,00,000')).toBeNull();
  });
});

describe('uploadListingPhoto', () => {
  afterEach(() => vi.restoreAllMocks());

  test('says a floor plan and a tag in the query, and nothing for a plain photo', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      Response.json({ id: '00000000-0000-4000-8000-000000000001', url: '/p', isCover: false, kind: 'photo', tag: null }, { status: 201 }),
    );
    const file = new File(['a'], 'a.png', { type: 'image/png' });

    await uploadListingPhoto('l 1', file);
    await uploadListingPhoto('l-1', file, { kind: 'photo', tag: 'bedroom' });
    await uploadListingPhoto('l-1', file, { kind: 'floor_plan', tag: null });

    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      '/v1/listings/l%201/photos',
      '/v1/listings/l-1/photos?tag=bedroom',
      '/v1/listings/l-1/photos?kind=floor_plan',
    ]);
  });
});

describe('removeListingPhotoByAdmin', () => {
  afterEach(() => vi.restoreAllMocks());

  test('posts the reason; already removed (409) counts as done, anything else is refused', async () => {
    const fetch = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(new Response(null, { status: 409 }))
      .mockResolvedValueOnce(new Response(null, { status: 404 }));

    await removeListingPhotoByAdmin('l-1', 'p-1', 'Shows a phone number');
    await removeListingPhotoByAdmin('l-1', 'p-1', 'Shows a phone number');
    await expect(removeListingPhotoByAdmin('l-1', 'p-1', 'Shows a phone number')).rejects.toThrow();

    expect(fetch).toHaveBeenCalledWith(
      '/v1/listings/admin/l-1/photos/p-1/remove',
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ reason: 'Shows a phone number' }) }),
    );
  });
});

describe('standards and RERA numbers', () => {
  test('a certificate, an IS code and a RERA number on its own pass', () => {
    for (const text of ['ISO/IEC 17025:2017 lab', 'IS 1786:2008 Fe 550D', 'RERA ID P52100012345']) {
      expect(listingTextProblem('description', text), text).toBeNull();
    }
    expect(listingTextProblem('reraNumber', 'TS RERA P02400001234')).toBeNull();
  });

  test('none of them hides a phone number', () => {
    for (const text of ['IS 456:2000 98450 12345', 'P52100098450 12345', 'rahul at buynbuild.in']) {
      expect(listingTextProblem('description', text), text).not.toBeNull();
    }
    expect(listingTextProblem('reraNumber', 'P04023456789')).not.toBeNull();
  });
});
