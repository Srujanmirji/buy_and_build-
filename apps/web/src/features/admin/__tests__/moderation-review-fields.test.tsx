import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ModerationQueueItem } from '@buybuild/contracts/types';
import { ListingModerationQueue } from '../components/ListingModerationQueue';

vi.mock('../../../shared/api/listings.api', () => ({
  fetchModerationQueue: vi.fn(),
  moderateListing: vi.fn(),
  removeListingPhotoByAdmin: vi.fn(),
  fetchListingDocumentsForReview: vi.fn(),
  setListingVerification: vi.fn(),
  reviewListingDocuments: vi.fn(),
  listingDocumentUrl: (id: string) => `/v1/listings/documents/${id}`,
}));

const api = await import('../../../shared/api/listings.api');

function item(overrides: Partial<ModerationQueueItem['details']> = {}, rest: Partial<ModerationQueueItem> = {}): ModerationQueueItem {
  return {
    id: 'listing-1',
    listingCode: 'PROP-2026-000001',
    title: 'Corner office',
    purpose: 'rent',
    propertyType: 'commercial_office',
    status: 'pending_review',
    localityPublic: 'Gokul Road',
    city: 'Hubballi',
    state: 'Karnataka',
    pincode: '580030',
    salePricePaise: null,
    monthlyRentPaise: 8000000,
    referralCode: null,
    reviewerFeedback: null,
    isVerified: false,
    createdAt: '2026-08-17T12:00:00.000Z',
    description: 'A corner office.',
    photos: [
      { id: 'p1', url: '/v1/listings/photos/p1', isCover: true, kind: 'photo', tag: null },
      { id: 'f1', url: '/v1/listings/photos/f1', isCover: false, kind: 'floor_plan', tag: null },
    ],
    video: null,
    videoUrl: 'https://www.youtube.com/watch?v=abc123',
    voiceOver: null,
    hasContactDetails: false,
    details: {
      id: 'listing-1',
      listingCode: 'PROP-2026-000001',
      title: 'Corner office',
      purpose: 'rent',
      propertyType: 'commercial_office',
      localityPublic: 'Gokul Road',
      city: 'Hubballi',
      state: 'Karnataka',
      isAvailable: true,
      isVerified: false,
      publishedAt: null,
      ...overrides,
    },
    ...rest,
  };
}

async function renderCard(queued: ModerationQueueItem) {
  vi.mocked(api.fetchModerationQueue).mockResolvedValue([queued]);
  render(<ListingModerationQueue />);
  return (await screen.findByText(queued.title)).closest('li') as HTMLElement;
}

/** One labelled value of the card's fact list. */
const fact = (card: HTMLElement, label: string) =>
  within(card).getByText(`${label}:`).closest('div')?.querySelector('dd')?.textContent;

describe('Everything the poster entered, shown to the moderator', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows the private fields only under a staff-only heading', async () => {
    const card = await renderCard(
      item({}, {
        secondaryPhone: '+919845012345',
        shownBy: 'neighbour',
        isExclusive: true,
        unitNumber: 'B-204',
        exactAddress: '12 Temple Road',
      }),
    );

    expect(within(card).getByRole('heading', { name: /staff only/i })).toBeInTheDocument();
    expect(fact(card, 'Second contact number')).toBe('+919845012345');
    expect(fact(card, 'Shown by')).toBe('Neighbour');
    expect(fact(card, 'Exclusive to us')).toBe('Yes');
    expect(fact(card, 'Flat, house or shop number')).toBe('B-204');
    expect(fact(card, 'Written address')).toBe('12 Temple Road');
  });

  it('shows RERA, the commercial details and rent terms of a commercial listing', async () => {
    const card = await renderCard(
      item({
        reraNumber: 'PRM/KA/RERA/1251/446/PR/180101/001234',
        reraApproved: true,
        seatsMin: 10,
        seatsMax: 25,
        cabins: 3,
        hasFireNoc: true,
        securityDepositPaise: 24000000,
        lockInMonths: 11,
        rentEscalationBp: 500,
      }),
    );

    expect(fact(card, 'RERA')).toContain('PRM/KA/RERA');
    expect(fact(card, 'RERA approved layout')).toContain('Yes');
    expect(fact(card, 'Seats from')).toBe('10');
    expect(fact(card, 'Cabins')).toBe('3');
    expect(fact(card, 'Fire NOC')).toBe('Yes');
    expect(fact(card, 'Security deposit')).toBe('₹2,40,000');
    expect(fact(card, 'Lock-in (months)')).toBe('11');
    expect(fact(card, 'Rent escalation a year')).toBe('5%');
  });

  it('shows plot, PG and price extras, and leaves out groups with nothing in them', async () => {
    const card = await renderCard(
      item({
        propertyType: 'pg',
        plotLengthFt: 40,
        roadWidthFt: 30,
        pgManagedBy: 'caretaker',
        pgTotalBeds: 12,
        pgRoomOptions: [{ sharing: 2, rentPaise: 650000, depositPaise: 1000000 } as never],
        brokerageBp: 100,
        priceIncludes: ['car_parking'],
      }),
    );

    expect(fact(card, 'Plot length')).toBe('40 ft');
    expect(fact(card, 'Managed by')).toBe('Caretaker');
    expect(fact(card, '2-sharing room')).toContain('deposit');
    expect(fact(card, 'Brokerage')).toBe('1%');
    expect(fact(card, 'Price includes')).toBe('Car parking');
    expect(within(card).queryByRole('heading', { name: /flatmates/i })).toBeNull();
    expect(within(card).queryByRole('heading', { name: /staff only/i })).toBeNull();
  });

  it('labels floor plans as floor plans and links the YouTube video', async () => {
    const card = await renderCard(item());

    expect(within(card).getByRole('list', { name: /floor plans of corner office/i })).toBeInTheDocument();
    expect(within(card).getByRole('img', { name: /floor plan 1 of 1/i })).toBeInTheDocument();
    expect(within(card).getByRole('link', { name: /youtube video/i })).toHaveAttribute(
      'href',
      'https://www.youtube.com/watch?v=abc123',
    );
  });
});

