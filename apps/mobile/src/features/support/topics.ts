import type { SupportTopic } from '@buybuild/contracts/support-topics';
import { MATERIALS_ORDERING } from '../marketplace/materialsOrdering.ts';

/** What a message can be about, in the person's words, and the name our team files it under. */
export const TOPICS: readonly { label: string; topic: SupportTopic }[] = [
  { label: 'A home', topic: 'Property Listings' },
  MATERIALS_ORDERING ? { label: 'An order', topic: 'Orders & Delivery' } : { label: 'A shop', topic: 'Materials & Sellers' },
  { label: 'A worker', topic: 'Local Services' },
  { label: 'My account', topic: 'Account & Security' },
];

/** Our team's own name for a message, said the way the person chose it. */
export const topicWords = (category: string): string => TOPICS.find(({ topic }) => topic === category)?.label ?? category;
