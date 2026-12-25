import type { ProjectCard } from '@buybuild/contracts/types';
import { formatPropertyPrice } from '@buybuild/utils/formatters';

const CONSTRUCTION: Record<string, string> = { ready: 'ready to move', under_construction: 'under construction' };

/** "₹45 L to ₹1.2 Cr", one end if that is all the builder gave, else a plain phrase. */
function priceRange(from?: number | null, to?: number | null): string {
  if (from != null && to != null && to !== from) return `${formatPropertyPrice(from)} to ${formatPropertyPrice(to)}`;
  const one = from ?? to;
  return one != null ? formatPropertyPrice(one) : 'Price on request';
}

/** A project card's lines: "2, 3 BHK, under construction" and "Gokul Road, Hubballi". */
export function projectWords(project: ProjectCard): { price: string; facts: string; place: string } {
  const bhk = project.bedrooms.length > 0 ? `${project.bedrooms.join(', ')} BHK` : null;
  const facts = [bhk, CONSTRUCTION[project.constructionStatus]].filter(Boolean).join(', ');
  return {
    price: priceRange(project.pricePaiseFrom, project.pricePaiseTo),
    facts: facts.charAt(0).toUpperCase() + facts.slice(1),
    place: [project.localityPublic, project.city].filter((part) => part.trim() !== '').join(', '),
  };
}
