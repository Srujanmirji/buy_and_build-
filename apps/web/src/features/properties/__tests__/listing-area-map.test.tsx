import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ListingAreaMap } from '../components/ListingAreaMap';

const loadGoogleMaps = vi.hoisted(() => vi.fn());
const createdMaps = vi.hoisted(() => ({ count: 0 }));

vi.mock('../../../shared/api/google-maps.api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../shared/api/google-maps.api')>();
  return { ...actual, loadGoogleMaps };
});

const PIN = { latitude: 15.432228, longitude: 75.01897, place: 'Vidyagiri' };

afterEach(() => {
  loadGoogleMaps.mockReset();
  createdMaps.count = 0;
  vi.unstubAllEnvs();
});

function fakeMaps() {
  return {
    Map: class {
      constructor() {
        createdMaps.count += 1;
      }
    },
    Marker: class {},
  };
}

describe('listing area map', () => {
  it('shows a still image of the pin and loads no interactive map', () => {
    vi.stubEnv('VITE_GOOGLE_MAPS_API_KEY', 'test-key');
    const { container } = render(<ListingAreaMap {...PIN} />);

    const image = container.querySelector('img');
    expect(image?.getAttribute('src')).toContain('/maps/api/staticmap?');
    expect(image?.getAttribute('src')).toContain('center=15.432228,75.01897');
    expect(image?.getAttribute('src')).toContain('key=test-key');
    expect(image).toHaveAttribute('loading', 'lazy');
    expect(loadGoogleMaps).not.toHaveBeenCalled();
  });

  it('turns into the interactive map when tapped', async () => {
    const user = userEvent.setup();
    vi.stubEnv('VITE_GOOGLE_MAPS_API_KEY', 'test-key');
    loadGoogleMaps.mockResolvedValue(fakeMaps());
    render(<ListingAreaMap {...PIN} />);

    await user.click(screen.getByRole('button', { name: /interactive map of where the property is, in Vidyagiri/ }));

    expect(await screen.findByRole('region', { name: 'Map of where the property is, in Vidyagiri' })).toBeInTheDocument();
    await vi.waitFor(() => expect(createdMaps.count).toBe(1));
  });

  it('is left out when the interactive map will not load', async () => {
    const user = userEvent.setup();
    vi.stubEnv('VITE_GOOGLE_MAPS_API_KEY', 'test-key');
    loadGoogleMaps.mockRejectedValue(new Error('quota'));
    const { container } = render(<ListingAreaMap {...PIN} />);

    await user.click(screen.getByRole('button'));

    await vi.waitFor(() => expect(container).toBeEmptyDOMElement());
  });
});
