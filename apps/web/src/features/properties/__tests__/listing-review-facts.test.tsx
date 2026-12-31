import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import type { PublicListing } from '@buybuild/contracts/types';
import { PublicListingDetail } from '../components/PublicListingDetail';

vi.mock('../../../shared/api/google-maps.api', () => ({
  isMapPickerAvailable: () => false,
  loadGoogleMaps: () => new Promise(() => {}),
  staticMapUrl: () => '',
}));

/** What the review step (PR 6b) puts on the public page, and what it never does. */
const FLAT: PublicListing = {
  id: 'uuid-1',
  listingCode: 'PROP-2026-000001',
  title: '2 BHK in Unkal',
  purpose: 'sale',
  propertyType: 'apartment',
  localityPublic: 'Unkal',
  city: 'Hubballi',
  state: 'Karnataka',
  salePricePaise: 95_00_000_00,
  isVerified: false,
  isAvailable: true,
  publishedAt: '2026-10-01T00:00:00.000Z',
  visitAvailability: { days: 'weekdays', allDay: false, from: '10:00', to: '18:00' },
  legalDocs: { khata: 'a_khata', saleDeed: true, occupancyCertificate: true, allotmentLetter: false },
  shareWithAgents: false,
  listedBy: 'owner',
};

function renderPage(listing: PublicListing) {
  return render(
    <MemoryRouter>
      <PublicListingDetail listing={listing} />
    </MemoryRouter>,
  );
}

describe('the public page after the review step', () => {
  it('shows the visit times and the papers in the owner\'s own words', () => {
    renderPage(FLAT);

    expect(screen.getByText('Weekdays, 10:00–18:00')).toBeInTheDocument();
    expect(screen.getByText('Sale deed, Occupancy certificate')).toBeInTheDocument();
    expect(screen.getByText('Owner says they have')).toBeInTheDocument();
    expect(screen.getByText('A khata (as stated by the owner)')).toBeInTheDocument();
  });

  it('says the owner prefers no agents, near the contact card', () => {
    renderPage(FLAT);
    expect(screen.getByText('Owner prefers no agents.')).toBeInTheDocument();
  });

  it('says nothing about agents when the owner welcomes them, or about papers not given', () => {
    renderPage({ ...FLAT, shareWithAgents: true, legalDocs: undefined, visitAvailability: undefined });
    expect(screen.queryByText('Owner prefers no agents.')).not.toBeInTheDocument();
    expect(screen.queryByText('Owner says they have')).not.toBeInTheDocument();
    expect(screen.queryByText('Visits')).not.toBeInTheDocument();
  });

  it('shows a plot\'s RERA approval as the owner\'s statement', () => {
    renderPage({ ...FLAT, propertyType: 'plot', plotAreaSqft: 1200, reraApproved: true });
    expect(screen.getByText('RERA approved layout')).toBeInTheDocument();
    expect(screen.getByText('Yes (as stated by the owner)')).toBeInTheDocument();
  });

  it('credits an agent\'s papers and RERA statement to the agent, not the owner', () => {
    renderPage({ ...FLAT, listedBy: 'agent', propertyType: 'plot', plotAreaSqft: 1200, reraApproved: false });
    expect(screen.getByText('Agent says they have')).toBeInTheDocument();
    expect(screen.getByText('A khata (as stated by the agent)')).toBeInTheDocument();
    expect(screen.getByText('No (as stated by the agent)')).toBeInTheDocument();
    expect(screen.queryByText(/as stated by the owner|Owner says/)).not.toBeInTheDocument();
  });

  it('never renders the private fields, even if a response carried them', () => {
    const leaked = {
      ...FLAT,
      secondaryPhone: '+919845012345',
      shownBy: 'neighbour',
      isExclusive: true,
    } as PublicListing;
    const { container } = renderPage(leaked);

    expect(container.innerHTML).not.toContain('9845012345');
    expect(container.innerHTML).not.toMatch(/neighbour/i);
    expect(container.innerHTML).not.toMatch(/only on Buy ?N ?Build|exclusive/i);
  });
});
