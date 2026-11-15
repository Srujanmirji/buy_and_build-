import type {
  ExpertCard,
  ProfessionalDetail,
  ProfessionalProfile,
  PublicProvider,
} from '@buybuild/contracts/types';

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
      isVerified: index !== 4,
      publishedAt: null,
      interestCount: [23, 9, 17, 6][index - 1] ?? 0,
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
  return (
    exampleProviders.find((entry) => entry.provider.listingCode === listingCode) ??
    exampleExperts
      .map((card): ProviderEntry => ({
        provider: card.provider,
        contact: exampleExpertContacts[card.provider.listingCode] ?? LOCKED_CONTACT,
      }))
      .find((entry) => entry.provider.listingCode === listingCode)
  );
}

function exampleExpert(
  index: number,
  fields: Pick<PublicProvider, 'businessName' | 'about' | 'locality' | 'city'> & {
    rating: number;
    reviews: number;
    years: number;
    feePaise: number;
    profile: Pick<
      ProfessionalProfile,
      'headline' | 'expertTypes' | 'specializations' | 'consultationModes' | 'languages'
    >;
  },
): ExpertCard {
  const id = `example-expert-${index}`;
  return {
    provider: {
      id,
      listingCode: `EXAMPLE-E${index}`,
      businessName: fields.businessName,
      category: 'expert_advisory',
      about: fields.about,
      locality: fields.locality,
      city: fields.city,
      pincode: '580001',
      experienceYears: fields.years,
      projectsCompleted: fields.years * 12,
      ratingCount: fields.reviews,
      averageRating: fields.rating,
      isVerified: index !== 4,
      publishedAt: null,
      interestCount: [23, 9, 17, 6][index - 1] ?? 0,
    },
    profile: {
      providerId: id,
      isExpert: true,
      credentials: 'Example credentials.',
      isActive: true,
      ...fields.profile,
    },
    consultationFeePaise: fields.feePaise,
  };
}

/** Which example experts subscribed; the others are reached by reveal. */
const exampleExpertContacts: Record<string, ProviderContact> = {
  'EXAMPLE-E1': { state: 'public', phone: '+919800000021' },
  'EXAMPLE-E3': { state: 'public', phone: '+919800000023' },
};

/** Stand-in expert advisors for the dev server, like exampleProviders. */
export const exampleExperts: ExpertCard[] = [
  exampleExpert(1, {
    businessName: 'Ananya Rao',
    about: 'Example architect for homes and villas, from first sketches to approved plans.',
    locality: 'Vidyagiri',
    city: 'Dharwad',
    rating: 4.9,
    reviews: 32,
    years: 11,
    feePaise: 1_500_00,
    profile: {
      headline: 'Residential architect',
      expertTypes: ['Architect'],
      specializations: ['Residential', 'Vastu', 'Sustainable'],
      consultationModes: ['video', 'site_visit'],
      languages: ['English', 'Kannada'],
    },
  }),
  exampleExpert(2, {
    businessName: 'Ravi Desai',
    about: 'Example structural engineer who checks designs, foundations and old buildings.',
    locality: 'Saptapur',
    city: 'Dharwad',
    rating: 4.8,
    reviews: 24,
    years: 12,
    feePaise: 2_000_00,
    profile: {
      headline: 'Structural safety and design checks',
      expertTypes: ['Structural Engineer', 'Civil Engineer'],
      specializations: ['Commercial', 'Residential Construction', 'Renovation & Redevelopment'],
      consultationModes: ['video', 'chat', 'site_visit'],
      languages: ['English', 'Hindi', 'Kannada'],
    },
  }),
  exampleExpert(3, {
    businessName: 'Priya Shah',
    about: 'Example interior designer for homes, offices and modular kitchens.',
    locality: 'Shrinagar',
    city: 'Dharwad',
    rating: 4.7,
    reviews: 28,
    years: 8,
    feePaise: 1_000_00,
    profile: {
      headline: 'Homes and office interiors',
      expertTypes: ['Interior Designer'],
      specializations: ['Residential Interior Design', 'Modular Kitchen Design'],
      consultationModes: ['video', 'chat'],
      languages: ['English', 'Gujarati'],
    },
  }),
  exampleExpert(4, {
    businessName: 'Arjun Kulkarni',
    about: 'Example project consultant who plans budgets, timelines and contractors.',
    locality: 'Malmaddi',
    city: 'Dharwad',
    rating: 4.6,
    reviews: 18,
    years: 9,
    feePaise: 1_200_00,
    profile: {
      headline: 'Project planning and budgets',
      expertTypes: ['Construction Consultant', 'Project Manager'],
      specializations: ['Turnkey Construction Projects', 'Residential Construction'],
      consultationModes: ['video', 'site_visit'],
      languages: ['English', 'Kannada', 'Marathi'],
    },
  }),
];

/**
 * The locked examples' numbers, kept apart from exampleProviders so a locked
 * card's props never carry one. Read only when the visitor presses reveal —
 * the stand-in for POST /leads/reveal.
 */
const lockedExamplePhones: Record<string, string> = {
  'EXAMPLE-2': '+919800000002',
  'EXAMPLE-4': '+919800000004',
  'EXAMPLE-E2': '+919800000022',
  'EXAMPLE-E4': '+919800000024',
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

Object.assign(exampleWork, {
  'EXAMPLE-E1': {
    image: '/buildright_architects.jpg',
    project: 'Courtyard house, Vidyagiri',
    services: [{ title: 'Design consultation', pricePaise: 1_500_00, unit: 'hour' }],
  },
  'EXAMPLE-E2': {
    image: '/trade_contractor_banner.jpg',
    project: 'Structural audit, Saptapur',
    services: [{ title: 'Structural assessment', pricePaise: 2_000_00, unit: 'visit' }],
  },
  'EXAMPLE-E3': {
    image: '/priya_tech_services.jpg',
    project: 'Office interiors, Shrinagar',
    services: [{ title: 'Interior consultation', pricePaise: 1_000_00, unit: 'hour' }],
  },
  'EXAMPLE-E4': {
    image: '/hero-architecture.png',
    project: 'Duplex build plan, Malmaddi',
    services: [{ title: 'Project planning session', pricePaise: 1_200_00, unit: 'hour' }],
  },
});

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
  const expertCard = exampleExperts.find((card) => card.provider.listingCode === listingCode);
  return {
    provider,
    profile: expertCard?.profile ?? null,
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

/**
 * A photo for the card. Providers have no photo field yet, so only the
 * examples have one; everyone else gets their initials tile.
 */
export function providerPhoto(listingCode: string): string | undefined {
  if (!showExampleProviders) return undefined;
  return exampleWork[listingCode]?.image;
}

/** What the card lists after the trade. Only the examples have services. */
export function providerServiceNames(listingCode: string): string[] {
  if (!showExampleProviders) return [];
  return exampleWork[listingCode]?.services.map((service) => service.title) ?? [];
}
