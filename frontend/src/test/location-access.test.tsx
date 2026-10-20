import { describe, test, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { Header } from '../app/layouts/Header';
import { LocationPickerModal } from '../shared/components/LocationPickerModal';
import { DEFAULT_PLACE, getStoredPlace, setStoredPlace } from '../shared/stores/location.store';

/**
 * Location used to mean one of five hard-coded city names. It is now a real
 * place resolved from the server's 19,586 pincodes, so these check that a
 * search reaches the server and that a refused GPS prompt changes nothing.
 */
vi.mock('../shared/api/geo.api', () => ({
  suggestPlaces: vi.fn(),
  detectMyPlace: vi.fn(),
  lookupPincode: vi.fn(),
  findNearestPlace: vi.fn(),
}));

const BELAGAVI = {
  pincode: '590001',
  district: 'Belagavi',
  state: 'Karnataka',
  latitude: 15.85,
  longitude: 74.5,
  isDeliverable: true,
};

describe('Location Access & Geolocation System', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  test('1. the store falls back to a default and persists a selection', () => {
    expect(getStoredPlace().district).toBe(DEFAULT_PLACE.district);

    setStoredPlace(BELAGAVI);

    expect(getStoredPlace().pincode).toBe('590001');
    expect(getStoredPlace().district).toBe('Belagavi');
  });

  test('2. a tampered stored place falls back instead of rendering nonsense', () => {
    // localStorage is user-writable, so this is untrusted input.
    localStorage.setItem('buybuild_location_v2', '{"pincode":"nope"}');

    expect(getStoredPlace().pincode).toBe(DEFAULT_PLACE.pincode);
  });

  test('3. the header shows the active location and opens the picker', () => {
    render(
      <MemoryRouter>
        <Header />
      </MemoryRouter>,
    );

    const pill = screen.getByRole('button', { name: /Current location/i });
    fireEvent.click(pill);

    expect(screen.getByTestId('location-picker-modal')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Detect My Location \(GPS\)/i })).toBeInTheDocument();
  });

  test('4. searching asks the server, so anywhere in India can be found', async () => {
    // The failure this guards: a search that only ever matched five cities.
    const { suggestPlaces } = await import('../shared/api/geo.api');
    vi.mocked(suggestPlaces).mockResolvedValue([{ ...BELAGAVI, label: 'Belagavi, Karnataka' }]);

    render(<LocationPickerModal isOpen onClose={() => {}} />);
    fireEvent.change(screen.getByPlaceholderText(/district or 6-digit pincode/i), {
      target: { value: 'Belagavi' },
    });

    expect(await screen.findByText('Belagavi')).toBeInTheDocument();
    expect(vi.mocked(suggestPlaces)).toHaveBeenCalledWith('Belagavi');
  });

  test('5. choosing a place stores it and closes the modal', async () => {
    const { suggestPlaces } = await import('../shared/api/geo.api');
    vi.mocked(suggestPlaces).mockResolvedValue([{ ...BELAGAVI, label: 'Belagavi, Karnataka' }]);
    let closed = false;

    render(<LocationPickerModal isOpen onClose={() => { closed = true; }} />);
    fireEvent.change(screen.getByPlaceholderText(/district or 6-digit pincode/i), {
      target: { value: 'Belagavi' },
    });
    fireEvent.click(await screen.findByText('Belagavi'));

    expect(getStoredPlace().pincode).toBe('590001');
    expect(closed).toBe(true);
  });

  test('6. detecting location stores the place the server resolved', async () => {
    const { detectMyPlace } = await import('../shared/api/geo.api');
    vi.mocked(detectMyPlace).mockResolvedValue(BELAGAVI);

    render(<LocationPickerModal isOpen onClose={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /Detect My Location \(GPS\)/i }));

    await waitFor(() => expect(getStoredPlace().pincode).toBe('590001'));
  });

  test('7. declining the GPS prompt leaves the location alone', async () => {
    // The bug this guards was real: refusing permission used to resolve with
    // 'Hubballi–Dharwad' and store it, silently moving the user 500km.
    const { detectMyPlace } = await import('../shared/api/geo.api');
    vi.mocked(detectMyPlace).mockRejectedValue(
      new Error('Location access was declined. Enter a pincode instead.'),
    );
    setStoredPlace(BELAGAVI);

    render(<LocationPickerModal isOpen onClose={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /Detect My Location \(GPS\)/i }));

    expect(await screen.findByText(/declined/i)).toBeInTheDocument();
    expect(getStoredPlace().pincode).toBe('590001');
  });
});
