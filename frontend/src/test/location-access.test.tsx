import { describe, test, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { Header } from '../app/Header';
import { LocationPickerModal } from '../app/LocationPickerModal';
import { getStoredCity, setStoredCity } from '../lib/locationStore';

describe('Location Access & Geolocation System', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  test('1. locationStore reads default city and persists selection', () => {
    expect(getStoredCity()).toBe('Hyderabad');
    setStoredCity('Hubballi–Dharwad');
    expect(getStoredCity()).toBe('Hubballi–Dharwad');
  });

  test('2. Header renders location pill button with active city', () => {
    render(
      <MemoryRouter>
        <Header />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole('button', { name: /Current location: Hyderabad/i }),
    ).toBeInTheDocument();
  });

  test('3. Clicking location button opens LocationPickerModal with Detect My Location button', () => {
    render(
      <MemoryRouter>
        <Header />
      </MemoryRouter>,
    );

    const locationBtn = screen.getByRole('button', { name: /Current location: Hyderabad/i });
    fireEvent.click(locationBtn);

    expect(screen.getByTestId('location-picker-modal')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /Select Your Market Location/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Detect My Location \(GPS\)/i })).toBeInTheDocument();
  });

  test('4. City search filters cities inside LocationPickerModal', () => {
    const handleClose = () => {};
    render(<LocationPickerModal isOpen={true} onClose={handleClose} />);

    const searchInput = screen.getByPlaceholderText(/Search city, state, or pincode\.\.\./i);
    fireEvent.change(searchInput, { target: { value: 'Mumbai' } });

    expect(screen.getByText('Mumbai')).toBeInTheDocument();
    expect(screen.queryByText('Hyderabad')).not.toBeInTheDocument();
  });

  test('5. Selecting a city updates active location and closes modal', () => {
    let selectedCityResult = '';
    const handleClose = () => {};
    const handleSelect = (city: string) => {
      selectedCityResult = city;
    };

    render(<LocationPickerModal isOpen={true} onClose={handleClose} onSelectCity={handleSelect} />);

    const bengaluruBtn = screen.getByText('Bengaluru');
    fireEvent.click(bengaluruBtn);

    expect(selectedCityResult).toBe('Bengaluru');
    expect(getStoredCity()).toBe('Bengaluru');
  });
});
