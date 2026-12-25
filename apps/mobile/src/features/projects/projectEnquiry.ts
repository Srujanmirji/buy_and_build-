/** A written question to a project's builder: the rules, and what survives signing in. */
export const ENQUIRY_MIN = 10;
export const ENQUIRY_MAX = 1000;

export function enquiryProblem(message: string): string | null {
  return message.trim().length < ENQUIRY_MIN ? `Write at least ${ENQUIRY_MIN} characters.` : null;
}

export const enquiryCount = (message: string) => `${message.length} of 1,000 characters`;

interface HeldQuestion {
  code: string;
  message: string;
  /** The session's count when it was held, so a sign-out since then discards it. */
  signOutCount: number;
}

// In memory only, as `marketplace/enquiryHold.ts` does it: what was typed, and nothing that sends it.
let held: HeldQuestion | null = null;

export function holdQuestion(question: HeldQuestion): void {
  held = question;
}

/** Hands it back once, and only to the project that was being asked about. */
export function takeQuestion(code: string, signOutCount: number): string | null {
  if (held?.code !== code) return null;
  const found = held;
  held = null;
  return found.signOutCount === signOutCount ? found.message : null;
}
