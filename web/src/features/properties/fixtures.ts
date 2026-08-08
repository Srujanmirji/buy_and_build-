import type { PropertyListing } from './types';

export const PROPERTY_LISTINGS: PropertyListing[] = [
  {
    id: 'prop-101',
    title: '3 BHK Independent Luxury Villa',
    locality: 'Gokul Road',
    city: 'Hubballi',
    propertyType: 'Buy',
    category: 'Villa',
    pricePaise: 850000000, // ₹85,000,000 -> ₹85 Lakhs
    areaSqft: 2100,
    bedrooms: 3,
    isVerified: true,
    ownerName: 'Suresh Kulkarni',
    ownerType: 'Owner',
    contactState: { status: 'locked' }, // Locked contact — no phone property in type or DOM
  },
  {
    id: 'prop-102',
    title: 'Modern 2 BHK Gated Community Apartment',
    locality: 'Vidyanagar',
    city: 'Hubballi',
    propertyType: 'Buy',
    category: 'Apartment',
    pricePaise: 520000000, // ₹52 Lakhs
    areaSqft: 1250,
    bedrooms: 2,
    isVerified: true,
    ownerName: 'Anand Joshi',
    ownerType: 'Owner',
    contactState: { status: 'locked' },
  },
  {
    id: 'prop-103',
    title: 'Prime Commercial Office & Showroom Space',
    locality: 'Keshwapur',
    city: 'Hubballi',
    propertyType: 'Rent',
    category: 'Commercial',
    pricePaise: 4500000, // ₹45,000 / month
    areaSqft: 1600,
    isVerified: true,
    ownerName: 'Mahesh Patil',
    ownerType: 'Developer',
    contactState: {
      status: 'unlocked',
      phone: '+91 98450 12345',
      revealQuotaRemaining: 4,
    },
  },
  {
    id: 'prop-104',
    title: 'NA Residential Corner Plot (30x40)',
    locality: 'Unkal',
    city: 'Hubballi',
    propertyType: 'Buy',
    category: 'Plot',
    pricePaise: 360000000, // ₹36 Lakhs
    areaSqft: 1200,
    isVerified: true,
    ownerName: 'Rajesh Hiremath',
    ownerType: 'Owner',
    contactState: {
      status: 'public',
      phone: '+91 94481 99000',
    },
  },
];
