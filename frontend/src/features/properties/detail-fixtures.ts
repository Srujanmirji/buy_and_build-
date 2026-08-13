import type { ContactState } from '@buybuild/ui/ContactPanel';

export interface PropertyConfiguration {
  name: string;
  area: string;
  startingPricePaise: number;
  pricePerSqftPaise: number;
  availability: 'Available' | 'Limited';
}

export interface PropertyDetail {
  slug: string;
  title: string;
  builder: string;
  locality: string;
  city: string;
  imageUrl: string;
  galleryImages: string[];
  startingPricePaise: number;
  pricePerSqftPaise: number;
  areaRange: string;
  configuration: string;
  status: string;
  possession: string;
  reraNumber: string;
  overview: string;
  configurations: PropertyConfiguration[];
  amenities: string[];
  highlights: string[];
  nearby: Array<{ name: string; distance: string }>;
  contactState: ContactState;
}

export const PROPERTY_DETAILS: PropertyDetail[] = [
  {
    slug: 'lodha-bellevue',
    title: '3 & 4 BHK Luxury Apartments in Lodha Bellevue',
    builder: 'Lodha Group',
    locality: 'HITEC City',
    city: 'Hyderabad',
    imageUrl: '/lodha_bellevue.jpg',
    galleryImages: [
      '/lodha_bellevue.jpg',
      '/prestige_high_fields.jpg',
      '/hd_architectural_villa.jpg',
      '/user_villa_bg.jpg',
    ],
    startingPricePaise: 3500000000,
    pricePerSqftPaise: 1944400,
    areaRange: '1,800 – 2,400 sq.ft',
    configuration: '3 & 4 BHK',
    status: 'Under Construction',
    possession: 'December 2028',
    reraNumber: 'P02400004856',
    overview:
      'Lodha Bellevue is a landmark residential address in HITEC City, designed for families who value generous spaces, excellent connectivity and a refined urban lifestyle. The project pairs efficient 3 and 4 BHK layouts with landscaped open spaces, a full-service clubhouse and trusted Lodha construction quality.',
    configurations: [
      {
        name: '3 BHK Apartments',
        area: '1,800 – 2,000 sq.ft',
        startingPricePaise: 3150000000,
        pricePerSqftPaise: 1750000,
        availability: 'Available',
      },
      {
        name: '4 BHK Apartments',
        area: '2,200 – 2,400 sq.ft',
        startingPricePaise: 4050000000,
        pricePerSqftPaise: 1800000,
        availability: 'Limited',
      },
    ],
    amenities: [
      'Clubhouse',
      'Swimming Pool',
      'Gymnasium',
      'Landscaped Gardens',
      "Children's Play Area",
      'Multipurpose Court',
      '24×7 Security',
      'Power Backup',
    ],
    highlights: [
      'Spacious 3 and 4 BHK homes with efficient layouts',
      'World-class clubhouse and lifestyle amenities',
      'Landscaped open spaces and shaded walking trails',
      'Excellent connectivity to IT hubs and city centres',
      'High-quality construction with monitored delivery milestones',
    ],
    nearby: [
      { name: 'HITEC City Metro Station', distance: '2.5 km' },
      { name: 'Cyber Towers', distance: '3.0 km' },
      { name: 'Mindspace IT Park', distance: '3.5 km' },
      { name: 'Inorbit Mall', distance: '3.8 km' },
      { name: 'Gachibowli Financial District', distance: '6.5 km' },
      { name: 'Rajiv Gandhi International Airport', distance: '32 km' },
    ],
    contactState: { status: 'locked' },
  },
  {
    slug: 'prestige-high-fields',
    title: '3 BHK Independent Luxury Villa',
    builder: 'Prestige High Fields',
    locality: 'Gachibowli',
    city: 'Hyderabad',
    imageUrl: '/prestige_high_fields.jpg',
    galleryImages: [
      '/prestige_high_fields.jpg',
      '/hd_architectural_villa.jpg',
      '/user_villa_bg.jpg',
    ],
    startingPricePaise: 2500000000,
    pricePerSqftPaise: 1623300,
    areaRange: '1,540 sq.ft',
    configuration: '3 BHK Villa',
    status: 'Ready to Move',
    possession: 'Immediate',
    reraNumber: 'P02400003192',
    overview:
      'A private three-bedroom villa in a gated Gachibowli community with contemporary interiors, generous natural light and quick access to Hyderabad’s financial district.',
    configurations: [
      {
        name: '3 BHK Villa',
        area: '1,540 sq.ft',
        startingPricePaise: 2500000000,
        pricePerSqftPaise: 1623300,
        availability: 'Limited',
      },
    ],
    amenities: ['Clubhouse', 'Gymnasium', 'Landscaped Gardens', '24×7 Security'],
    highlights: [
      'Ready-to-move gated community',
      'Private landscaped sit-out',
      'Near Financial District offices',
      'Dedicated covered parking',
    ],
    nearby: [
      { name: 'Financial District', distance: '1.8 km' },
      { name: 'Oakridge International School', distance: '3.1 km' },
      { name: 'Continental Hospitals', distance: '4.4 km' },
    ],
    contactState: { status: 'locked' },
  },
];

export function getPropertyDetail(slug: string | undefined) {
  return PROPERTY_DETAILS.find((property) => property.slug === slug);
}
