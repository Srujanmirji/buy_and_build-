import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { PublicListing } from '@buybuild/contracts/types';
import { toListingRequest, type ListingFields } from '@buybuild/utils/listing-form/listing-request';
import { EMPTY_DRAFT, stepErrors, toFields, type OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';
import { listingFacts } from '../listing-facts';
import { DetailsStep } from '../components/post/DetailsStep';
import { createDraft } from '../../agent/agent-drafts.store';
import { needsRera, toSubmitRequest } from '../../agent/listing-submission';
import type { AgentPropertyListing } from '../../agent/types';

/** R1: an under-construction sale names its project's RERA registration number. */

const SALE: ListingFields = {
  purpose: 'sale',
  propertyType: 'apartment',
  relationship: 'owner',
  title: '3 BHK in Unkal',
  localityPublic: 'Unkal',
  city: 'Hubballi',
  state: 'Karnataka',
  salePricePaise: 60_00_000_00,
};

describe('the shared request builder', () => {
  it('sends the number only for an under-construction sale', () => {
    const rera = 'PRM/KA/RERA/1251';
    expect(toListingRequest({ ...SALE, possession: 'under_construction', reraNumber: rera }).reraNumber).toBe(rera);
    expect(toListingRequest({ ...SALE, possession: 'ready', reraNumber: rera }).reraNumber).toBeUndefined();
    expect(toListingRequest({ ...SALE, reraNumber: rera }).reraNumber).toBeUndefined();
    expect(
      toListingRequest({ ...SALE, purpose: 'rent', monthlyRentPaise: 18_000_00, possession: 'under_construction', reraNumber: rera })
        .reraNumber,
    ).toBeUndefined();
  });

  it('trims it, and sends nothing for a blank one', () => {
    expect(toListingRequest({ ...SALE, possession: 'under_construction', reraNumber: '  PRM/1  ' }).reraNumber).toBe('PRM/1');
    expect(toListingRequest({ ...SALE, possession: 'under_construction', reraNumber: '   ' }).reraNumber).toBeUndefined();
  });
});

const OWNER_SALE: OwnerListingDraft = {
  ...EMPTY_DRAFT,
  role: 'owner',
  purpose: 'sale',
  category: 'residential',
  propertyType: 'apartment',
  bedrooms: '3',
  area: '1450',
};

describe('the owner form', () => {
  it('asks for the number only when the sale is under construction', () => {
    expect(stepErrors('details', { ...OWNER_SALE, possession: 'under_construction' }).reraNumber).toMatch(/RERA/);
    expect(stepErrors('details', { ...OWNER_SALE, possession: 'under_construction', reraNumber: '  ' }).reraNumber).toMatch(/RERA/);
    expect(stepErrors('details', { ...OWNER_SALE, possession: 'under_construction', reraNumber: 'PRM/1' }).reraNumber).toBeUndefined();
    expect(stepErrors('details', { ...OWNER_SALE, possession: 'ready' }).reraNumber).toBeUndefined();
    expect(stepErrors('details', OWNER_SALE).reraNumber).toBeUndefined();
  });

  it('never asks a rental, even when "Under construction" was picked before switching to rent', () => {
    const switched = { ...OWNER_SALE, purpose: 'rent' as const, price: '15,000', possession: 'under_construction' as const };
    expect(stepErrors('details', switched).reraNumber).toBeUndefined();
  });

  it('refuses a number over 60 characters', () => {
    const long = { ...OWNER_SALE, possession: 'under_construction' as const, reraNumber: 'A'.repeat(61) };
    expect(stepErrors('details', long).reraNumber).toMatch(/60/);
  });

  it('sends what the owner typed', () => {
    const request = toListingRequest(toFields({ ...OWNER_SALE, possession: 'under_construction', reraNumber: 'PRM/1' }));
    expect(request).toMatchObject({ possessionStatus: 'under_construction', reraNumber: 'PRM/1' });
  });

  it('shows the field only after "Under construction" is chosen', () => {
    const update = vi.fn();
    const { rerender } = render(<DetailsStep draft={{ ...OWNER_SALE, possession: 'ready' }} errors={{}} update={update} />);
    expect(screen.queryByLabelText(/RERA registration number/)).not.toBeInTheDocument();

    rerender(
      <DetailsStep
        draft={{ ...OWNER_SALE, possession: 'under_construction' }}
        errors={{ reraNumber: 'Enter the RERA registration number.' }}
        update={update}
      />,
    );
    const field = screen.getByLabelText(/RERA registration number/);
    expect(field).toHaveAttribute('aria-invalid', 'true');
  });
});

function agentSale(status?: AgentPropertyListing['basicDetails']['constructionStatus'], reraNumber?: string) {
  const blank = createDraft('sale');
  return {
    ...blank,
    basicDetails: { ...blank.basicDetails, title: '3 BHK', constructionStatus: status, reraNumber },
    authorization: { ...blank.authorization, relationship: 'authorized_agent' },
  } as AgentPropertyListing;
}

describe('the agent form', () => {
  it('needs the number for under construction and upcoming, not for ready or unsaid', () => {
    expect(needsRera(agentSale('under_construction'))).toBe(true);
    expect(needsRera(agentSale('upcoming'))).toBe(true);
    expect(needsRera(agentSale('ready'))).toBe(false);
    expect(needsRera(agentSale())).toBe(false);
    expect(needsRera({ ...agentSale('under_construction'), purpose: 'rent' })).toBe(false);
  });

  it('sends it', () => {
    expect(toSubmitRequest(agentSale('upcoming', 'PRM/9')).reraNumber).toBe('PRM/9');
    expect(toSubmitRequest(agentSale('ready', 'PRM/9')).reraNumber).toBeUndefined();
  });
});

describe('the listing page', () => {
  const BASE: PublicListing = {
    id: 'uuid-1',
    listingCode: 'PROP-2026-000001',
    title: '3 BHK in Unkal',
    purpose: 'sale',
    propertyType: 'apartment',
    localityPublic: 'Unkal',
    city: 'Hubballi',
    state: 'Karnataka',
    isVerified: false,
    isAvailable: true,
    publishedAt: '2026-10-01T00:00:00.000Z',
  };

  it('shows a RERA row after Possession only when there is a number', () => {
    const facts = listingFacts({ ...BASE, possessionStatus: 'under_construction', reraNumber: 'PRM/KA/RERA/1251' });
    const labels = facts.map((fact) => fact.label);
    expect(labels.indexOf('RERA')).toBe(labels.indexOf('Possession') + 1);
    expect(facts.find((fact) => fact.label === 'RERA')?.value).toBe('PRM/KA/RERA/1251');
    expect(listingFacts({ ...BASE, possessionStatus: 'ready', reraNumber: null }).map((fact) => fact.label)).not.toContain('RERA');
  });
});
