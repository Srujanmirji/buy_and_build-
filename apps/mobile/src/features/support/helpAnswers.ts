/** What people ask most, answered in the app. The facts are the website's own help answers (SupportPage.tsx) and this app's own buttons. */
export interface HelpAnswer {
  icon: 'phone' | 'home' | 'shop' | 'card' | 'flag';
  question: string;
  answer: string;
  /** Only while materials can be ordered. */
  needsOrdering?: boolean;
}

const ANSWERS: readonly HelpAnswer[] = [
  {
    icon: 'phone',
    question: 'Why can I not see a number?',
    answer:
      'Owners’ numbers stay hidden until a signed-in person asks for one, to stop spam. Every account can see a set number each month for free, and opening one you have already seen does not count again.',
  },
  {
    icon: 'home',
    question: 'How do I mark my home sold?',
    answer: 'Open You, then My listings. Find the home and tap Mark sold.',
  },
  {
    icon: 'shop',
    question: 'How do I ask a shop for a price?',
    answer: 'Open the material, check the price range for your pincode, then send the shop what you need.',
  },
  {
    icon: 'card',
    question: 'I paid but it did not work',
    answer:
      'If you paid twice, paid a different amount, or paid after the order was cancelled, we hold it and refund all of it. You do not need to ask. For anything else, write to us with your order number.',
    needsOrdering: true,
  },
  {
    icon: 'flag',
    question: 'Report a fake listing',
    answer: 'Open the home and tap Report. Our team looks at every report.',
  },
];

/** The answers with every word of the search in them, in the order asked most. */
export function findAnswers(search: string, isOrdering: boolean): HelpAnswer[] {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  return ANSWERS.filter(({ question, answer, needsOrdering }) => {
    const text = `${question} ${answer}`.toLowerCase();
    return (isOrdering || !needsOrdering) && words.every((word) => text.includes(word));
  });
}
