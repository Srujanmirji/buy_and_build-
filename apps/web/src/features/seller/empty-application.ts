import type { SellerApplication } from './types';

/**
 * What a new applicant starts from.
 *
 * The wizard opened pre-filled with a mock application — Robert Sterling, his
 * Aadhaar, his GSTIN and his bank account — so a real seller's first sight of
 * the form was somebody else's identity documents, and anyone who clicked
 * through without editing submitted them.
 */
export const EMPTY_SELLER_APPLICATION: SellerApplication = {
  referenceId: '',
  updatedAt: new Date(0).toISOString(),
  status: 'draft',
  verificationLevel: 'personal',
  account: {
    fullName: '',
    mobile: '',
    email: '',
    preferredLanguage: 'English',
    acceptedTerms: false,
    isMobileVerified: false,
    isEmailVerified: false,
  },
  selling: { selectedTypes: [] },
  identity: {
    fullName: '',
    dob: '',
    aadhaarNumber: '',
    panNumber: '',
    residentialAddress: '',
    documents: {},
  },
  business: {
    businessName: '',
    businessType: '',
    businessEmail: '',
    businessMobile: '',
    registeredAddress: '',
    warehouseAddress: '',
    gstStatus: 'unregistered',
    yearsInBusiness: '',
    materialCategories: [],
    brandsSupplied: [],
    deliveryAreas: [],
    deliveryRadiusKm: '',
    dispatchTimeDays: '',
    minOrderValueRupees: '',
    documents: {},
  },
  bank: {
    accountHolderName: '',
    bankName: '',
    accountNumber: '',
    confirmAccountNumber: '',
    ifscCode: '',
    accountType: 'Current',
    documents: {},
  },
  declarations: {
    accurateInfo: false,
    authorizedBusiness: false,
    sellerTerms: false,
    verificationConsent: false,
  },
};
