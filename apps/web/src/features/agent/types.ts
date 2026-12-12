export type AgentType =
  | 'independent_agent'
  | 'agency_owner'
  | 'agency_team_member'
  | 'property_consultant'
  | 'developer_representative'
  | 'builder_representative';

export type ApplicationStatus =
  | 'not_started'
  | 'draft'
  | 'submitted'
  | 'identity_review'
  | 'professional_review'
  | 'more_info_required'
  | 'approved'
  | 'rejected'
  | 'temporarily_suspended'
  | 'reverification_required';

export type DocumentState =
  | 'empty'
  | 'drag_over'
  | 'uploading'
  | 'uploaded'
  | 'upload_failed'
  | 'invalid_format'
  | 'file_too_large';

export interface DocumentUploadMeta {
  fileId?: string;
  fileName?: string;
  fileSize?: string;
  uploadedAt?: string;
  status: DocumentState;
  errorMessage?: string;
}

export interface AgentContactPreferencesData {
  allowPhoneReveal: boolean;
  allowEmailEnquiries: boolean;
  allowInPlatformEnquiries: boolean;
  allowWhatsApp: boolean;
  preferredContactStart: string;
  preferredContactEnd: string;
  notifyNewLeads: boolean;
  notifyFollowUpReminders: boolean;
  notifyListingStatus: boolean;
}

// Property Workspace Domain Types
export type ListingStatus =
  | 'draft'
  | 'pending_review'
  | 'under_review'
  | 'published'
  | 'changes_required'
  | 'paused'
  | 'unavailable'
  | 'rejected'
  | 'expired'
  | 'archived';

export type ListingPurpose = 'sale' | 'rent';

export type PropertyTypeOption =
  | 'apartment'
  | 'villa'
  | 'plot'
  | 'commercial_office'
  | 'commercial_shop'
  | 'warehouse'
  | 'industrial'
  | 'agricultural';

export interface PropertyMediaItem {
  id: string;
  url: string;
  caption?: string;
  isCover: boolean;
  order: number;
}

export interface PropertyFloorPlanItem {
  id: string;
  title: string;
  url: string;
}

export interface AgentPropertyListing {
  id: string;
  listingCode: string; // e.g. PROP-2026-9041
  purpose: ListingPurpose;
  status: ListingStatus;

  basicDetails: {
    title: string;
    description: string;
    projectOrBuildingName?: string;
    propertyCondition: 'new_launch' | 'under_construction' | 'ready_to_move' | 'resale';
    /** Unset until the agent says — a guess here would be published as fact. */
    constructionStatus?: 'ready' | 'under_construction' | 'upcoming';
    /** The project's RERA registration number, asked once it isn't ready. */
    reraNumber?: string;
    possessionStatus: string;
    possessionDate?: string;
  };

  location: {
    exactAddressPrivate: string; // Restricted / Private!
    localityPublic: string;
    city: string;
    state: string;
    landmark?: string;
    pincode: string;
    /** From the agent's device at the property; private, buyers see only the area. */
    latitude?: number;
    longitude?: number;
  };

  specifications: {
    propertyType: PropertyTypeOption;
    bedrooms?: number;
    bathrooms?: number;
    balconies?: number;
    builtUpAreaSqft?: number;
    carpetAreaSqft?: number;
    plotAreaSqft?: number;
    areaUnit: 'sqft' | 'sqyd' | 'acres';
    /** Unset until the agent says — a guess here would be published as fact. */
    furnishing?: 'unfurnished' | 'semi_furnished' | 'fully_furnished';
    /** Item key to count, for a semi- or fully furnished home. */
    furnishingItems?: Record<string, number>;
    propertyAgeYears?: number;
    totalFloors?: number;
    propertyFloor?: number;
    facing?:
      | 'north'
      | 'south'
      | 'east'
      | 'west'
      | 'north_east'
      | 'north_west'
      | 'south_east'
      | 'south_west';
    /** Unset until the agent says, like furnishing. */
    parking?: 'none' | 'two_wheeler' | 'four_wheeler' | 'both';
    ownershipType: 'freehold' | 'leasehold' | 'cooperative';
  };

  amenities: string[];

  pricing: {
    // Money stored as INTEGER PAISE (AGENTS.md rule)
    salePricePaise?: number;
    monthlyRentPaise?: number;
    isPriceNegotiable: boolean;
    maintenanceChargesPaise?: number;
    securityDepositPaise?: number;
    availableFromDate?: string;
    preferredTenants?: string[];
    possessionDetails?: string;
  };

  media: {
    photos: PropertyMediaItem[];
    videoUrl?: string;
    floorPlans: PropertyFloorPlanItem[];
  };

  authorization: {
    relationship: 'owner' | 'authorized_agent' | 'exclusive_agent' | 'developer_rep';
    ownershipProofDoc?: DocumentUploadMeta; // Strictly private!
    agentAuthDoc?: DocumentUploadMeta; // Strictly private!
    confirmAuthorization: boolean;
  };

  contactPreferences: AgentContactPreferencesData;

  /** Referral code quoted while posting. Paid on approval, first listing only. */
  referralCode?: string;

  moderation: {
    resultStatus: ListingStatus;
    reviewerFeedback?: string; // Customer-safe explanation!
    reviewedAt?: string;
    changesRequiredFields?: string[];
  };

  metrics: {
    enquiryCount: number;
    viewCount: number;
    phoneRevealCount: number;
  };

  createdAt: string;
  updatedAt: string;
}
