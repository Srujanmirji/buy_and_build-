import type { ContactState } from '@buybuild/ui/ContactPanel';

export interface PropertyListing {
  id: string;
  title: string;
  locality: string;
  city: string;
  propertyType: 'Buy' | 'Rent';
  category: 'Villa' | 'Apartment' | 'Plot' | 'Commercial';
  pricePaise: number;
  areaSqft: number;
  bedrooms?: number;
  isVerified: boolean;
  ownerName: string;
  ownerType: 'Owner' | 'Agent' | 'Developer';
  contactState: ContactState;
}
