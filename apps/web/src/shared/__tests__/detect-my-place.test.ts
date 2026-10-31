import { afterEach, describe, expect, test, vi } from 'vitest';
import * as geo from '../api/geo.api';

/**
 * "Detect my location" fails in three different ways, and each needs a
 * different next step from the person — so each gets its own message.
 */
const PERMISSION_DENIED = 1;
const POSITION_UNAVAILABLE = 2;
const TIMEOUT = 3;

function failWith(code: number) {
  const getCurrentPosition = vi.fn((_ok: PositionCallback, fail?: PositionErrorCallback | null, _options?: PositionOptions) =>
    fail?.({ code, message: '', PERMISSION_DENIED, POSITION_UNAVAILABLE, TIMEOUT } as GeolocationPositionError),
  );
  Object.defineProperty(navigator, 'geolocation', { value: { getCurrentPosition }, configurable: true });
  return getCurrentPosition;
}

afterEach(() => vi.restoreAllMocks());

describe('detecting where the user is', () => {
  test('a refusal says so', async () => {
    failWith(PERMISSION_DENIED);
    await expect(geo.detectMyPlace()).rejects.toThrow(/declined/i);
  });

  test('a device that cannot find itself points at Location Services', async () => {
    failWith(POSITION_UNAVAILABLE);
    await expect(geo.detectMyPlace()).rejects.toThrow(/Location Services/);
  });

  test('a slow fix says it took too long and offers another try', async () => {
    failWith(TIMEOUT);
    await expect(geo.detectMyPlace()).rejects.toThrow(/took too long/i);
  });

  // A desktop finds itself over Wi-Fi, and the first fix can take well over ten seconds.
  test('waits long enough for a desktop to find itself', async () => {
    const getCurrentPosition = failWith(TIMEOUT);
    await geo.detectMyPlace().catch(() => undefined);

    expect(getCurrentPosition.mock.calls[0]?.[2]?.timeout).toBeGreaterThanOrEqual(20_000);
  });
});
