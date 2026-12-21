/**
 * A product description as a list of parts.
 *
 * Descriptions are plain text, so an admin can type one and the phone app can
 * print it as it is. A paragraph whose first line is one of these headings
 * becomes that part of the page; any other paragraph is ordinary text.
 */
const HEADINGS = {
  'best for': 'best',
  'suggested uses': 'best',
  'not the best choice for': 'avoid',
  'buy n build tip': 'tip',
  'how to use it': 'text',
  'how to store it': 'text',
  'before you buy': 'text',
} as const;

export interface DescriptionSection {
  kind: 'best' | 'avoid' | 'tip' | 'text';
  /** Null for text with no heading of its own. */
  title: string | null;
  lines: string[];
}

function isHeading(line: string): line is keyof typeof HEADINGS {
  return Object.hasOwn(HEADINGS, line);
}

export function descriptionSections(description: string): DescriptionSection[] {
  return description
    .split(/\n{2,}/)
    .filter((block) => block.trim() !== '')
    .map((block) => {
      const [first = '', ...rest] = block.split('\n');
      const title = first.trim().replace(/:$/, '');
      const key = title.toLowerCase();
      if (rest.length === 0 || !isHeading(key)) return { kind: 'text', title: null, lines: [block] };
      return { kind: HEADINGS[key], title, lines: rest.map((line) => line.replace(/^\s*[-•]\s+/, '').trim()) };
    });
}
