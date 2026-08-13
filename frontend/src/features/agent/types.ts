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

export type ReraStatus =
  | 'not_provided'
  | 'submitted'
  | 'under_review'
  | 'verified'
  | 'more_info_required'
  | 'expired'
  | 'rejected';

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

export type PropertySpecialization =
  | 'Residential Sale'
  | 'Residential Rent'
  | 'Commercial Sale'
  | 'Commercial Rent'
  | 'Land and Plots'
  | 'New Projects'
  | 'Luxury Properties'
  | 'Industrial Property'
  | 'Agricultural Land';

export interface AgentAccountData {
  fullLegalName: string;
  mobileNumber: string;
  isMobileVerified: boolean;
  emailAddress: string;
  isEmailVerified: boolean;
  // No password field here by design: AgentService.saveDraft() persists this
  // whole object to localStorage, so a credential on this type would be
  // written to disk in plaintext. Agent auth goes through the OTP flow.
  preferredLanguage: string;
  termsAccepted: boolean;
  privacyAccepted: boolean;
}

export interface AgentPersonalData {
  fullLegalName: string;
  dateOfBirth: string; // ISO YYYY-MM-DD
  profilePhotoUrl?: string;
  profilePhotoMeta?: DocumentUploadMeta;
  residentialAddress: string;
  city: string;
  state: string;
  pincode: string;
  communicationLanguage: string;
}

export interface AgentIdentityData {
  aadhaarNumber: string; // Masked for display: •••• •••• 4821
  panNumber: string; // Masked for display: •••••4821•
  aadhaarDocument?: DocumentUploadMeta;
  panDocument?: DocumentUploadMeta;
  addressProofDocument?: DocumentUploadMeta;
  profilePhotoStatus: 'empty' | 'uploaded' | 'verified';
}

export interface AgentProfessionalData {
  publicDisplayName: string;
  professionalHeadline: string;
  yearsOfExperience: number;
  specializations: PropertySpecialization[];
  propertiesHandled: string; // e.g. "50+"
  languagesSpoken: string[];
  primaryCity: string;
  localitiesServed: string[];
  businessHoursStart: string; // e.g. "09:00"
  businessHoursEnd: string; // e.g. "19:00"
  preferredContactMethods: ('Reveal Phone' | 'Email Agent' | 'Send Enquiry' | 'WhatsApp')[];
}

export interface AgentReraAgencyData {
  hasReraRegistration: boolean;
  reraStatus: ReraStatus;
  reraRegistrationNumber?: string;
  reraStateAuthority?: string;
  reraExpiryDate?: string;
  reraDocument?: DocumentUploadMeta;

  // Conditional Agency / Company Info
  agencyName?: string;
  businessType?: 'Sole Proprietorship' | 'Partnership' | 'PVT LTD' | 'LLP' | 'Corporate';
  registeredAddress?: string;
  officeAddress?: string;
  businessPhone?: string;
  businessEmail?: string;
  websiteUrl?: string;
  agencyLogoUrl?: string;
  companyRegistrationNumber?: string;
  authorizedRepresentativeName?: string;
  authorizationDocument?: DocumentUploadMeta;
  teamSize?: string;
  locationsServed?: string[];
}

export interface AgentPublicProfileData {
  photoUrl?: string;
  displayName: string;
  headline: string;
  aboutBio: string;
  agencyName?: string;
  experienceYears: number;
  specializations: PropertySpecialization[];
  operatingLocations: string[];
  languages: string[];
  businessHours: string;
  publicReraNumber?: string;
  showPublicReraBadge: boolean;
  contactPreferences: ('Reveal Phone' | 'Email Agent' | 'Send Enquiry' | 'WhatsApp')[];
  websiteUrl?: string;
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

export interface AgentApplication {
  id: string;
  referenceNumber: string;
  agentType: AgentType;
  status: ApplicationStatus;
  createdAt: string;
  updatedAt: string;
  submittedAt?: string;

  account: AgentAccountData;
  personal: AgentPersonalData;
  identity: AgentIdentityData;
  professional: AgentProfessionalData;
  reraAgency: AgentReraAgencyData;
  publicProfile: AgentPublicProfileData;
  contactPreferences: AgentContactPreferencesData;

  declarations: {
    informationAccurate: boolean;
    documentsAuthorized: boolean;
    organizationAuthorized: boolean;
    propertyAccurate: boolean;
    termsAgreed: boolean;
    consentReview: boolean;
  };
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
    constructionStatus: 'ready' | 'under_construction' | 'upcoming';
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
    latitudePlaceholder?: number;
    longitudePlaceholder?: number;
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
    furnishing: 'unfurnished' | 'semi_furnished' | 'fully_furnished';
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
    parking: 'none' | 'covered' | 'open' | 'both';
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

export interface PropertyFilterOptions {
  status?: ListingStatus | 'all';
  purpose?: ListingPurpose | 'all';
  propertyType?: PropertyTypeOption | 'all';
  locality?: string;
  searchQuery?: string;
  sortBy?:
    | 'recently_updated'
    | 'oldest_updated'
    | 'newest_created'
    | 'price_low_high'
    | 'price_high_low'
    | 'most_enquiries';
}
