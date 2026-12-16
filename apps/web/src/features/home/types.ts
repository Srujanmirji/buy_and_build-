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
  imageUrl?: string;
  /** "For sale", "Ready to move" — the chip on the photo. */
  badge: string;
  /** The listing's own page. */
  href: string;
}
