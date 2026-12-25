import type { ExpertCard, ProfessionalDetail, PublicProvider } from '@buybuild/contracts/types';
import { zExpertType } from '@buybuild/contracts/schemas';
import { canonicalServiceType } from '@buybuild/contracts/service-taxonomy';
import {
  LOCKED_CONTACT,
  showExampleProviders,
  type ProviderContact,
  type ProviderEntry,
} from '../../shared/lib/provider-contact';
import { expertFilters, providerFilters } from '@buybuild/contracts/trade-catalogue';

/**
 * Example professionals for the services directory: stand-ins that let the
 * client try every service before real providers have listed.
 *
 * On by default on the local dev server. A production build shows them only
 * when it was built with VITE_SHOW_EXAMPLE_PROVIDERS=true — the Vercel demo —
 * and never in the test run, whose assertions are about real data. Either way
 * they appear only where the live search came back empty or failed, and every
 * card and profile says it is an example.
 */
export const showDirectoryExamples =
  showExampleProviders ||
  (import.meta.env.MODE !== 'test' && import.meta.env.VITE_SHOW_EXAMPLE_PROVIDERS === 'true');

interface ExampleWork {
  image?: string;
  project: string;
  services: { title: string; pricePaise: number; unit: string }[];
}

function handWritten(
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

/** The four original examples, with photos and fuller profiles. They lead the list. */
const featuredProviders: ProviderEntry[] = [
  handWritten(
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
  handWritten(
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
  handWritten(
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
  handWritten(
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

const featuredWork: Record<string, ExampleWork> = {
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
};

function handWrittenExpert(
  index: number,
  fields: Pick<PublicProvider, 'businessName' | 'about' | 'locality' | 'city'> & {
    rating: number;
    reviews: number;
    years: number;
    feePaise: number;
    profile: Pick<
      ExpertCard['profile'],
      'headline' | 'expertTypes' | 'specializations' | 'consultationModes' | 'languages'
    >;
  },
): ExpertCard {
  return expertCard({
    id: `example-expert-${index}`,
    listingCode: `EXAMPLE-E${index}`,
    verified: index !== 4,
    interestCount: [23, 9, 17, 6][index - 1] ?? 0,
    ...fields,
  });
}

function expertCard(fields: {
  id: string;
  listingCode: string;
  verified: boolean;
  interestCount: number;
  businessName: string;
  about?: string;
  locality: string;
  city: string;
  rating: number;
  reviews: number;
  years: number;
  feePaise: number;
  profile: Pick<
    ExpertCard['profile'],
    'headline' | 'expertTypes' | 'specializations' | 'consultationModes' | 'languages'
  >;
}): ExpertCard {
  return {
    provider: {
      id: fields.id,
      listingCode: fields.listingCode,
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
      isVerified: fields.verified,
      publishedAt: null,
      interestCount: fields.interestCount,
    },
    profile: {
      providerId: fields.id,
      isExpert: true,
      credentials: 'Example credentials.',
      isActive: true,
      ...fields.profile,
    },
    consultationFeePaise: fields.feePaise,
  };
}

const featuredExperts: ExpertCard[] = [
  handWrittenExpert(1, {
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
  handWrittenExpert(2, {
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
  handWrittenExpert(3, {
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
  handWrittenExpert(4, {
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

/** Which featured experts subscribed; the others are reached by reveal. */
const featuredExpertContacts: Record<string, ProviderContact> = {
  'EXAMPLE-E1': { state: 'public', phone: '+919800000021' },
  'EXAMPLE-E3': { state: 'public', phone: '+919800000023' },
};

// ---------------------------------------------------------------------------
// One example for every option in the client's Sheet1 catalogue, so whichever
// filter is picked there is something to see. Built from the catalogue itself:
// add an option there and it gets an example here.
// ---------------------------------------------------------------------------

const SURNAMES = [
  'Patil', 'Kulkarni', 'Desai', 'Hegde', 'Joshi', 'Naik', 'Gowda', 'Shetty',
  'Kamat', 'Bhat', 'Pujar', 'Hiremath', 'Angadi', 'Kadam', 'Jain', 'Mane',
];
const FIRST_NAMES = [
  'Sneha', 'Rahul', 'Kavya', 'Manjunath', 'Deepa', 'Suresh', 'Pooja', 'Vinay',
  'Asha', 'Kiran', 'Meera', 'Prakash', 'Nikhil', 'Lakshmi', 'Rohit', 'Shilpa',
];
const LOCALITIES = [
  'Vidyagiri', 'Saptapur', 'Malmaddi', 'Shrinagar', 'Kalyan Nagar', 'Sadhankeri',
  'Gandhinagar', 'Lakamanahalli',
];
const ACRONYMS = new Set(['AC', 'TV', 'CCTV', 'POP', 'B2B', 'HVAC', '2D', '3D']);

/** "WIRING & ELECRTICIAN" → "Wiring & Elecrtician"; acronyms stay upper case. */
function titleCase(label: string) {
  return label
    .trim()
    .split(/\s+/)
    .map((word) =>
      ACRONYMS.has(word.toUpperCase())
        ? word.toUpperCase()
        : word.charAt(0).toUpperCase() + word.slice(1).toLowerCase(),
    )
    .join(' ');
}

/** The trade word a business would carry in its name: "EXCAVATOR WITH OPERATOR" → "Excavator". */
function tradeWord(label: string, fallback: string) {
  const short = (text: string) =>
    titleCase(
      text
        .split('(')[0]!
        .split('/')[0]!
        .replace(/\bWITH OPERATORS?\b.*/i, '')
        .replace(/\b(TECHNICIANS?|TECHNITIANS?|CONTRACTORS?|OPERATORS?|WORKERS?)\b/gi, '')
        .replace(/\s{2,}/g, ' '),
    );
  const word = /^(CCTV )?B2B$/i.test(label.trim()) ? short(fallback) : short(label);
  return word.split(' ').length > 3 ? short(fallback) : word;
}

/** How a business of each kind names itself: by niche first, then by section. */
const SUFFIXES: Record<string, string[]> = {
  'CONSTRUCTION WORKERS': ['Works', 'Services'],
  'HOME REPAIRS': ['Services', 'Works'],
  'CONSTRUCTION EQUIPMENTS': ['Hire', 'Equipments'],
  'CONSTRUCTION CONTRACTORS': ['Contractors', 'Builders', 'Constructions'],
  'BUILD AND REPAIR': ['Works', 'Enterprises'],
  'HOME HYGIENE': ['Services', 'Care'],
  'APPLIANCE AND ELECTRONICS REPAIR': ['Services', 'Solutions'],
  EVENTS: ['Events', 'Studio'],
  TRAVEL: ['Travels', 'Services'],
};

/** What one job of each kind costs in the examples. Illustrative, never charged. */
const PRICES: Record<string, { pricePaise: number; unit: string }> = {
  'CONSTRUCTION WORKERS': { pricePaise: 800_00, unit: 'day' },
  'HOME REPAIRS': { pricePaise: 400_00, unit: 'visit' },
  'CONSTRUCTION EQUIPMENTS': { pricePaise: 1_800_00, unit: 'hour' },
  'CONSTRUCTION CONTRACTORS': { pricePaise: 150_00, unit: 'sq ft' },
  'APPLIANCE AND ELECTRONICS REPAIR': { pricePaise: 350_00, unit: 'visit' },
  'PACKERS AND MOVERS': { pricePaise: 6_000_00, unit: 'move' },
  'BANQUET HALLS': { pricePaise: 50_000_00, unit: 'day' },
};
const SECTION_PRICES: Record<string, { pricePaise: number; unit: string }> = {
  'HOME HYGIENE': { pricePaise: 1_200_00, unit: 'visit' },
  EVENTS: { pricePaise: 15_000_00, unit: 'event' },
  TRAVEL: { pricePaise: 2_500_00, unit: 'day' },
};
const DEFAULT_PRICE = { pricePaise: 1_000_00, unit: 'visit' };

const PHOTOS: Record<string, string> = {
  'CONSTRUCTION WORKERS': '/trade_contractor_banner.jpg',
  'CONSTRUCTION EQUIPMENTS': '/trade_contractor_banner.jpg',
  'CONSTRUCTION CONTRACTORS': '/hd_architectural_villa.jpg',
  'HOME REPAIRS': '/electrical_plumbing_works.jpg',
  'APPLIANCE AND ELECTRONICS REPAIR': '/repairs_technician_banner.jpg',
};

const listingSlug = (value: string) => value.toUpperCase().replace(/[^A-Z0-9]+/g, '-');
const phoneFor = (n: number) => `+9198000${String(n).padStart(5, '0')}`;

interface Generated {
  providers: ProviderEntry[];
  experts: ExpertCard[];
  work: Record<string, ExampleWork>;
  lockedPhones: Record<string, string>;
  expertContacts: Record<string, ProviderContact>;
}

/** Builds the catalogue examples. Pure, so tests can check coverage without the flag. */
export function buildCatalogueExamples(): Generated {
  const out: Generated = {
    providers: [],
    experts: [],
    work: {},
    lockedPhones: {},
    expertContacts: {},
  };
  const covered = new Set(featuredProviders.map(({ provider }) => provider.category));
  let n = 0;
  for (const section of providerFilters) {
    for (const niche of section.niches) {
      for (const option of niche.options) {
        if (option.all) continue;
        const category = canonicalServiceType(option.terms[0]!);
        if (covered.has(category)) continue;
        covered.add(category);
        n += 1;
        const sectionName = section.heading ?? '';
        const suffixes = SUFFIXES[niche.heading] ?? SUFFIXES[sectionName] ?? ['Services'];
        const trade = tradeWord(option.label, niche.heading);
        const serviceTitle = /^(CCTV )?B2B$/i.test(option.label.trim())
          ? `${titleCase(niche.heading)} for businesses`
          : titleCase(option.label);
        const listingCode = `EXAMPLE-${listingSlug(category)}`;
        const locality = LOCALITIES[n % LOCALITIES.length]!;
        const years = 3 + (n % 12);
        const subscribed = n % 3 === 1;
        out.providers.push({
          provider: {
            id: `example-${category}`,
            listingCode,
            businessName: `${SURNAMES[n % SURNAMES.length]} ${trade} ${suffixes[n % suffixes.length]}`,
            category,
            about: `Example ${serviceTitle.toLowerCase()} professional serving homes and sites around ${locality}.`,
            locality,
            city: 'Dharwad',
            pincode: '580001',
            experienceYears: years,
            projectsCompleted: years * 15,
            ratingCount: 8 + ((n * 13) % 50),
            averageRating: Math.round((4.2 + ((n * 7) % 8) / 10) * 10) / 10,
            isVerified: n % 5 !== 4,
            publishedAt: null,
            interestCount: (n * 5) % 30,
          },
          contact: subscribed ? { state: 'public', phone: phoneFor(n) } : LOCKED_CONTACT,
        });
        if (!subscribed) out.lockedPhones[listingCode] = phoneFor(n);
        out.work[listingCode] = {
          image: PHOTOS[niche.heading],
          project: `${serviceTitle}, ${locality}`,
          services: [
            {
              title: serviceTitle,
              ...(PRICES[niche.heading] ?? SECTION_PRICES[sectionName] ?? DEFAULT_PRICE),
            },
          ],
        };
      }
    }
  }

  const coveredTypes = new Set(
    featuredExperts.flatMap(({ profile }) => profile.expertTypes.map((t) => t.toLowerCase())),
  );
  let e = 0;
  for (const section of expertFilters) {
    for (const niche of section.niches) {
      for (const option of niche.options) {
        if (option.all) continue;
        // The catalogue's term for this option: a role from the expert-type
        // list where the client's label maps to one, otherwise the label.
        const term = option.terms[1] ?? titleCase(option.label);
        if (coveredTypes.has(term.toLowerCase())) continue;
        coveredTypes.add(term.toLowerCase());
        // Roles outside the API's closed list (astrologer, tax consultant) go
        // in specializations, which the directory's filter matches as well.
        const role = zExpertType.safeParse(term);
        const expertType = term;
        e += 1;
        const listingCode = `EXAMPLE-E-${listingSlug(expertType)}`;
        const locality = LOCALITIES[e % LOCALITIES.length]!;
        const feePaise = (8 + (e % 6) * 3) * 100_00;
        out.experts.push(
          expertCard({
            id: `example-expert-${listingSlug(expertType).toLowerCase()}`,
            listingCode,
            verified: e % 5 !== 4,
            interestCount: (e * 7) % 25,
            businessName: `${FIRST_NAMES[e % FIRST_NAMES.length]} ${SURNAMES[(e * 3) % SURNAMES.length]}`,
            about: `Example ${expertType.toLowerCase()} advising home owners and builders around ${locality}.`,
            locality,
            city: 'Dharwad',
            rating: Math.round((4.3 + ((e * 3) % 7) / 10) * 10) / 10,
            reviews: 6 + ((e * 11) % 40),
            years: 4 + (e % 14),
            feePaise,
            profile: {
              headline: titleCase(option.label),
              expertTypes: role.success ? [role.data] : [],
              specializations: [
                ...(role.success ? [] : [expertType]),
                ...(e % 2 ? ['Residential', 'Commercial'] : ['Residential']),
              ],
              consultationModes: e % 2 ? ['video', 'site_visit'] : ['video', 'chat'],
              languages: ['English', 'Kannada', ...(e % 3 === 0 ? ['Hindi'] : [])],
            },
          }),
        );
        const phone = `+9198001${String(e).padStart(5, '0')}`;
        if (e % 2 === 1) out.expertContacts[listingCode] = { state: 'public', phone };
        else out.lockedPhones[listingCode] = phone;
        out.work[listingCode] = {
          project: `${titleCase(option.label)} consultation, ${locality}`,
          services: [{ title: `${expertType} consultation`, pricePaise: feePaise, unit: 'hour' }],
        };
      }
    }
  }
  return out;
}

const generated = buildCatalogueExamples();

/** Every example provider: the featured four first, then one per catalogue service. */
export const exampleProviders: ProviderEntry[] = [...featuredProviders, ...generated.providers];

/** Every example expert advisor, likewise. */
export const exampleExperts: ExpertCard[] = [...featuredExperts, ...generated.experts];

const exampleWork: Record<string, ExampleWork> = { ...featuredWork, ...generated.work };
const expertContacts: Record<string, ProviderContact> = {
  ...featuredExpertContacts,
  ...generated.expertContacts,
};

/**
 * The locked examples' numbers, kept apart from the entries so a locked card's
 * props never carry one. Read only when the visitor presses reveal — the
 * stand-in for POST /leads/reveal.
 */
const lockedExamplePhones: Record<string, string> = {
  'EXAMPLE-2': '+919800000002',
  'EXAMPLE-4': '+919800000004',
  'EXAMPLE-E2': '+919800000022',
  'EXAMPLE-E4': '+919800000024',
  ...generated.lockedPhones,
};

export function findExampleProvider(listingCode: string | undefined): ProviderEntry | undefined {
  if (!showDirectoryExamples || !listingCode) return undefined;
  const provider = exampleProviders.find((entry) => entry.provider.listingCode === listingCode);
  if (provider) return provider;
  const expert = exampleExperts.find((card) => card.provider.listingCode === listingCode);
  return expert
    ? { provider: expert.provider, contact: expertContacts[listingCode] ?? LOCKED_CONTACT }
    : undefined;
}

export function revealExamplePhone(listingCode: string): string | null {
  if (!showDirectoryExamples) return null;
  return lockedExamplePhones[listingCode] ?? null;
}

const exampleReviews = [
  { rating: 5, body: 'Example review: arrived on time and explained the work clearly.' },
  { rating: 4, body: 'Example review: good finish, cleaned up after the job.' },
  { rating: 5, body: 'Example review: fair price and kept us updated every day.' },
];

/** A full example profile — services, a portfolio project and reviews. */
export function exampleProfessionalDetail(
  listingCode: string | undefined,
): ProfessionalDetail | undefined {
  const entry = findExampleProvider(listingCode);
  if (!entry) return undefined;
  const { provider } = entry;
  const work = exampleWork[provider.listingCode];
  const card = exampleExperts.find((item) => item.provider.listingCode === listingCode);
  return {
    provider,
    profile: card?.profile ?? null,
    portfolio: work?.image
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
  if (!showDirectoryExamples) return undefined;
  return exampleWork[listingCode]?.image;
}

/** What the card lists after the trade. Only the examples have services. */
export function providerServiceNames(listingCode: string): string[] {
  if (!showDirectoryExamples) return [];
  return exampleWork[listingCode]?.services.map((service) => service.title) ?? [];
}
