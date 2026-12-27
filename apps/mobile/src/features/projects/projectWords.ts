import type { ProjectCard } from '@buybuild/contracts/types';
import { formatPropertyPrice } from '@buybuild/utils/formatters';

const CONSTRUCTION: Record<ProjectCard['constructionStatus'], string> = {
  upcoming: 'new launch',
  under_construction: 'under construction',
  ready: 'ready to move',
};
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "₹45 L to ₹1.2 Cr", one end if that is all the builder gave, else a plain phrase. */
function priceRange(from?: number | null, to?: number | null): string {
  if (from != null && to != null && to !== from) return `${formatPropertyPrice(from)} to ${formatPropertyPrice(to)}`;
  const one = from ?? to;
  return one != null ? formatPropertyPrice(one) : 'Price on request';
}

/** "Dec 2028" from a YYYY-MM-DD date, read without time zones; null when not given. */
export function monthYear(date: string | null | undefined): string | null {
  const match = date ? /^(\d{4})-(\d{2})/.exec(date) : null;
  const month = match ? MONTHS[Number(match[2]) - 1] : undefined;
  return match && month ? `${month} ${match[1]}` : null;
}

/** The counts on offer as the website says them: 0 is "1 RK", 4 and over is "4+". */
export function roomCounts(bedrooms: readonly number[]): { isStudio: boolean; rooms: string[] } {
  return {
    isStudio: bedrooms.includes(0),
    rooms: [...new Set(bedrooms.filter((n) => n > 0).map((n) => (n >= 4 ? '4+' : String(n))))],
  };
}

export interface ProjectCardWords {
  price: string;
  /** "2, 3 BHK, under construction" */
  facts: string;
  /** "Gokul Road, Hubballi" */
  place: string;
  builder: string;
  /** "Possession Dec 2028" */
  possession: string | null;
  /** "Under construction" */
  stage: string;
}

/** A project card's lines. */
export function projectWords(project: ProjectCard): ProjectCardWords {
  const { isStudio, rooms } = roomCounts(project.bedrooms);
  const sizes = [isStudio ? '1 RK' : null, rooms.length > 0 ? `${rooms.join(', ')} BHK` : null];
  const stage = CONSTRUCTION[project.constructionStatus];
  const facts = [...sizes, stage].filter(Boolean).join(', ');
  const handover = monthYear(project.possessionDate);
  return {
    price: priceRange(project.pricePaiseFrom, project.pricePaiseTo),
    facts: facts.charAt(0).toUpperCase() + facts.slice(1),
    place: [project.localityPublic, project.city].filter((part) => part.trim() !== '').join(', '),
    builder: `By ${project.builderName}`,
    possession: handover ? `Possession ${handover}` : null,
    stage: stage.charAt(0).toUpperCase() + stage.slice(1),
  };
}
