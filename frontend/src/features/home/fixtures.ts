import type { FeaturedMaterial, FeaturedProperty, FeaturedService } from './types';

export const FEATURED_MATERIALS: FeaturedMaterial[] = [
  {
    id: 'mat-1',
    name: 'UltraTech Super Cement',
    specification: '50kg Bag • OPC 53 Grade',
    pricePaise: 38000, // ₹380
    unit: 'bag',
    isVerified: true,
    isSale: true,
    imageUrl: '/ultratech_cement_bags.jpg',
  },
  {
    id: 'mat-2',
    name: 'Jindal Panther TMT Steel',
    specification: '12mm Fe550D High Ductility',
    pricePaise: 5200, // ₹52
    unit: 'kg',
    isVerified: true,
    imageUrl: '/jindal_tmt_steel.jpg',
  },
  {
    id: 'mat-3',
    name: 'CenturyPly Club Prime Plywood',
    specification: '19mm BWP Waterproof Grade',
    pricePaise: 125000, // ₹1,250
    unit: 'sheet',
    isVerified: true,
    imageUrl: '/centuryply_plywood.jpg',
  },
];

export const FEATURED_PROPERTIES: FeaturedProperty[] = [
  {
    id: 'prop-1',
    title: '3 BHK Modern Independent Villa',
    locality: 'Gokul Road',
    city: 'Hubballi',
    pricePaise: 850000000, // ₹85,000,000 -> ₹85 Lakhs
    areaSqft: 2100,
    propertyType: 'Buy',
    isVerified: true,
    ownerName: 'Suresh Kulkarni',
    imageUrl: '/prestige_high_fields.jpg',
    contactState: { status: 'locked' }, // Locked contact — phone number is absent
  },
  {
    id: 'prop-2',
    title: 'Prime Commercial Office Space',
    locality: 'Vidyanagar',
    city: 'Hubballi',
    pricePaise: 3500000, // ₹35,000 / month
    areaSqft: 1400,
    propertyType: 'Rent',
    isVerified: true,
    ownerName: 'Mahesh Patil',
    imageUrl: '/commercial_office_space.jpg',
    contactState: {
      status: 'unlocked',
      phone: '+91 98450 12345',
      revealQuotaRemaining: 4,
    },
  },
];

export const FEATURED_SERVICES: FeaturedService[] = [
  {
    id: 'srv-1',
    name: 'BuildRight Architects & Contractors',
    category: 'Architectural & Turnkey Construction',
    locality: 'Keshwapur',
    city: 'Hubballi',
    ratingSum: 245,
    ratingCount: 50, // Average 4.9
    experienceYears: 8,
    ownerName: 'Priya Sharma',
    imageUrl: '/buildright_architects.jpg',
    contactState: { status: 'locked' }, // Locked contact — phone number is absent
  },
  {
    id: 'srv-2',
    name: 'Hubli Electrical & Plumbing Works',
    category: 'Certified Plumbing & Electrical Services',
    locality: 'Deshpande Nagar',
    city: 'Hubballi',
    ratingSum: 192,
    ratingCount: 40, // Average 4.8
    experienceYears: 12,
    ownerName: 'Anil Deshmukh',
    imageUrl: '/electrical_plumbing_works.jpg',
    contactState: {
      status: 'public',
      phone: '+91 94480 67890',
    },
  },
];
