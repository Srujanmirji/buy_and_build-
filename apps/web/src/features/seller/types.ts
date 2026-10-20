export type SellingType = 'materials' | 'properties' | 'services';

export type PropertySubRole = 'Owner' | 'Agent' | 'Developer' | 'Builder';

export type ServiceSubRole = 'Individual Professional' | 'Service Company' | 'Contractor / Agency';

export type MaterialSubRole = 'Retailer' | 'Wholesaler' | 'Manufacturer' | 'Distributor' | 'Dealer';

export type VerificationLevel = 'personal' | 'full';

/**
 * The server's own words, not this feature's.
 *
 * These used to be `under_review`, `personal_approved` and `full_approved` —
 * none of which the API has ever sent. Only `more_info_required` and
 * `rejected` overlapped, and a cast in SellerPage hid the rest, so an approved
 * applicant's status screen rendered every branch false and showed nothing at
 * all. Kept in step with `identity.application_status`.
 */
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

export interface DocumentUpload {
  id: string;
  name: string;
  type: string;
  sizeBytes: number;
  status: 'uploading' | 'completed' | 'error';
  progressPercent: number;
  previewUrl?: string;
  uploadedAt: string;
}

export interface SellerAccountForm {
  fullName: string;
  mobile: string;
  email: string;
  // These are safe today only because the seller draft is never persisted —
  // it lives in SellerPage's useState and dies with the tab. If seller drafts
  // ever gain storage (the agent flow's AgentService.saveDraft pattern), strip
  // both fields off the persisted object FIRST, or credentials land on disk in
  // plaintext. AgentAccountData carries the same warning for the same reason.
  password?: string;
  confirmPassword?: string;
  preferredLanguage: string;
  acceptedTerms: boolean;
  isMobileVerified: boolean;
  isEmailVerified: boolean;
}

export interface SellerSellingTypeForm {
  selectedTypes: SellingType[];
  propertySubRole?: PropertySubRole;
  serviceSubRole?: ServiceSubRole;
  serviceCategories?: string[];
  materialSubRole?: MaterialSubRole;
  materialCategories?: string[];
}

export interface SellerIdentityForm {
  fullName: string;
  dob: string;
  aadhaarNumber: string; // Masked on render
  panNumber: string; // Masked on render
  residentialAddress: string;
  profilePhotoUrl?: string;
  documents: {
    aadhaarProof?: DocumentUpload;
    panProof?: DocumentUpload;
    addressProof?: DocumentUpload;
  };
}

export interface SellerBusinessForm {
  businessName: string;
  businessType: string;
  businessEmail: string;
  businessMobile: string;
  registeredAddress: string;
  warehouseAddress: string;
  gstStatus: 'registered' | 'composition' | 'unregistered';
  gstin?: string;
  businessPan?: string;
  registrationNumber?: string;
  yearsInBusiness: string;
  materialCategories: string[];
  brandsSupplied: string[];
  deliveryAreas: string[];
  deliveryRadiusKm: string;
  dispatchTimeDays: string;
  minOrderValueRupees: string;
  documents: {
    gstCertificate?: DocumentUpload;
    businessRegistrationProof?: DocumentUpload;
    shopCertificate?: DocumentUpload;
    tradeLicence?: DocumentUpload;
    addressProof?: DocumentUpload;
    signatoryProof?: DocumentUpload;
  };
}

export interface SellerBankForm {
  accountHolderName: string;
  bankName: string;
  accountNumber: string; // Masked on render
  confirmAccountNumber: string;
  ifscCode: string;
  accountType: 'Current' | 'Savings';
  documents: {
    cancelledCheque?: DocumentUpload;
  };
}

export interface SellerApplication {
  referenceId: string;
  submittedAt?: string;
  updatedAt: string;
  status: ApplicationStatus;
  verificationLevel: VerificationLevel;
  account: SellerAccountForm;
  selling: SellerSellingTypeForm;
  identity: SellerIdentityForm;
  business?: SellerBusinessForm;
  bank?: SellerBankForm;
  declarations: {
    accurateInfo: boolean;
    authorizedBusiness: boolean;
    sellerTerms: boolean;
    verificationConsent: boolean;
  };
  reviewNotes?: string;
  moreInfoReason?: string;
}
