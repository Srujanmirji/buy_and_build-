import type { ContactState } from '@buybuild/ui/ContactPanel';

export interface FeaturedMaterial {
  id: string;
  name: string;
  specification: string;
  pricePaise: number;
  unit: string;
  isVerified: boolean;
  isSale?: boolean;
  imageUrl?: string;
}

export interface FeaturedProperty {
  id: string;
  title: string;
  locality: string;
  city: string;
  pricePaise: number | null;
  bedrooms?: number | null;
  /** Null when the lister did not give one — shown as nothing, never 0. */
  areaSqft: number | null;
  propertyType: 'Buy' | 'Rent';
  isVerified: boolean;
  contactState: ContactState;
  ownerName: string;
  imageUrl?: string;
}

export interface FeaturedService {
  id: string;
  name: string;
  category: string;
  locality: string;
  city: string;
  ratingSum: number;
  ratingCount: number;
  experienceYears: number;
  isVerified: boolean;
  contactState: ContactState;
  ownerName: string;
  imageUrl?: string;
}
