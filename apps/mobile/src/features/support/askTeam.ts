import type { SupportTopic } from '@buybuild/contracts/support-topics';
import type { OpenSupportTicketData } from '@buybuild/contracts/types';
import { dayWords } from '../../lib/dayWords.ts';

/** The rules of a message to our team, apart from the screens. The limits are the API's (support.service.ts). */
export const NAME_MAX = 120;
export const MESSAGE_MAX = 4000;
const MESSAGE_MIN = 10;

const TOPIC: SupportTopic = 'Materials & Sellers';

export interface TeamQuestion {
  name: string;
  email: string;
  phone: string;
  message: string;
}

export type QuestionErrors = Partial<Record<'name' | 'email' | 'message', string>>;

export function defaultQuestion(productName: string, pincode: string | null): string {
  const asked = `I would like a quote for: ${productName}.`;
  return pincode === null ? asked : `${asked} My pincode is ${pincode}.`;
}

export function questionErrors(
  { name, email, message }: TeamQuestion,
  messageMax = MESSAGE_MAX,
): QuestionErrors {
  const errors: QuestionErrors = {};
  const words = message.trim();
  if (name.trim() === '' || name.trim().length > NAME_MAX) errors.name = 'Tell us your name.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))
    errors.email = 'Enter an email address we can reply to.';
  if (words.length < MESSAGE_MIN) errors.message = 'Tell us a little more about what you need.';
  else if (words.length > messageMax)
    errors.message = `Please keep it under ${messageMax} characters.`;
  return errors;
}

const aboutLine = (code: string) => `About request ${code}.\n\n`;

/** A second message about one request says which, so the person need not copy the number. */
export const withRequestNumber = (question: TeamQuestion, code: string | undefined): TeamQuestion =>
  code ? { ...question, message: `${aboutLine(code)}${question.message.trim()}` } : question;

/** What is left for the person's own words once that line is added. */
export const messageMaxAbout = (code: string | undefined): number =>
  MESSAGE_MAX - (code ? aboutLine(code).length : 0);

export function ticketRequest(
  { name, email, phone, message }: TeamQuestion,
  category: SupportTopic = TOPIC,
): OpenSupportTicketData['body'] {
  const own = phone.trim();
  return {
    name: name.trim(),
    email: email.trim(),
    message: message.trim(),
    category,
    ...(own ? { phone: own } : {}),
  };
}

/** "Sent today, 10:20 am", from the time the server stored it. */
export function sentWords(iso: string, now: Date): string {
  const sent = new Date(iso);
  const day = dayWords(iso, now);
  if (day === '') return '';
  const minutes = String(sent.getMinutes()).padStart(2, '0');
  const time = `${sent.getHours() % 12 || 12}:${minutes} ${sent.getHours() < 12 ? 'am' : 'pm'}`;
  return `Sent ${day === 'Today' || day === 'Yesterday' ? day.toLowerCase() : day}, ${time}`;
}
