import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LocationPin } from '../components/LocationPin';

function fakeGeolocation(outcome: { coords: { latitude: number; longitude: number } } | { code: number }) {
  vi.stubGlobal('navigator', {
    ...navigator,
    geolocation: {
      getCurrentPosition: (ok: PositionCallback, fail: PositionErrorCallback) => {
        if ('coords' in outcome) ok(outcome as GeolocationPosition);
        else fail({ code: outcome.code, PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 } as GeolocationPositionError);
      },
    },
  });
}

afterEach(() => vi.unstubAllGlobals());

describe('pinning a property', () => {
  it('hands back the device position', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    fakeGeolocation({ coords: { latitude: 15.45891234, longitude: 75.00784567 } });
    render(<LocationPin point={null} onChange={onChange} />);

    await user.click(screen.getByRole('button', { name: 'Use my current location' }));

    expect(onChange).toHaveBeenCalledWith({ latitude: 15.458912, longitude: 75.007846 });
  });

  it('says the pin is optional when location is refused', async () => {
    const user = userEvent.setup();
    fakeGeolocation({ code: 1 });
    render(<LocationPin point={null} onChange={vi.fn()} />);

    await user.click(screen.getByRole('button', { name: 'Use my current location' }));

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Location access was declined. The pin is optional; you can carry on without it.',
    );
  });

  it('removes a pin', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<LocationPin point={{ latitude: 15.45, longitude: 75.01 }} onChange={onChange} />);

    await user.click(screen.getByRole('button', { name: 'Remove' }));

    expect(onChange).toHaveBeenCalledWith(null);
  });
});
