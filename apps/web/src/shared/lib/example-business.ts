import type {
  MyInterest,
  ProviderInterestSummary,
  PublicProvider,
} from '@buybuild/contracts/types';

/**
 * Stand-ins for the business dashboard, My interests and the listing form on
 * the local dev server, whose database may not have the services tables yet.
 * Shown only in development and always labelled, like the example providers.
 */
export const EXAMPLE_NOTE = 'Example data — local preview only. Nothing here is saved.';

const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

export const exampleBusiness: PublicProvider = {
  id: '00000000-0000-4000-8000-000000000001',
  listingCode: 'EXAMPLE-1',
  businessName: 'Hubli Plumbing Works',
  category: 'plumbers',
  about: 'Leak repair · Bathroom fitting · Water tank',
  locality: 'Deshpande Nagar',
  city: 'Dharwad',
  pincode: '580001',
  experienceYears: 5,
  projectsCompleted: 200,
  ratingCount: 52,
  averageRating: 4.8,
  isVerified: true,
  publishedAt: null,
};

export const exampleSummary: ProviderInterestSummary = {
  thisMonth: 23,
  lastMonth: 14,
  thisWeek: 6,
  today: 2,
  topService: { name: 'Leak repair', count: 11 },
  topArea: { name: 'Vidyagiri', count: 9 },
  areas: [
    { name: 'Vidyagiri', count: 9 },
    { name: 'Saptapur', count: 6 },
    { name: 'Malmaddi', count: 4 },
    { name: 'Kalyan Nagar', count: 4 },
  ],
  recent: [
    { service: 'Leak repair', area: 'Vidyagiri', createdAt: minutesAgo(10) },
    { service: 'Bathroom fitting', area: 'Saptapur', createdAt: minutesAgo(60) },
    { service: 'Drainage', area: 'Malmaddi', createdAt: minutesAgo(180) },
    { service: 'Water tank', area: 'Kalyan Nagar', createdAt: minutesAgo(26 * 60) },
    { service: 'Leak repair', area: 'Saptapur', createdAt: minutesAgo(50 * 60) },
  ],
};

export const exampleInterests: MyInterest[] = [
  {
    listingCode: 'EXAMPLE-3',
    businessName: 'Vijay Plumbing Services',
    category: 'plumbers',
    service: 'Leak repair',
    createdAt: minutesAgo(9),
  },
  {
    listingCode: 'EXAMPLE-2',
    businessName: 'Patil Electrical Works',
    category: 'electricians',
    service: 'House wiring',
    createdAt: minutesAgo(26 * 60),
  },
  {
    listingCode: 'EXAMPLE-1',
    businessName: 'Shree Sai Constructions',
    category: 'contractors',
    service: 'House construction',
    createdAt: minutesAgo(3 * 24 * 60),
  },
];

/** The trades the form offers when the catalogue cannot be loaded locally. */
export const exampleCategories = [
  { slug: 'contractors', name: 'Civil contracting' },
  { slug: 'plumbers', name: 'Plumbing' },
  { slug: 'electricians', name: 'Electrical work' },
  { slug: 'painting', name: 'Painting' },
  { slug: 'interiors', name: 'Interior design' },
  { slug: 'carpenters', name: 'Carpentry' },
  { slug: 'pest_control', name: 'Pest control' },
  { slug: 'cleaning', name: 'Home cleaning' },
];

export const exampleAreas = [
  'Vidyagiri',
  'Saptapur',
  'Malmaddi',
  'Kalyan Nagar',
  'Deshpande Nagar',
];
