import type { ContactState } from '@buybuild/ui/ContactPanel';

export interface ServiceProvider {
  id: string;
  name: string;
  category: 'Architects' | 'Plumbers' | 'Electricians' | 'Contractors';
  locality: string;
  city: string;
  ratingSum: number;
  ratingCount: number;
  experienceYears: number;
  projectsCompleted: number;
  isVerified: boolean;
  ownerName: string;
  contactState: ContactState;
}
