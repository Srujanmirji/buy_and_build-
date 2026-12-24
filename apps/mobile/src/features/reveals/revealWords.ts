/** The drawn words and meter of the reveal cards (boards Revealed and RevealLimit). Never a phone number. */

/** More bars than this would be slivers; the words still say how many. */
const MOST_BARS = 10;

/** One entry per reveal in the month, true while it is still to spend. Empty when there is no meter to draw. */
export function meterBars(remaining: number, quota: number | null): boolean[] {
  if (quota === null || quota < 1 || quota > MOST_BARS) return [];
  return Array.from({ length: quota }, (_, bar) => bar < remaining);
}

export function revealsLeft(remaining: number): string {
  return `${remaining} free ${remaining === 1 ? 'reveal' : 'reveals'} left this month`;
}

export function limitTitle(quota: number): string {
  return `You have used your ${quota === 1 ? 'free reveal' : `${quota} free reveals`} this month`;
}

export function seenLine(wasAlreadyRevealed: boolean, who: string): string {
  if (wasAlreadyRevealed) return 'You had this number already, so no reveal was used.';
  return `${who.charAt(0).toUpperCase()}${who.slice(1)} can see your name and number.`;
}

/** "Thanks — our team…" as page 2 draws it: two sentences, since the app's words carry no dashes. */
export function receiptWords(received: string): string {
  return received.replace(/ — (\w)/, (_, first: string) => `. ${first.toUpperCase()}`);
}
