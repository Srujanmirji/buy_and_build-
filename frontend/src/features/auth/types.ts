export type AuthTab = 'phone' | 'email' | 'demo';

export type BuyerRole = 'home_builder' | 'contractor_pro' | 'property_investor' | 'service_seeker';

export interface UserProfile {
  id: string;
  name: string;
  phone: string;
  email: string;
  role: BuyerRole;
  city: string;
  pincode: string;
  deliverySpeed: 'standard' | 'express' | 'scheduled';
  interestedCategories: string[];
  gstin?: string;
  whatsappNotifications: boolean;
  isOnboarded: boolean;
  createdAt: string;
}

export interface LoginFormData {
  phone: string;
  otp: string;
  email: string;
  password: string;
  rememberMe: boolean;
}

export interface OnboardingWizardData {
  role: BuyerRole;
  city: string;
  pincode: string;
  deliverySpeed: 'standard' | 'express' | 'scheduled';
  interestedCategories: string[];
  fullName: string;
  email: string;
  gstin: string;
  whatsappNotifications: boolean;
}
