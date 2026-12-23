/**
 * What somebody can ask our help desk about.
 *
 * The forms send one of these, the API stores it as it is, and staff read it on
 * the ticket. One list, because the form once offered topics the API did not
 * know, and every one of them was filed as "General Query".
 *
 * Add to it freely; tickets already stored keep the topic they were given.
 */
export const SUPPORT_TOPICS = [
  'General Query',
  'Property Listings',
  'Materials & Sellers',
  'Local Services',
  'Orders & Delivery',
  'Payments & Pricing',
  'Seller Help',
  'Account & Security',
] as const;

export type SupportTopic = (typeof SUPPORT_TOPICS)[number];

export function isSupportTopic(value: string): value is SupportTopic {
  return (SUPPORT_TOPICS as readonly string[]).includes(value);
}
