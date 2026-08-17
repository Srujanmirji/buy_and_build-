import type { BuyerRole } from './types';

// The demo persona fixtures that used to live here are gone with the Quick Demo
// login — they signed a fake user in without an OTP. What remains is the copy
// the onboarding wizard renders.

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
