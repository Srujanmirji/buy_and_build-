import type { BuyerRole } from '../../shared/types/auth';
import type { MarketplaceIconName } from '../../shared/components/MarketplaceIcon';

// The demo persona fixtures that used to live here are gone with the Quick Demo
// login — they signed a fake user in without an OTP. What remains is the copy
// the onboarding wizard renders.

export const BUYER_ROLE_DETAILS: Record<
  BuyerRole,
  { title: string; subtitle: string; icon: MarketplaceIconName; badge: string; description: string }
> = {
  home_builder: {
    title: 'Individual Home Builder',
    subtitle: 'Constructing or renovating your dream home',
    icon: 'home',
    badge: 'Popular',
    description:
      'Buy quality materials at transparent prices, list house plans, and connect with trusted local architects and contractors.',
  },
  contractor_pro: {
    title: 'Contractor / Engineer / Pro',
    subtitle: 'Managing commercial & residential projects',
    icon: 'crane',
    badge: 'Pro Tier',
    description:
      'Access wholesale prices, credit invoicing with GST, bulk freight delivery to active sites, and specialized trade labor.',
  },
  property_investor: {
    title: 'Property Investor / Buyer',
    subtitle: 'Searching for land, homes, or commercial units',
    icon: 'building',
    badge: 'Direct Leads',
    description:
      'Explore verified residential plots, apartments, and commercial real estate with zero broker spam and direct owner contact.',
  },
  service_seeker: {
    title: 'Trade & Maintenance Seeker',
    subtitle: 'Looking for skilled local service professionals',
    icon: 'tool',
    badge: 'Verified Pros',
    description:
      'Hire verified electricians, plumbers, interior designers, painters, and carpenters for home maintenance or site work.',
  },
};

export const CATEGORY_INTEREST_OPTIONS: { id: string; label: string; icon: MarketplaceIconName }[] =
  [
    { id: 'Cement', label: 'Cement & Concrete', icon: 'brick' },
    { id: 'TMT Steel', label: 'TMT Steel & Bars', icon: 'crane' },
    { id: 'Bricks & Blocks', label: 'Red Bricks & AAC Blocks', icon: 'brick' },
    { id: 'Paints', label: 'Wall Paints & Coatings', icon: 'brush' },
    { id: 'Plumbing', label: 'Pipes & Sanitaryware', icon: 'droplet' },
    { id: 'Electrical', label: 'Wires, Switches & Lighting', icon: 'zap' },
    { id: 'Residential Plots', label: 'Residential Plots & Land', icon: 'pin' },
    { id: 'Apartments', label: 'Flats & Apartments', icon: 'building' },
    { id: 'Villas', label: 'Independent Villas', icon: 'home' },
    { id: 'Architects', label: 'Architects & Blueprints', icon: 'ruler' },
    { id: 'Turnkey Contractors', label: 'Turnkey Building Contractors', icon: 'tool' },
    { id: 'Interior Designers', label: 'Interior Designers & Modular', icon: 'brush' },
  ];
