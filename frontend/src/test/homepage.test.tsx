import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { App } from '../app/App';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { HeroSection } from '../features/home/components/HeroSection';

function SearchDestination() {
  const location = useLocation();
  return (
    <output aria-label="Search destination">
      {location.pathname}
      {location.search}
    </output>
  );
}

describe('Task 04 — Homepage & Discovery Hub', () => {
  it('renders homepage hero section with main headline and search tabs', () => {
    render(<App />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      /Build better.\s*Find faster.\s*Live smarter./,
    );

    const categories = within(screen.getByRole('group', { name: 'Search marketplace' }));
    expect(categories.getByRole('button', { name: 'Materials' })).toBeInTheDocument();
    expect(categories.getByRole('button', { name: 'Properties' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(categories.getByRole('button', { name: 'Services' })).toBeInTheDocument();
  });

  it('renders three marketplace pillars and featured discovery section', () => {
    render(<App />);

    expect(screen.getByRole('heading', { name: 'Explore Our Marketplace' })).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Featured Building Materials' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Featured Properties' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Trusted Local Services' })).toBeInTheDocument();
  });

  it('renders integer paise money values formatted in INR', () => {
    render(<App />);
    // 38000 paise -> ₹380
    expect(screen.getAllByText('₹380')[0]).toBeInTheDocument();
    expect(screen.getByText('₹85,00,000')).toBeInTheDocument();
  });

  it('strictly enforces contact gating: locked contact card renders zero phone number digits in DOM', () => {
    render(<App />);

    expect(screen.getByRole('link', { name: /3 BHK Independent Luxury Villa/ })).toHaveAttribute(
      'href',
      expect.stringContaining('listing=prop-101'),
    );
    expect(screen.queryByText('+91 98450 99887')).not.toBeInTheDocument();
    expect(document.querySelector('a[href^="tel:"]')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Reveal Contact Number' })).not.toBeInTheDocument();
  });

  it.each(['properties', 'materials', 'services'])(
    'submits %s search with encoded keywords and city in URL state',
    (marketplace) => {
      localStorage.setItem('buybuild_selected_city', 'Hubballi–Dharwad');
      render(
        <MemoryRouter>
          <Routes>
            <Route path="/" element={<HeroSection />} />
            <Route path="/:marketplace" element={<SearchDestination />} />
          </Routes>
        </MemoryRouter>,
      );
      const categories = within(screen.getByRole('group', { name: 'Search marketplace' }));
      fireEvent.click(categories.getByRole('button', { name: new RegExp(marketplace, 'i') }));
      fireEvent.change(screen.getByLabelText(`Search ${marketplace}`), {
        target: { value: '  steel & stone  ' },
      });
      fireEvent.change(screen.getByLabelText('City'), { target: { value: 'Bengaluru' } });
      fireEvent.submit(screen.getByRole('search'));
      const destination = screen.getByLabelText('Search destination').textContent || '';
      const url = new URL(destination, 'http://localhost');
      expect(url.pathname).toBe(`/${marketplace}`);
      expect(url.searchParams.get('search')).toBe('steel & stone');
      expect(url.searchParams.get('city')).toBe(marketplace === 'materials' ? null : 'Bengaluru');
      expect(localStorage.getItem('buybuild_selected_city')).toBe('Bengaluru');
      localStorage.removeItem('buybuild_selected_city');
    },
  );

  it('verifies document title is updated on homepage mount', () => {
    render(<App />);
    expect(document.title).toBe("Buy N Build — India's 3-in-1 Marketplace");
  });

  it('executes zero fetch calls during homepage rendering', () => {
    const fetchSpy = vi.spyOn(window, 'fetch');
    render(<App />);
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
});
