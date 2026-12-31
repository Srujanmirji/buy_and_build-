import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LocationPin } from '../components/LocationPin';

const mapsAvailable = vi.hoisted(() => ({ value: false }));
const movePin = vi.hoisted(() => ({ current: () => {} }));

vi.mock('../api/google-maps.api', () => ({
  INDIA_CENTER: { lat: 22.5, lng: 79 },
  isMapPickerAvailable: () => mapsAvailable.value,
  geocode: async () => ({ lat: 15.4589, lng: 75.0078 }),
  // A map whose centre is wherever the poster dragged it to.
  loadGoogleMaps: async () => ({
    Map: class {
      getCenter() {
        return { lat: () => 15.45891234, lng: () => 75.00784567 };
      }
      panTo() {}
      setZoom() {}
      addListener() {}
    },
    // A pin that reports being dropped a little north-east of where it was.
    Marker: class {
      addListener(event: string, handler: (event: unknown) => void) {
        if (event === 'dragend') movePin.current = () => handler({ latLng: { lat: () => 15.46123456, lng: () => 75.01234567 } });
      }
      getPosition() {
        return null;
      }
      setPosition() {}
      setMap() {}
    },
  }),
}));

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

afterEach(() => {
  vi.unstubAllGlobals();
  mapsAvailable.value = false;
});

describe('pinning on the map', () => {
  it('saves the point under the centre pin', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    mapsAvailable.value = true;
    render(<LocationPin point={null} onChange={onChange} near="Vidyagiri, Dharwad" />);

    await user.click(screen.getByRole('button', { name: 'Pin on map' }));
    const confirm = await screen.findByRole('button', { name: 'Confirm location' });
    await vi.waitFor(() => expect(confirm).toBeEnabled());
    await user.click(confirm);

    expect(onChange).toHaveBeenCalledWith({ latitude: 15.458912, longitude: 75.007846 });
  });

  it('shows a small map once pinned, where dragging the pin moves it', async () => {
    const onChange = vi.fn();
    mapsAvailable.value = true;
    render(<LocationPin point={{ latitude: 15.45, longitude: 75.01 }} onChange={onChange} />);

    expect(screen.getByRole('region', { name: /Map of the pinned location/ })).toBeInTheDocument();
    await vi.waitFor(() => {
      movePin.current();
      expect(onChange).toHaveBeenCalledWith({ latitude: 15.461235, longitude: 75.012346 });
    });
  });

  it('is not offered without a Maps key', () => {
    render(<LocationPin point={null} onChange={vi.fn()} />);

    expect(screen.queryByRole('button', { name: 'Pin on map' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Use my current location' })).toBeInTheDocument();
  });
});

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

    expect(await screen.findByRole('alert')).toHaveTextContent(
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
