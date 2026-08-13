import type { AgentApplication } from './types';

export const DEFAULT_MOCK_AGENT_APPLICATION: AgentApplication = {
  id: 'agt_app_991823',
  referenceNumber: 'AGT-2026-88412',
  agentType: 'independent_agent',
  status: 'draft',
  createdAt: '2026-08-09T08:00:00.000Z',
  updatedAt: '2026-08-09T10:30:00.000Z',

  account: {
    fullLegalName: 'Rajesh Kumar Sharma',
    mobileNumber: '+91 98765 43210',
    isMobileVerified: true,
    emailAddress: 'rajesh.sharma@example.com',
    isEmailVerified: true,
    preferredLanguage: 'English',
    termsAccepted: true,
    privacyAccepted: true,
  },

  personal: {
    fullLegalName: 'Rajesh Kumar Sharma',
    dateOfBirth: '1988-06-15',
    profilePhotoUrl:
      'https://images.unsplash.com/photo-1560250097-0b93528c311a?w=400&auto=format&fit=crop&q=80',
    residentialAddress: 'Flat 402, Sai Residency, Road No 12, Banjara Hills',
    city: 'Hyderabad',
    state: 'Telangana',
    pincode: '500034',
    communicationLanguage: 'English',
  },

  identity: {
    aadhaarNumber: '•••• •••• 4821',
    panNumber: '•••••4821•',
    aadhaarDocument: {
      fileId: 'doc_aadhaar_001',
      fileName: 'Aadhaar_Card_Front_Back.pdf',
      fileSize: '1.4 MB',
      uploadedAt: '2026-08-09T09:15:00.000Z',
      status: 'uploaded',
    },
    panDocument: {
      fileId: 'doc_pan_002',
      fileName: 'PAN_Card_Copy.pdf',
      fileSize: '850 KB',
      uploadedAt: '2026-08-09T09:16:00.000Z',
      status: 'uploaded',
    },
    addressProofDocument: {
      fileId: 'doc_utility_003',
      fileName: 'Electricity_Bill_July2026.pdf',
      fileSize: '1.1 MB',
      uploadedAt: '2026-08-09T09:18:00.000Z',
      status: 'uploaded',
    },
    profilePhotoStatus: 'uploaded',
  },

  professional: {
    publicDisplayName: 'Rajesh Sharma',
    professionalHeadline: 'Senior Real Estate Consultant | Prime Hyderabad Properties',
    yearsOfExperience: 8,
    specializations: [
      'Residential Sale',
      'Residential Rent',
      'Luxury Properties',
      'Land and Plots',
    ],
    propertiesHandled: '85+',
    languagesSpoken: ['English', 'Hindi', 'Telugu'],
    primaryCity: 'Hyderabad',
    localitiesServed: ['Banjara Hills', 'Jubilee Hills', 'Gachibowli', 'HITEC City', 'Kondapur'],
    businessHoursStart: '09:00',
    businessHoursEnd: '19:00',
    preferredContactMethods: ['Reveal Phone', 'Email Agent', 'Send Enquiry'],
  },

  reraAgency: {
    hasReraRegistration: true,
    reraStatus: 'submitted',
    reraRegistrationNumber: 'A51900012984',
    reraStateAuthority: 'TSRERA (Telangana Real Estate Regulatory Authority)',
    reraExpiryDate: '2028-12-31',
    reraDocument: {
      fileId: 'doc_rera_004',
      fileName: 'TSRERA_Agent_Certificate_2026.pdf',
      fileSize: '2.2 MB',
      uploadedAt: '2026-08-09T09:25:00.000Z',
      status: 'uploaded',
    },
    agencyName: 'Apex Prime Realty Solutions',
    businessType: 'Sole Proprietorship',
    registeredAddress: 'Suite 301, Apex Towers, Madhapur',
    officeAddress: 'Suite 301, Apex Towers, Madhapur, Hyderabad',
    businessPhone: '+91 40 4567 8900',
    businessEmail: 'contact@apexprimerealty.com',
    websiteUrl: 'https://apexprimerealty.com',
    teamSize: '5-10 Agents',
    locationsServed: ['Banjara Hills', 'Jubilee Hills', 'Gachibowli', 'Kondapur'],
  },

  publicProfile: {
    photoUrl:
      'https://images.unsplash.com/photo-1560250097-0b93528c311a?w=400&auto=format&fit=crop&q=80',
    displayName: 'Rajesh Sharma',
    headline: 'Senior Real Estate Consultant | Prime Hyderabad Properties',
    aboutBio:
      'With over 8 years of dedicated experience in Hyderabad real estate, I specialize in premium residential sales, luxury villas, and commercial property investments across Banjara Hills and HITEC City.',
    agencyName: 'Apex Prime Realty Solutions',
    experienceYears: 8,
    specializations: [
      'Residential Sale',
      'Residential Rent',
      'Luxury Properties',
      'Land and Plots',
    ],
    operatingLocations: ['Banjara Hills', 'Jubilee Hills', 'Gachibowli', 'HITEC City'],
    languages: ['English', 'Hindi', 'Telugu'],
    businessHours: 'Mon - Sat: 09:00 AM - 07:00 PM',
    publicReraNumber: 'A51900012984',
    showPublicReraBadge: true,
    contactPreferences: ['Reveal Phone', 'Email Agent', 'Send Enquiry'],
    websiteUrl: 'https://apexprimerealty.com',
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

  declarations: {
    informationAccurate: true,
    documentsAuthorized: true,
    organizationAuthorized: true,
    propertyAccurate: true,
    termsAgreed: true,
    consentReview: true,
  },
};
