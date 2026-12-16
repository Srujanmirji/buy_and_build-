import { beforeEach, describe, expect, test } from 'vitest';
import type { OwnedListing, PublicListing } from '@buybuild/contracts/types';
import { toListingRequest } from '@buybuild/utils/listing-form/listing-request';
import { fromOwnedListing, toDraftPatch } from '@buybuild/utils/listing-form/post-draft';
import { EMPTY_DRAFT, stepErrors, toFields, type OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';
import { loadDraft, saveDraft } from '../post-draft-storage';
import { visitLabel } from '@buybuild/utils/listing-form/post-review';

/** The review step (onboarding PR 6b): what it checks, sends and reads back. */
const FLAT: OwnerListingDraft = {
  ...EMPTY_DRAFT,
  role: 'owner',
  purpose: 'sale',
  propertyType: 'apartment',
  pincode: '580029',
  city: 'Dharwad',
  state: 'Karnataka',
  locality: 'Vidyanagar',
  price: '6500000',
  bedrooms: '2',
  area: '1100',
  title: '2 BHK flat for sale in Vidyanagar',
};

const send = (draft: OwnerListingDraft) => toListingRequest(toFields(draft));

describe('what the review step checks', () => {
  test('nothing on it is required', () => {
    expect(stepErrors('review', FLAT)).toEqual({});
  });

  test('visit times come as a pair, in order, unless any time of day', () => {
    const visits = { ...FLAT, visitDays: 'weekdays' as const, visitAllDay: false };
    expect(stepErrors('review', { ...visits, visitFrom: '10:00' })).toEqual({ visitFrom: expect.stringContaining('start and an end') });
    expect(stepErrors('review', { ...visits, visitFrom: '18:00', visitTo: '10:00' })).toEqual({
      visitTo: 'The end time must be after the start time.',
    });
    expect(stepErrors('review', { ...visits, visitFrom: '10:00', visitTo: '10:00' })).toHaveProperty('visitTo');
    expect(stepErrors('review', { ...visits, visitFrom: '10:00', visitTo: '18:00' })).toEqual({});
    expect(stepErrors('review', { ...visits, visitAllDay: true })).toEqual({});
  });

  test('a second number is an Indian mobile, and not the one the poster signs in with', () => {
    expect(stepErrors('review', { ...FLAT, secondaryPhone: '12345' })).toHaveProperty('secondaryPhone');
    expect(stepErrors('review', { ...FLAT, secondaryPhone: '5845012345' })).toHaveProperty('secondaryPhone');
    expect(stepErrors('review', { ...FLAT, secondaryPhone: '98450 12345' })).toEqual({});
    expect(stepErrors('review', { ...FLAT, secondaryPhone: '98450 12345' }, '+919845012345')).toEqual({
      secondaryPhone: expect.stringContaining('the number you sign in with'),
    });
    expect(stepErrors('review', { ...FLAT, secondaryPhone: '9845012345' }, '+919900000000')).toEqual({});
  });

  test('a second number on a PG is never asked, so never checked', () => {
    expect(stepErrors('review', { ...FLAT, purpose: 'rent', category: 'pg', propertyType: 'pg', secondaryPhone: '1' })).toEqual({});
  });
});

describe('what the review step sends', () => {
  test('an owner\'s answers, the private ones included, in the shape the server takes', () => {
    const sent = send({
      ...FLAT,
      visitDays: 'weekdays',
      visitAllDay: false,
      visitFrom: '10:00',
      visitTo: '18:00',
      shownBy: 'security',
      secondaryPhone: '98450 12345',
      khata: 'e_khata',
      heldDocs: ['saleDeed', 'propertyTaxPaid'],
      isExclusive: true,
      noBrokerResponses: true,
    });
    expect(sent).toMatchObject({
      visitAvailability: { days: 'weekdays', allDay: false, from: '10:00', to: '18:00' },
      shownBy: 'security',
      secondaryPhone: '+919845012345',
      legalDocs: { khata: 'e_khata', saleDeed: true, propertyTaxPaid: true },
      isExclusive: true,
      // The one control, both fields: the old one stays in step.
      shareWithAgents: false,
      noBrokerResponses: true,
    });
    expect(sent.legalDocs).not.toHaveProperty('occupancyCertificate');
  });

  test('any time of day sends no times; agents are welcome unless the owner says not', () => {
    const sent = send({ ...FLAT, visitDays: 'everyday', visitAllDay: true, visitFrom: '10:00', visitTo: '18:00' });
    expect(sent.visitAvailability).toEqual({ days: 'everyday', allDay: true });
    expect(sent).toMatchObject({ shareWithAgents: true, noBrokerResponses: false, isExclusive: false });
  });

  test('an agent sends none of an owner\'s choices', () => {
    const sent = send({ ...FLAT, role: 'agent', agentMandate: 'authorized_agent', isExclusive: true, noBrokerResponses: true });
    // Undefined keys are dropped when the request is sent.
    expect(sent.isExclusive).toBeUndefined();
    expect(sent.shareWithAgents).toBeUndefined();
    expect(sent.noBrokerResponses).toBeUndefined();
  });

  test('a khata is asked in Karnataka only', () => {
    const sent = send({ ...FLAT, state: 'Maharashtra', khata: 'a_khata', heldDocs: ['saleDeed'] });
    expect(sent.legalDocs).toEqual({ saleDeed: true });
  });

  test('papers are a sale\'s; RERA approval is land\'s', () => {
    const rent = send({ ...FLAT, purpose: 'rent', heldDocs: ['saleDeed'], reraApproved: 'yes' });
    expect(rent.legalDocs).toBeUndefined();
    expect(rent.reraApproved).toBeUndefined();
    const plot = send({ ...FLAT, category: 'plot', propertyType: 'plot', reraApproved: 'no', shownBy: 'owner' });
    expect(plot.reraApproved).toBe(false);
    expect(plot.shownBy).toBeUndefined();
  });

  test('an answer rubbed out clears what an earlier save stored', () => {
    const patch = toDraftPatch(FLAT);
    expect(patch).toMatchObject({ visitAvailability: null, shownBy: null, secondaryPhone: null, legalDocs: null });
    // A PG is never asked who shows it, so nothing about it is sent at all.
    const pg = toDraftPatch({ ...FLAT, purpose: 'rent', category: 'pg', propertyType: 'pg' });
    expect(pg.shownBy).toBeUndefined();
    expect(pg.legalDocs).toBeUndefined();
  });

  test('RERA approval is withdrawn once the draft is not land, and kept while it is', () => {
    // A plot answered, then switched to a flat: the stored answer is cleared, never resent.
    expect(toDraftPatch({ ...FLAT, reraApproved: 'yes' }).reraApproved).toBeNull();
    const plot = { ...FLAT, category: 'plot' as const, propertyType: 'plot' as const };
    expect(toDraftPatch({ ...plot, reraApproved: 'no' }).reraApproved).toBe(false);
    expect(toDraftPatch(plot).reraApproved).toBeNull();
  });
});

describe('reading the review answers back', () => {
  const owned = (listing: Partial<PublicListing>, beside: Partial<OwnedListing> = {}): OwnedListing => ({
    listing: { ...send(FLAT), id: 'l-1', listingCode: 'PROP-1', isVerified: false, isAvailable: false, publishedAt: null, ...listing } as PublicListing,
    status: 'draft',
    relationship: 'owner',
    ...beside,
  });

  test('a number stored as +91 comes back as the ten digits typed', () => {
    expect(fromOwnedListing(owned({}, { secondaryPhone: '+919845012345', shownBy: 'tenant' }))).toMatchObject({
      secondaryPhone: '9845012345',
      shownBy: 'tenant',
    });
  });

  test('either field saying no to agents is a no', () => {
    expect(fromOwnedListing(owned({ shareWithAgents: false })).noBrokerResponses).toBe(true);
    expect(fromOwnedListing(owned({ shareWithAgents: true }, { noBrokerResponses: true })).noBrokerResponses).toBe(true);
    expect(fromOwnedListing(owned({ shareWithAgents: true })).noBrokerResponses).toBe(false);
  });
});

describe('a draft saved in this browser', () => {
  beforeEach(() => localStorage.clear());

  test('keeps only review answers this form offers', () => {
    saveDraft({ ...FLAT, visitDays: 'weekdays', shownBy: 'neighbour', heldDocs: ['saleDeed'] });
    localStorage.setItem(
      'buybuild_owner_listing_draft_v1',
      JSON.stringify({
        ...JSON.parse(localStorage.getItem('buybuild_owner_listing_draft_v1')!),
        khata: 'z_khata',
        heldDocs: ['saleDeed', 'moat'],
      }),
    );
    expect(loadDraft()).toMatchObject({ visitDays: 'weekdays', shownBy: 'neighbour', khata: '', heldDocs: ['saleDeed'] });
  });
});

describe('the validation sweep (spec 3.7)', () => {
  const office: OwnerListingDraft = { ...FLAT, category: 'commercial', propertyType: 'commercial_office', bedrooms: '' };

  test('a commercial kind with kinds to pick asks for one', () => {
    expect(stepErrors('basics', office)).toEqual({ propertySubtype: expect.any(String) });
    expect(stepErrors('basics', { ...office, propertySubtype: 'co_working' })).toEqual({});
    // Hospitality has no kinds to pick from; a plot's kind is asked too (residential included).
    expect(stepErrors('basics', { ...office, propertyType: 'hospitality' })).toEqual({});
    const plot: OwnerListingDraft = { ...FLAT, category: 'plot', propertyType: 'plot' };
    expect(stepErrors('basics', plot)).toEqual({ propertySubtype: expect.any(String) });
    expect(stepErrors('basics', { ...plot, propertySubtype: 'residential' })).toEqual({});
  });

  test('a floor above the building, or a carpet area above the built-up, is caught on the details step', () => {
    expect(stepErrors('details', { ...FLAT, floor: '9', totalFloors: '4' })).toHaveProperty('floor');
    expect(stepErrors('details', { ...FLAT, floor: 'G', totalFloors: '4' })).toEqual({});
    expect(stepErrors('details', { ...FLAT, carpetArea: '1200' })).toHaveProperty('carpetArea');
    expect(stepErrors('details', { ...FLAT, carpetArea: '900' })).toEqual({});
  });
});

test('visit times read as a buyer would say them', () => {
  expect(visitLabel({ days: 'weekdays', allDay: false, from: '10:00', to: '18:00' })).toBe('Weekdays, 10:00–18:00');
  expect(visitLabel({ days: 'everyday', allDay: true })).toBe('Every day, any time');
});
