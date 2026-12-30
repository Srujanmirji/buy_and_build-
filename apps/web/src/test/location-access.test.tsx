import { describe, test, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { Header } from '../app/layouts/Header';
import { LocationPickerModal } from '../shared/components/LocationPickerModal';
import { DEFAULT_PLACE, getStoredPlace, placeLabel, setStoredPlace } from '../shared/stores/location.store';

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

const NOIDA = {
  pincode: '201301',
  district: 'Gautam Buddha Nagar',
  city: 'Noida',
  state: 'Uttar Pradesh',
  latitude: 28.58,
  longitude: 77.32,
  isDeliverable: true,
};

const PUNE = {
  pincode: '411001',
  district: 'Pune',
  state: 'Maharashtra',
  latitude: 18.52,
  longitude: 73.87,
  isDeliverable: true,
  label: 'Pune, Maharashtra',
};

async function pickByName(name: string) {
  fireEvent.change(screen.getByPlaceholderText(/area or 6-digit pincode/i), {
    target: { value: name },
  });
  fireEvent.click(await screen.findByText(`${name}, Maharashtra`));
}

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

  test('2b. the header names the city people know, and an older saved place still loads', () => {
    localStorage.setItem(
      'buybuild_location_v2',
      JSON.stringify({ pincode: '580020', district: 'Dharwad', state: 'Karnataka' }),
    );
    expect(placeLabel(getStoredPlace())).toBe('Dharwad');

    setStoredPlace(NOIDA);
    expect(getStoredPlace()).toMatchObject({ city: 'Noida', district: 'Gautam Buddha Nagar' });
    render(
      <MemoryRouter>
        <Header />
      </MemoryRouter>,
    );
    expect(screen.getByRole('button', { name: /Current location/i })).toHaveTextContent('Noida');
    expect(screen.queryByText(/Gautam Buddha/)).not.toBeInTheDocument();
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
    fireEvent.change(screen.getByPlaceholderText(/area or 6-digit pincode/i), {
      target: { value: 'Belagavi' },
    });

    expect(await screen.findByText('Belagavi, Karnataka')).toBeInTheDocument();
    expect(vi.mocked(suggestPlaces)).toHaveBeenCalledWith('Belagavi', expect.any(AbortSignal));
  });

  test('5. a city picked by name asks for the pincode in it, and stores that place', async () => {
    // Shops name the pincodes they serve. One pincode standing in for a whole
    // city hid every shop in the rest of it.
    const { suggestPlaces, lookupPincode } = await import('../shared/api/geo.api');
    vi.mocked(suggestPlaces).mockResolvedValue([PUNE]);
    vi.mocked(lookupPincode).mockResolvedValue({ ...PUNE, pincode: '411045', localities: ['Baner'] });
    let closed = false;
    render(<LocationPickerModal isOpen onClose={() => { closed = true; }} />);
    await pickByName('Pune');

    const field = await screen.findByLabelText('Your pincode in Pune, Maharashtra');
    expect(field).toHaveFocus();
    expect(closed).toBe(false);
    expect(getStoredPlace().pincode).toBe(DEFAULT_PLACE.pincode);

    fireEvent.change(field, { target: { value: '4110' } });
    fireEvent.click(screen.getByRole('button', { name: 'Use this pincode' }));
    expect(await screen.findByText('A pincode is six digits.')).toBeInTheDocument();

    fireEvent.change(field, { target: { value: '411045' } });
    fireEvent.click(screen.getByRole('button', { name: 'Use this pincode' }));
    await waitFor(() => expect(getStoredPlace().pincode).toBe('411045'));
    expect(closed).toBe(true);
  });

  test('5b. the pincode can be skipped, which keeps the city’s main one', async () => {
    const { suggestPlaces } = await import('../shared/api/geo.api');
    vi.mocked(suggestPlaces).mockResolvedValue([PUNE]);
    let closed = false;
    render(<LocationPickerModal isOpen onClose={() => { closed = true; }} />);
    await pickByName('Pune');

    fireEvent.click(await screen.findByRole('button', { name: 'Skip and use 411001' }));

    expect(getStoredPlace().pincode).toBe('411001');
    expect(closed).toBe(true);
  });

  test('5c. a pincode nobody knows says so and changes nothing', async () => {
    const { suggestPlaces, lookupPincode } = await import('../shared/api/geo.api');
    vi.mocked(suggestPlaces).mockResolvedValue([PUNE]);
    vi.mocked(lookupPincode).mockRejectedValue(new Error('We do not recognise that pincode'));
    render(<LocationPickerModal isOpen onClose={() => {}} />);
    await pickByName('Pune');

    fireEvent.change(await screen.findByLabelText('Your pincode in Pune, Maharashtra'), {
      target: { value: '999999' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Use this pincode' }));

    expect(await screen.findByText('We do not recognise that pincode')).toBeInTheDocument();
    expect(getStoredPlace().pincode).toBe(DEFAULT_PLACE.pincode);
  });

  test('5d. choosing a typed pincode stores it and closes the modal', async () => {
    const { suggestPlaces } = await import('../shared/api/geo.api');
    vi.mocked(suggestPlaces).mockResolvedValue([
      { ...BELAGAVI, label: '590001 — Belagavi, Karnataka' },
    ]);
    let closed = false;

    render(<LocationPickerModal isOpen onClose={() => { closed = true; }} />);
    fireEvent.change(screen.getByPlaceholderText(/area or 6-digit pincode/i), {
      target: { value: '590001' },
    });
    fireEvent.click(await screen.findByText('590001 — Belagavi, Karnataka'));

    expect(getStoredPlace().pincode).toBe('590001');
    expect(closed).toBe(true);
  });

  test('5e. a page choosing a city to search takes the named city, with no pincode step', async () => {
    const { suggestPlaces } = await import('../shared/api/geo.api');
    vi.mocked(suggestPlaces).mockResolvedValue([PUNE]);
    const onSelectCity = vi.fn();
    const onClose = vi.fn();
    render(<LocationPickerModal isOpen onClose={onClose} onSelectCity={onSelectCity} />);
    await pickByName('Pune');

    expect(screen.queryByLabelText(/your pincode/i)).not.toBeInTheDocument();
    expect(onSelectCity).toHaveBeenCalledWith('Pune');
    expect(getStoredPlace().pincode).toBe('411001');
    expect(onClose).toHaveBeenCalled();
  });

  test('5f. the picked name is what a page searches and what the pincode is looked up in', async () => {
    const { suggestPlaces, lookupPincode } = await import('../shared/api/geo.api');
    vi.mocked(suggestPlaces).mockResolvedValue([{ ...NOIDA, label: 'Noida, Uttar Pradesh' }]);
    const search = { target: { value: 'Noida' } };
    const onSelectCity = vi.fn();
    const { unmount } = render(<LocationPickerModal isOpen onClose={() => {}} onSelectCity={onSelectCity} />);
    fireEvent.change(screen.getByPlaceholderText(/area or 6-digit pincode/i), search);
    fireEvent.click(await screen.findByText('Noida, Uttar Pradesh'));
    expect(onSelectCity).toHaveBeenCalledWith('Noida');
    unmount();

    vi.mocked(lookupPincode).mockResolvedValue({ ...NOIDA, pincode: '201304', localities: [] });
    render(<LocationPickerModal isOpen onClose={() => {}} />);
    fireEvent.change(screen.getByPlaceholderText(/area or 6-digit pincode/i), search);
    fireEvent.click(await screen.findByText('Noida, Uttar Pradesh'));
    fireEvent.change(await screen.findByLabelText(/Your pincode in Noida/), { target: { value: '201304' } });
    fireEvent.click(screen.getByRole('button', { name: 'Use this pincode' }));
    await waitFor(() => expect(getStoredPlace().pincode).toBe('201304'));
    expect(lookupPincode).toHaveBeenCalledWith('201304', 'Noida');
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
