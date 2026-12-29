import { afterEach, describe, expect, test, vi } from 'vitest';
import { uploadListingVideo } from '../shared/api/listings.api';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const UPLOAD_ID = '11111111-1111-4111-8111-111111111111';
const started = () => json({ uploadId: UPLOAD_ID, pieceBytes: 4 }, 201);
const finished = () =>
  json({ id: UPLOAD_ID, url: `/v1/listings/videos/${UPLOAD_ID}`, contentType: 'video/mp4' });
const file = new File(['12345678'], 'tour.mp4', { type: 'video/mp4' });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('video upload pieces', () => {
  test('sends a dropped piece again, and takes "already there" as arrived', async () => {
    vi.useFakeTimers();
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(started())
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(
        json(
          { type: 'about:blank', title: 'Conflict', status: 409, code: 'PIECE_OUT_OF_ORDER' },
          409,
        ),
      )
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(finished());
    vi.stubGlobal('fetch', fetch);
    const shares: number[] = [];

    const uploaded = uploadListingVideo('a', file, (share) => shares.push(share));
    await vi.runAllTimersAsync();

    await expect(uploaded).resolves.toMatchObject({ id: UPLOAD_ID });
    expect(shares).toEqual([0.5, 1]);
    expect(fetch).toHaveBeenCalledTimes(5);
  });

  test('gives up after three tries', async () => {
    vi.useFakeTimers();
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(started())
      .mockRejectedValue(new TypeError('gone'));
    vi.stubGlobal('fetch', fetch);

    const uploaded = expect(uploadListingVideo('a', file, () => undefined)).rejects.toThrow(
      TypeError,
    );
    await vi.runAllTimersAsync();

    await uploaded;
    expect(fetch).toHaveBeenCalledTimes(4);
  });

  test('once the last piece is in, a cancel no longer stops the finish', async () => {
    const controller = new AbortController();
    const piece = () => new Response(null, { status: 204 });
    const answers = [started(), piece(), piece(), finished()];
    const fetch = vi.fn<typeof globalThis.fetch>().mockImplementation(async () => answers.shift()!);
    vi.stubGlobal('fetch', fetch);
    const cancelWhenSent = (share: number) => {
      if (share === 1) controller.abort();
    };

    await expect(
      uploadListingVideo('a', file, cancelWhenSent, 'video', controller.signal),
    ).resolves.toMatchObject({ id: UPLOAD_ID });
    expect(fetch.mock.calls[3]?.[1]?.signal?.aborted).toBeFalsy();
  });

  test('a cancelled upload is not sent again', async () => {
    const controller = new AbortController();
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(started())
      .mockImplementationOnce(() => {
        controller.abort();
        return Promise.reject(new DOMException('cancelled', 'AbortError'));
      });
    vi.stubGlobal('fetch', fetch);

    await expect(
      uploadListingVideo('a', file, () => undefined, 'video', controller.signal),
    ).rejects.toThrow();
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});
