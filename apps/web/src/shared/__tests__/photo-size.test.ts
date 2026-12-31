import { describe, expect, it } from 'vitest';
import { photoAt, photoSrcSet } from '../lib/photo-size';

const PHOTO = '/v1/listings/photos/f9f85110-c321-4141-aa7a-0d4d9adc2035';

describe('photoAt', () => {
  it('asks the API for a listing photo at a width', () => {
    expect(photoAt(PHOTO, 480)).toBe(`${PHOTO}?w=480`);
    expect(photoAt(PHOTO, 1600)).toBe(`${PHOTO}?w=1600`);
  });

  it('asks for project and portfolio pictures at a width too', () => {
    const id = 'f9f85110-c321-4141-aa7a-0d4d9adc2035';
    for (const url of [`/v1/projects/media/${id}`, `/v1/services/portfolio/${id}/image/${id}.jpg`]) {
      expect(photoAt(url, 480)).toBe(`${url}?w=480`);
    }
  });

  it('leaves every other image alone', () => {
    expect(photoAt('/images/sample-flat.jpg', 480)).toBe('/images/sample-flat.jpg');
    expect(photoAt('https://images.example.com/a.jpg', 480)).toBe('https://images.example.com/a.jpg');
    expect(photoAt('blob:http://localhost/123', 480)).toBe('blob:http://localhost/123');
    expect(photoAt(undefined, 480)).toBeUndefined();
  });
});

describe('photoSrcSet', () => {
  it('offers both sizes of a catalogue photo, and nothing for a product without one', () => {
    const url = PHOTO.replace('listings', 'catalogue');
    expect(photoSrcSet(url)).toBe(`${url}?w=480 480w, ${url}?w=1600 1600w`);
    expect(photoSrcSet(null)).toBeUndefined();
    expect(photoSrcSet('/categories/cement.webp')).toBeUndefined();
  });
});
