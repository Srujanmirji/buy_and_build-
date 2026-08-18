import type {
  AgentPropertyListing,
  ListingPurpose,
  PropertyFilterOptions,
  PropertyMediaItem,
} from './types';
import { DEFAULT_MOCK_PROPERTY_LISTINGS } from './agentPropertyFixtures';

const STORAGE_KEY = 'buybuild_agent_listings_v1';

export const AgentPropertyService = {
  loadProperties(): AgentPropertyListing[] {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (!stored) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_MOCK_PROPERTY_LISTINGS));
        return DEFAULT_MOCK_PROPERTY_LISTINGS;
      }
      return JSON.parse(stored) as AgentPropertyListing[];
    } catch {
      return DEFAULT_MOCK_PROPERTY_LISTINGS;
    }
  },

  saveProperties(listings: AgentPropertyListing[]): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(listings));
    } catch {
      // Ignore localStorage write failure in mock environment
    }
  },

  /**
   * Drops a local draft once it has been published to the server.
   *
   * Without this the agent keeps seeing a stale copy of something already live,
   * and could edit and re-submit it as a duplicate listing.
   */
  deleteDraft(id: string): void {
    this.saveProperties(this.loadProperties().filter((listing) => listing.id !== id));
  },

  listProperties(filters?: PropertyFilterOptions): AgentPropertyListing[] {
    let list = this.loadProperties();

    if (!filters) return list;

    if (filters.status && filters.status !== 'all') {
      list = list.filter((item) => item.status === filters.status);
    }

    if (filters.purpose && filters.purpose !== 'all') {
      list = list.filter((item) => item.purpose === filters.purpose);
    }

    if (filters.propertyType && filters.propertyType !== 'all') {
      list = list.filter((item) => item.specifications.propertyType === filters.propertyType);
    }

    if (filters.locality && filters.locality.trim() !== '') {
      const loc = filters.locality.toLowerCase();
      list = list.filter((item) => item.location.localityPublic.toLowerCase().includes(loc));
    }

    if (filters.searchQuery && filters.searchQuery.trim() !== '') {
      const q = filters.searchQuery.toLowerCase();
      list = list.filter(
        (item) =>
          item.basicDetails.title.toLowerCase().includes(q) ||
          item.listingCode.toLowerCase().includes(q) ||
          item.location.localityPublic.toLowerCase().includes(q) ||
          item.location.city.toLowerCase().includes(q),
      );
    }

    if (filters.sortBy) {
      list = [...list].sort((a, b) => {
        if (filters.sortBy === 'recently_updated') {
          return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
        }
        if (filters.sortBy === 'oldest_updated') {
          return new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime();
        }
        if (filters.sortBy === 'newest_created') {
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        }
        if (filters.sortBy === 'price_low_high') {
          const priceA =
            a.purpose === 'sale' ? a.pricing.salePricePaise || 0 : a.pricing.monthlyRentPaise || 0;
          const priceB =
            b.purpose === 'sale' ? b.pricing.salePricePaise || 0 : b.pricing.monthlyRentPaise || 0;
          return priceA - priceB;
        }
        if (filters.sortBy === 'price_high_low') {
          const priceA =
            a.purpose === 'sale' ? a.pricing.salePricePaise || 0 : a.pricing.monthlyRentPaise || 0;
          const priceB =
            b.purpose === 'sale' ? b.pricing.salePricePaise || 0 : b.pricing.monthlyRentPaise || 0;
          return priceB - priceA;
        }
        if (filters.sortBy === 'most_enquiries') {
          return b.metrics.enquiryCount - a.metrics.enquiryCount;
        }
        return 0;
      });
    }

    return list;
  },

  getPropertyById(id: string): AgentPropertyListing | null {
    const list = this.loadProperties();
    return list.find((item) => item.id === id) || null;
  },

  createDraft(purpose: ListingPurpose): AgentPropertyListing {
    const list = this.loadProperties();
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
        constructionStatus: 'ready',
        possessionStatus: 'Ready to Move',
      },
      location: {
        exactAddressPrivate: '',
        localityPublic: '',
        city: 'Hyderabad',
        state: 'Telangana',
        pincode: '',
      },
      specifications: {
        propertyType: 'apartment',
        bedrooms: 2,
        bathrooms: 2,
        balconies: 1,
        builtUpAreaSqft: 1200,
        areaUnit: 'sqft',
        furnishing: 'semi_furnished',
        parking: 'covered',
        ownershipType: 'freehold',
      },
      amenities: ['Lift', 'Power Backup', 'Security', 'Parking'],
      pricing: {
        salePricePaise: purpose === 'sale' ? 500000000 : undefined,
        monthlyRentPaise: purpose === 'rent' ? 2500000 : undefined,
        isPriceNegotiable: true,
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

    list.unshift(draft);
    this.saveProperties(list);
    return draft;
  },

  async saveDraftListing(listing: AgentPropertyListing): Promise<AgentPropertyListing> {
    const list = this.loadProperties();
    const idx = list.findIndex((item) => item.id === listing.id);

    const updated = {
      ...listing,
      updatedAt: new Date().toISOString(),
    };

    if (idx >= 0) {
      list[idx] = updated;
    } else {
      list.unshift(updated);
    }

    this.saveProperties(list);
    return updated;
  },

  async uploadMediaSimulation(file: File): Promise<PropertyMediaItem> {
    const mockUrl = URL.createObjectURL(file);
    return {
      id: `img-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      url: mockUrl,
      caption: file.name,
      isCover: false,
      order: 1,
    };
  },

  async submitListingForReview(id: string): Promise<AgentPropertyListing> {
    const list = this.loadProperties();
    const idx = list.findIndex((item) => item.id === id);
    if (idx < 0) throw new Error('Listing not found');

    list[idx] = {
      ...list[idx],
      status: 'pending_review',
      moderation: {
        resultStatus: 'pending_review',
        reviewerFeedback: 'Submitted for verification review.',
        reviewedAt: new Date().toISOString(),
      },
      updatedAt: new Date().toISOString(),
    };

    this.saveProperties(list);
    return list[idx];
  },

  async pauseListing(id: string): Promise<AgentPropertyListing> {
    const list = this.loadProperties();
    const idx = list.findIndex((item) => item.id === id);
    if (idx < 0) throw new Error('Listing not found');

    list[idx] = {
      ...list[idx],
      status: 'paused',
      updatedAt: new Date().toISOString(),
    };
    this.saveProperties(list);
    return list[idx];
  },

  async resumeListing(id: string): Promise<AgentPropertyListing> {
    const list = this.loadProperties();
    const idx = list.findIndex((item) => item.id === id);
    if (idx < 0) throw new Error('Listing not found');

    list[idx] = {
      ...list[idx],
      status: 'published',
      updatedAt: new Date().toISOString(),
    };
    this.saveProperties(list);
    return list[idx];
  },

  async archiveListing(id: string): Promise<AgentPropertyListing> {
    const list = this.loadProperties();
    const idx = list.findIndex((item) => item.id === id);
    if (idx < 0) throw new Error('Listing not found');

    list[idx] = {
      ...list[idx],
      status: 'archived',
      updatedAt: new Date().toISOString(),
    };
    this.saveProperties(list);
    return list[idx];
  },

  async duplicateListing(id: string): Promise<AgentPropertyListing> {
    const original = this.getPropertyById(id);
    if (!original) throw new Error('Original listing not found');

    const list = this.loadProperties();
    const newId = `prop-${Date.now()}`;
    const codeNum = Math.floor(1000 + Math.random() * 9000);

    const duplicate: AgentPropertyListing = {
      ...structuredClone(original),
      id: newId,
      listingCode: `PROP-2026-${codeNum}`,
      status: 'draft',
      basicDetails: {
        ...original.basicDetails,
        title: `${original.basicDetails.title} (Copy)`,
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

    list.unshift(duplicate);
    this.saveProperties(list);
    return duplicate;
  },
};
