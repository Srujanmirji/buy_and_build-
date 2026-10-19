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
  /** A real listing's own page; a sample's goes to the search. */
  href: string;
  /**
   * True for the homepage's stand-in listings, shown until real ones with
   * photos exist. Never true for anything that came from the server.
   */
  isSample?: boolean;
}
