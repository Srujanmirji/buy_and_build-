import type { ProfessionalDetail, PublicProvider } from '@buybuild/contracts/types';

/**
 * How a provider's number may reach the page.
 *
 * Locked has no phone field on purpose: a number that is not in the props
 * cannot leak through them, however the card is styled. Public is a provider
 * who subscribed to show their number, which anyone may then see.
 *
 * ponytail: the API has no provider subscription yet, so every live provider
 * is locked. When it does, this belongs in packages/contracts/openapi.yaml and
 * the search response, not here.
 */
export type ProviderContact = { state: 'locked' } | { state: 'public'; phone: string };

export const LOCKED_CONTACT: ProviderContact = { state: 'locked' };

export interface ProviderEntry {
  provider: PublicProvider;
  contact: ProviderContact;
}

function example(
  index: number,
  fields: Pick<PublicProvider, 'businessName' | 'category' | 'about' | 'locality'> & {
    rating: number;
    reviews: number;
    years: number;
  },
  contact: ProviderContact,
): ProviderEntry {
  return {
    provider: {
      id: `example-${index}`,
      listingCode: `EXAMPLE-${index}`,
      businessName: fields.businessName,
      category: fields.category,
      about: fields.about,
      locality: fields.locality,
      city: 'Dharwad',
      pincode: '580001',
      experienceYears: fields.years,
      projectsCompleted: fields.years * 20,
      ratingCount: fields.reviews,
      averageRating: fields.rating,
      isVerified: index % 2 === 1,
      publishedAt: null,
    },
    contact,
  };
}

/**
 * Whether the example providers may appear: the local dev server only. Not a
 * production build, and not the test run, whose assertions are about real data.
 */
export const showExampleProviders = import.meta.env.DEV && import.meta.env.MODE !== 'test';

/**
 * Stand-ins for the local dev server, which has no providers to show. Shown
 * only when showExampleProviders is true; the numbers are not real.
 */
export const exampleProviders: ProviderEntry[] = [
  example(
    1,
    {
      businessName: 'Shree Sai Constructions',
      category: 'contractors',
      about: 'Example civil contractor for new homes, extensions and renovation work.',
      locality: 'Vidyagiri',
      rating: 4.8,
      reviews: 52,
      years: 10,
    },
    { state: 'public', phone: '+919800000001' },
  ),
  example(
    2,
    {
      businessName: 'Vijay Plumbing Services',
      category: 'plumbers',
      about: 'Example plumber for bathroom fittings, leak repairs and water tanks.',
      locality: 'Saptapur',
      rating: 4.6,
      reviews: 38,
      years: 8,
    },
    LOCKED_CONTACT,
  ),
  example(
    3,
    {
      businessName: 'Patil Electrical Works',
      category: 'electricians',
      about: 'Example electrician for house wiring, lighting and electrical repairs.',
      locality: 'Malmaddi',
      rating: 4.7,
      reviews: 41,
      years: 7,
    },
    { state: 'public', phone: '+919800000003' },
  ),
  example(
    4,
    {
      businessName: 'Priya Interiors',
      category: 'interiors',
      about: 'Example interior designer for home interiors and modular kitchens.',
      locality: 'Shrinagar',
      rating: 4.7,
      reviews: 22,
      years: 6,
    },
    LOCKED_CONTACT,
  ),
];

export function findExampleProvider(listingCode: string | undefined) {
  if (!showExampleProviders) return undefined;
  return exampleProviders.find((entry) => entry.provider.listingCode === listingCode);
}

/**
 * The locked examples' numbers, kept apart from exampleProviders so a locked
 * card's props never carry one. Read only when the visitor presses reveal —
 * the stand-in for POST /leads/reveal.
 */
const lockedExamplePhones: Record<string, string> = {
  'EXAMPLE-2': '+919800000002',
  'EXAMPLE-4': '+919800000004',
};

export function revealExamplePhone(listingCode: string): string | null {
  if (!showExampleProviders) return null;
  return lockedExamplePhones[listingCode] ?? null;
}

const exampleWork: Record<
  string,
  {
    image: string;
    project: string;
    services: { title: string; pricePaise: number; unit: string }[];
  }
> = {
  'EXAMPLE-1': {
    image: '/hd_architectural_villa.jpg',
    project: 'Two-storey villa, Vidyagiri',
    services: [
      { title: 'House construction', pricePaise: 1_800_00, unit: 'sq ft' },
      { title: 'Renovation and extension', pricePaise: 1_200_00, unit: 'sq ft' },
    ],
  },
  'EXAMPLE-2': {
    image: '/electrical_plumbing_works.jpg',
    project: 'Bathroom refit, Saptapur',
    services: [
      { title: 'Leak repair', pricePaise: 350_00, unit: 'visit' },
      { title: 'Bathroom fitting', pricePaise: 2_500_00, unit: 'bathroom' },
    ],
  },
  'EXAMPLE-3': {
    image: '/ramesh_electrician.jpg',
    project: 'Full rewiring, Malmaddi',
    services: [
      { title: 'House wiring', pricePaise: 45_00, unit: 'point' },
      { title: 'Electrical repair', pricePaise: 300_00, unit: 'visit' },
    ],
  },
  'EXAMPLE-4': {
    image: '/priya_tech_services.jpg',
    project: 'Modular kitchen, Shrinagar',
    services: [
      { title: 'Interior planning', pricePaise: 5_000_00, unit: 'room' },
      { title: 'Modular kitchen', pricePaise: 1_500_00, unit: 'sq ft' },
    ],
  },
};

const exampleReviews = [
  { rating: 5, body: 'Example review: arrived on time and explained the work clearly.' },
  { rating: 4, body: 'Example review: good finish, cleaned up after the job.' },
  { rating: 5, body: 'Example review: fair price and kept us updated every day.' },
];

/** A full example profile — services, a portfolio project and reviews — for the dev server. */
export function exampleProfessionalDetail(
  listingCode: string | undefined,
): ProfessionalDetail | undefined {
  const entry = findExampleProvider(listingCode);
  if (!entry) return undefined;
  const { provider } = entry;
  const work = exampleWork[provider.listingCode];
  return {
    provider,
    profile: null,
    portfolio: work
      ? [
          {
            id: `${provider.id}-project`,
            providerId: provider.id,
            title: work.project,
            description: 'Example project. Photos and details are illustrative.',
            imageUrl: work.image,
            category: provider.category,
            year: 2026,
            city: provider.city,
          },
        ]
      : [],
    offerings: (work?.services ?? []).map((service, index) => ({
      id: `${provider.id}-service-${index}`,
      providerId: provider.id,
      providerCode: provider.listingCode,
      providerName: provider.businessName,
      serviceId: provider.category,
      title: service.title,
      pricePaise: service.pricePaise,
      unit: service.unit,
      inclusions: 'Example service.',
      pincodes: provider.pincode ? [provider.pincode] : [],
      isActive: true,
      slots: [],
    })),
    reviews: exampleReviews.map((review, index) => ({
      id: `${provider.id}-review-${index}`,
      ...review,
    })),
  };
}
