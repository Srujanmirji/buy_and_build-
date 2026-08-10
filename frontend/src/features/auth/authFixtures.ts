import type { UserProfile, BuyerRole } from './types';

export const DEMO_USER_PROFILES: Record<BuyerRole, UserProfile> = {
  home_builder: {
    id: 'user-001',
    name: 'Rajesh Kumar',
    phone: '9845012345',
    email: 'rajesh.kumar@example.com',
    role: 'home_builder',
    city: 'Hubballi–Dharwad',
    pincode: '580020',
    deliverySpeed: 'express',
    interestedCategories: ['Cement', 'TMT Steel', 'Architects', 'Residential Plots'],
    whatsappNotifications: true,
    isOnboarded: true,
    createdAt: '2026-01-15T09:00:00Z',
  },
  contractor_pro: {
    id: 'user-002',
    name: 'Vidyadhar Patil (Vidyadhar Builders)',
    phone: '9900112233',
    email: 'patil.constructions@example.com',
    role: 'contractor_pro',
    city: 'Hubballi–Dharwad',
    pincode: '580023',
    deliverySpeed: 'scheduled',
    interestedCategories: [
      'Ready-Mix Concrete',
      'TMT Steel',
      'Heavy Equipment',
      'Structural Engineers',
    ],
    gstin: '29ABCDE1234F1Z5',
    whatsappNotifications: true,
    isOnboarded: true,
    createdAt: '2025-11-20T14:30:00Z',
  },
  property_investor: {
    id: 'user-003',
    name: 'Priya Sharma',
    phone: '9741234567',
    email: 'priya.sharma@example.com',
    role: 'property_investor',
    city: 'Bengaluru',
    pincode: '560001',
    deliverySpeed: 'standard',
    interestedCategories: [
      'Residential Plots',
      'Luxury Apartments',
      'Commercial Units',
      'Legal Services',
    ],
    whatsappNotifications: false,
    isOnboarded: true,
    createdAt: '2026-02-01T11:15:00Z',
  },
  service_seeker: {
    id: 'user-004',
    name: 'Anil Mehta',
    phone: '9880098765',
    email: 'anil.mehta@example.com',
    role: 'service_seeker',
    city: 'Hyderabad',
    pincode: '500081',
    deliverySpeed: 'standard',
    interestedCategories: ['Interior Designers', 'Electricians', 'Plumbers', 'Paints'],
    whatsappNotifications: true,
    isOnboarded: false,
    createdAt: '2026-03-10T16:00:00Z',
  },
};

export const BUYER_ROLE_DETAILS: Record<
  BuyerRole,
  { title: string; subtitle: string; icon: string; badge: string; description: string }
> = {
  home_builder: {
    title: 'Individual Home Builder',
    subtitle: 'Constructing or renovating your dream home',
    icon: '🏡',
    badge: 'Popular',
    description:
      'Buy quality materials at transparent prices, list house plans, and connect with trusted local architects and contractors.',
  },
  contractor_pro: {
    title: 'Contractor / Engineer / Pro',
    subtitle: 'Managing commercial & residential projects',
    icon: '🏗️',
    badge: 'Pro Tier',
    description:
      'Access wholesale prices, credit invoicing with GST, bulk freight delivery to active sites, and specialized trade labor.',
  },
  property_investor: {
    title: 'Property Investor / Buyer',
    subtitle: 'Searching for land, homes, or commercial units',
    icon: '🏢',
    badge: 'Direct Leads',
    description:
      'Explore verified residential plots, apartments, and commercial real estate with zero broker spam and direct owner contact.',
  },
  service_seeker: {
    title: 'Trade & Maintenance Seeker',
    subtitle: 'Looking for skilled local service professionals',
    icon: '🛠️',
    badge: 'Verified Pros',
    description:
      'Hire verified electricians, plumbers, interior designers, painters, and carpenters for home maintenance or site work.',
  },
};

export const CATEGORY_INTEREST_OPTIONS = [
  { id: 'Cement', label: 'Cement & Concrete', icon: '🧱' },
  { id: 'TMT Steel', label: 'TMT Steel & Bars', icon: '⛓️' },
  { id: 'Bricks & Blocks', label: 'Red Bricks & AAC Blocks', icon: '🧱' },
  { id: 'Paints', label: 'Wall Paints & Coatings', icon: '🎨' },
  { id: 'Plumbing', label: 'Pipes & Sanitaryware', icon: '🚰' },
  { id: 'Electrical', label: 'Wires, Switches & Lighting', icon: '⚡' },
  { id: 'Residential Plots', label: 'Residential Plots & Land', icon: '🗺️' },
  { id: 'Apartments', label: 'Flats & Apartments', icon: '🏙️' },
  { id: 'Villas', label: 'Independent Villas', icon: '🏡' },
  { id: 'Architects', label: 'Architects & Blueprints', icon: '📐' },
  { id: 'Turnkey Contractors', label: 'Turnkey Building Contractors', icon: '🔨' },
  { id: 'Interior Designers', label: 'Interior Designers & Modular', icon: '🛋️' },
];
