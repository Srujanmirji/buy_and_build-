import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NearbyPlaces, distanceLabel, metresBetween } from '../components/NearbyPlaces';

const searchNearby = vi.hoisted(() => vi.fn());
const loadFails = vi.hoisted(() => ({ value: false }));

vi.mock('../../../shared/api/google-maps.api', () => ({
  loadGoogleMaps: async () => {
    if (loadFails.value) throw new Error('Places API not enabled');
    return {
      importLibrary: async () => ({ Place: { searchNearby }, SearchNearbyRankPreference: { DISTANCE: 'DISTANCE' } }),
    };
  },
}));

const PIN = { latitude: 15.432228, longitude: 75.01897 };

function place(id: string, name: string, lat: number, lng: number) {
  return { id, displayName: name, location: { toJSON: () => ({ lat, lng }) } };
}

afterEach(() => {
  searchNearby.mockReset();
  loadFails.value = false;
});

describe('distances', () => {
  it('measures a straight line in metres', () => {
    // 0.01° of latitude is about 1.11 km anywhere.
    expect(Math.round(metresBetween({ lat: 15.43, lng: 75.01 }, { lat: 15.44, lng: 75.01 }))).toBe(1112);
  });

  it('reads metres under a kilometre and kilometres above', () => {
    expect(distanceLabel(347)).toBe('350 m');
    expect(distanceLabel(1234)).toBe('1.2 km');
  });
});

describe('nearby places', () => {
  it('asks Google for nothing until a kind of place is picked', async () => {
    render(<NearbyPlaces {...PIN} />);

    expect(screen.getByText('Pick a kind of place to see what is nearby.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Schools' })).toHaveAttribute('aria-pressed', 'false');
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(searchNearby).not.toHaveBeenCalled();
  });

  it('lists the nearest schools first, with how far each is', async () => {
    const user = userEvent.setup();
    searchNearby.mockResolvedValue({
      places: [place('a', 'Vidyagiri Public School', 15.4351, 75.01897), place('b', 'KLE School', 15.4422, 75.01897)],
    });
    render(<NearbyPlaces {...PIN} />);
    await user.click(screen.getByRole('button', { name: 'Schools' }));

    const list = await screen.findByRole('list', { name: 'Schools near the property' });
    const rows = within(list).getAllByRole('listitem');
    expect(rows[0]).toHaveTextContent('Vidyagiri Public School');
    expect(rows[0]).toHaveTextContent('320 m');
    expect(rows[1]).toHaveTextContent('1.1 km');
    expect(searchNearby).toHaveBeenCalledWith(
      expect.objectContaining({ includedPrimaryTypes: ['school', 'primary_school', 'secondary_school'], maxResultCount: 5 }),
    );
  });

  it('asks for another kind of place when picked, and says when there are none', async () => {
    const user = userEvent.setup();
    searchNearby.mockResolvedValueOnce({ places: [] }).mockResolvedValueOnce({ places: [] });
    render(<NearbyPlaces {...PIN} />);
    await user.click(screen.getByRole('button', { name: 'Schools' }));
    await screen.findByText('No schools found within 3 km.');

    await user.click(screen.getByRole('button', { name: 'Hospitals & clinics' }));

    expect(screen.getByRole('button', { name: 'Hospitals & clinics' })).toHaveAttribute('aria-pressed', 'true');
    expect(await screen.findByText('No hospitals & clinics found within 3 km.')).toBeInTheDocument();
    expect(searchNearby).toHaveBeenLastCalledWith(expect.objectContaining({ includedPrimaryTypes: ['hospital'] }));
  });

  it('asks once per kind of place, however often it is picked', async () => {
    const user = userEvent.setup();
    searchNearby.mockResolvedValue({ places: [] });
    render(<NearbyPlaces {...PIN} />);

    await user.click(screen.getByRole('button', { name: 'Schools' }));
    await screen.findByText('No schools found within 3 km.');
    await user.click(screen.getByRole('button', { name: 'ATMs' }));
    await screen.findByText('No atms found within 3 km.');
    await user.click(screen.getByRole('button', { name: 'Schools' }));

    expect(searchNearby).toHaveBeenCalledTimes(2);
  });

  it('is left out when Google Places will not answer', async () => {
    const user = userEvent.setup();
    loadFails.value = true;
    const { container } = render(<NearbyPlaces {...PIN} />);
    await user.click(screen.getByRole('button', { name: 'Schools' }));

    await vi.waitFor(() => expect(container).toBeEmptyDOMElement());
  });
});