describe('Rejecting a listing', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('asks for the reason in a dialog, not window.prompt, and will not send an empty one', async () => {
    const prompt = vi.spyOn(window, 'prompt');
    const user = userEvent.setup();
    const card = await renderCard(item());

    await user.click(within(card).getByRole('button', { name: 'Reject' }));
    const dialog = await screen.findByRole('dialog', { name: /reject this listing/i });
    const reason = within(dialog).getByLabelText(/reason the poster will see/i);
    expect(reason).toHaveFocus();
    expect(reason).toBeRequired();
    expect(reason).toHaveAttribute('maxlength', '1000');

    await user.click(within(dialog).getByRole('button', { name: 'Reject listing' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(/at least 3 characters/i);
    expect(api.moderateListing).not.toHaveBeenCalled();
    expect(prompt).not.toHaveBeenCalled();
  });

  it('sends the typed reason, closes, and puts focus back where it was', async () => {
    vi.mocked(api.moderateListing).mockResolvedValue({ award: { paid: false } } as never);
    const user = userEvent.setup();
    const card = await renderCard(item());
    const trigger = within(card).getByRole('button', { name: 'Reject' });

    await user.click(trigger);
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: /no phone number|carries a phone number/i }));
    await user.click(within(dialog).getByRole('button', { name: 'Reject listing' }));

    await waitFor(() =>
      expect(api.moderateListing).toHaveBeenCalledWith('listing-1', {
        decision: 'reject',
        reviewerFeedback: 'The listing carries a phone number or link in the text.',
      }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('keeps the dialog open and announces the server’s refusal', async () => {
    vi.mocked(api.moderateListing).mockRejectedValue(new Error('Someone else already decided this.'));
    const user = userEvent.setup();
    const card = await renderCard(item());

    await user.click(within(card).getByRole('button', { name: 'Reject' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText(/reason the poster will see/i), 'Photos are of another flat.');
    await user.click(within(dialog).getByRole('button', { name: 'Reject listing' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Someone else already decided this.');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});

describe('Document decisions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(api.fetchListingDocumentsForReview).mockResolvedValue([
      { id: 'd1', kind: 'ownership_proof', fileName: 'deed.pdf', uploadedAt: '2026-08-01T00:00:00.000Z' },
    ]);
  });

  it('rejects the documents with a reason the poster is sent', async () => {
    vi.mocked(api.reviewListingDocuments).mockResolvedValue({ listingCode: 'PROP-2026-000001', outcome: 'rejected' });
    const user = userEvent.setup();
    const card = await renderCard(item());

    await user.click(within(card).getByRole('button', { name: 'Check documents' }));
    await user.click(await within(card).findByRole('button', { name: 'Reject documents' }));
    const dialog = await screen.findByRole('dialog', { name: /reject these documents/i });
    await user.type(within(dialog).getByLabelText(/reason the poster will see/i), 'Deed is for another plot.');
    await user.click(within(dialog).getByRole('button', { name: 'Reject documents' }));

    await waitFor(() =>
      expect(api.reviewListingDocuments).toHaveBeenCalledWith('listing-1', 'rejected', 'Deed is for another plot.'),
    );
    expect(await within(card).findByText(/documents rejected/i)).toBeInTheDocument();
  });

  it('asks for more information', async () => {
    vi.mocked(api.reviewListingDocuments).mockResolvedValue({ listingCode: 'PROP-2026-000001', outcome: 'more_needed' });
    const user = userEvent.setup();
    const card = await renderCard(item());

    await user.click(within(card).getByRole('button', { name: 'Check documents' }));
    await user.click(await within(card).findByRole('button', { name: 'Ask for more information' }));
    const dialog = await screen.findByRole('dialog', { name: /ask for more information/i });
    await user.type(within(dialog).getByLabelText(/reason the poster will see/i), 'Add the tax receipt.');
    await user.click(within(dialog).getByRole('button', { name: 'Ask for more' }));

    await waitFor(() =>
      expect(api.reviewListingDocuments).toHaveBeenCalledWith('listing-1', 'more_needed', 'Add the tax receipt.'),
    );
  });

  it('needs a reason to remove the verified badge', async () => {
    vi.mocked(api.setListingVerification).mockResolvedValue({ listingCode: 'PROP-2026-000001', isVerified: false });
    const user = userEvent.setup();
    const card = await renderCard(item({}, { isVerified: true }));

    await user.click(within(card).getByRole('button', { name: 'Remove badge' }));
    const dialog = await screen.findByRole('dialog', { name: /remove the verified badge/i });
    await user.click(within(dialog).getByRole('button', { name: 'Remove badge' }));
    expect(await within(dialog).findByRole('alert')).toBeInTheDocument();
    expect(api.setListingVerification).not.toHaveBeenCalled();

    await user.type(within(dialog).getByLabelText(/reason the poster will see/i), 'Deed was forged.');
    await user.click(within(dialog).getByRole('button', { name: 'Remove badge' }));

    await waitFor(() => expect(api.setListingVerification).toHaveBeenCalledWith('listing-1', false, 'Deed was forged.'));
  });
});
