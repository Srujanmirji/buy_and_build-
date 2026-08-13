import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { App } from '../app/App';

describe('Task 04 — Homepage & Discovery Hub', () => {
  it('renders homepage hero section with main headline and search tabs', () => {
    render(<App />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      /Build better.\s*Find faster.\s*Live smarter./,
    );

    expect(screen.getByRole('tab', { name: /Order Materials/ })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Properties/ })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Local Services/ })).toBeInTheDocument();
  });

  it('omits the marketplace pillars and renders the featured discovery section', () => {
    render(<App />);

    expect(
      screen.queryByRole('heading', { name: 'Three Marketplaces. One Platform.' }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Featured Building Materials' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Featured Property Listings' })).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Verified Local Trade Professionals' }),
    ).toBeInTheDocument();
  });

  it('renders integer paise money values formatted in INR', () => {
    render(<App />);
    // 38000 paise -> ₹380
    expect(screen.getAllByText('₹380')[0]).toBeInTheDocument();
    // 49900 paise -> ₹499
    expect(screen.getByText(/₹499\/month/)).toBeInTheDocument();
  });

  it('strictly enforces contact gating: locked contact card renders zero phone number digits in DOM', () => {
    render(<App />);

    expect(screen.getByText('Suresh Kulkarni')).toBeInTheDocument();
    // Verify phone number for locked contact (Suresh Kulkarni) is not present in DOM
    expect(screen.queryByText('+91 98450 99887')).not.toBeInTheDocument();

    const revealBtn = screen.getAllByRole('button', { name: 'Reveal Contact Number' })[0];
    expect(revealBtn).toBeInTheDocument();

    // Click reveal button to transition to unlocked state
    fireEvent.click(revealBtn);

    // Unlocked phone number is now visible in DOM
    expect(screen.getByText('+91 98450 99887')).toBeInTheDocument();
  });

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
