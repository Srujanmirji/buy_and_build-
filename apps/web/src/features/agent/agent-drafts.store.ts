import type { AgentPropertyListing, ListingPurpose } from './types';

/**
 * Unsent property drafts, kept in this browser only.
 *
 * A draft is the agent's form before it is submitted. Once submitted, the
 * listing lives on the server and every page reads it through the listings
 * API. Nothing here is a listing anyone else can see.
 *
 * The previous key held sample listings seeded on first visit, which showed up
 * on the dashboard as if they were the agent's own. It is removed on read so
 * they stop appearing for anyone who visited before.
 */
const STORAGE_KEY = 'buybuild_agent_drafts_v1';
const LEGACY_KEY = 'buybuild_agent_listings_v1';

function read(): AgentPropertyListing[] {
  try {
    localStorage.removeItem(LEGACY_KEY);
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as AgentPropertyListing[]) : [];
  } catch {
    return [];
  }
}

/** False when the browser refuses to store it: quota full, or storage blocked. */
function write(drafts: AgentPropertyListing[]): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(drafts));
    return true;
  } catch {
    return false;
  }
}

export function listDrafts(): AgentPropertyListing[] {
  return read();
}

export function getDraft(id: string): AgentPropertyListing | null {
  return read().find((draft) => draft.id === id) ?? null;
}

export function createDraft(purpose: ListingPurpose): AgentPropertyListing {
  const newId = `prop-${Date.now()}`;
  const codeNum = Math.floor(1000 + Math.random() * 9000);

  const draft: AgentPropertyListing = {
    id: newId,
    listingCode: `PROP-2026-${codeNum}`,
    purpose,
    status: 'draft',
    basicDetails: {
      title: '',
      description: '',
      propertyCondition: 'ready_to_move',
      possessionStatus: '',
    },
    location: {
      exactAddressPrivate: '',
      localityPublic: '',
      // Blank, not a sample city: the agent fills in where the property is.
      city: '',
      state: '',
      pincode: '',
    },
    specifications: {
      // No sample numbers. Everything filled in here is sent as a fact about
      // a real property, so the draft starts with nothing said.
      propertyType: 'apartment',
      areaUnit: 'sqft',
      parking: 'covered',
      ownershipType: 'freehold',
    },
    amenities: [],
    pricing: {
      isPriceNegotiable: false,
    },
    media: {
      photos: [],
      floorPlans: [],
    },
    authorization: {
      relationship: 'authorized_agent',
      confirmAuthorization: false,
    },
    contactPreferences: {
      allowPhoneReveal: true,
      allowEmailEnquiries: true,
      allowInPlatformEnquiries: true,
      allowWhatsApp: true,
      preferredContactStart: '09:00',
      preferredContactEnd: '19:00',
      notifyNewLeads: true,
      notifyFollowUpReminders: true,
      notifyListingStatus: true,
    },
    moderation: {
      resultStatus: 'draft',
    },
    metrics: {
      enquiryCount: 0,
      viewCount: 0,
      phoneRevealCount: 0,
    },
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  // Still returned when storage refuses it: the form works for this visit, and
  // the first autosave reports that nothing is being kept.
  write([draft, ...read()]);
  return draft;
}

export function saveDraft(listing: AgentPropertyListing): AgentPropertyListing {
  const updated = { ...listing, updatedAt: new Date().toISOString() };
  if (!write([updated, ...read().filter((draft) => draft.id !== listing.id)])) {
    throw new Error('This browser would not save the draft.');
  }
  return updated;
}

/**
 * Drops a draft once it has been published to the server. Without this the
 * agent keeps a stale copy of something already live, and could submit it
 * again as a duplicate listing.
 */
export function deleteDraft(id: string): void {
  write(read().filter((draft) => draft.id !== id));
}
