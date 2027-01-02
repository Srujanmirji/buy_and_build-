import type { StickyActionChoice } from '../stickyAction.ts';

/**
 * Whether the page offers "Send a message" beside the reveal. Your own, a sold
 * or rented home and an owner who takes no agents do not. The server decides
 * in the end, and its refusal is shown in its words.
 */
export function canMessage(isAvailable: boolean, choice: StickyActionChoice['kind']): boolean {
  return isAvailable && !['none', 'similar', 'check_owner'].includes(choice);
}

export function messageWords(poster: string, home: string) {
  // "Industrial" and "Other residential" are kinds, not things a sentence can name.
  const named = home.replace(/^(Industrial|Hospitality|Other residential|Other commercial)\b/, 'property');
  // Mid-sentence "the plot", while "PG" and "4 BHK" keep their capitals.
  const about = named.replace(/^[A-Z](?=[a-z])/, (first) => first.toLowerCase());
  return {
    title: `Message the ${poster}`,
    sharing: `Sending shares your name and phone number with the ${poster} so they can call you back. It does not use a free reveal.`,
    sentTitle: `The ${poster} has your message`,
    sentWords: `It went with your name and number, so they can call you back about the ${about}.`,
  };
}
