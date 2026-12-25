import type { StickyActionChoice } from '../stickyAction.ts';

/**
 * Whether the page offers "Send a message" beside the reveal. Your own, a sold
 * or rented home and an owner who takes no agents do not. The server decides
 * in the end, and its refusal is shown in its words.
 */
export function canMessage(isAvailable: boolean, choice: StickyActionChoice['kind']): boolean {
  return isAvailable && choice !== 'none' && choice !== 'similar';
}

export function messageWords(poster: string, home: string) {
  // Mid-sentence "the plot", while "PG" and "4 BHK" keep their capitals.
  const about = home.replace(/^[A-Z](?=[a-z])/, (first) => first.toLowerCase());
  return {
    title: `Message the ${poster}`,
    sharing: `Sending shares your name and phone number with the ${poster} so they can call you back. It does not use a free reveal.`,
    sentTitle: `The ${poster} has your message`,
    sentWords: `It went with your name and number, so they can call you back about the ${about}.`,
  };
}
