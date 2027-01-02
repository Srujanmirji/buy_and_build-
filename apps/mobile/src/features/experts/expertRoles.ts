import { expertFilters } from '@buybuild/contracts/trade-catalogue';
import type { IconName } from '../ui/Icon.tsx';
import type { PictureName } from '../ui/pictures.ts';

export interface ExpertRole {
  /** In the list's address: `/experts?type=tax`. */
  id: string;
  /** What the website's onboarding saves, so what the search matches. */
  term: string;
  /** "Civil engineers", on a tile. */
  label: string;
  /** "Civil engineer", on an expert. */
  one: string;
  icon: IconName;
  /** The first three have a photo of the work, never of a listed expert. */
  picture?: PictureName;
}

const role = (
  id: string,
  term: string,
  label: string,
  one: string,
  icon: IconName,
  picture?: PictureName,
): ExpertRole => ({ id, term, label, one, icon, ...(picture ? { picture } : {}) });

/**
 * The website's seventeen kinds of expert, in the order the board draws them:
 * three with a photo, four chips, then the rest behind "View all".
 */
export const EXPERT_ROLES: readonly ExpertRole[] = [
  role('civil', 'Civil Engineer', 'Civil engineers', 'Civil engineer', 'truss', 'contractors'),
  role('architects', 'Architect', 'Architects', 'Architect', 'document', 'architects'),
  role('surveyors', 'Quantity Surveyor', 'Surveyors', 'Surveyor', 'area', 'plot'),
  role('tax', 'Tax Consultants', 'Tax consultants', 'Tax consultant', 'calculator'),
  role('legal', 'Legal / Compliance Consultant', 'Legal consultants', 'Legal consultant', 'scale'),
  role('valuers', 'Valuation Engineer', 'Property valuators', 'Property valuator', 'rupee'),
  role('structural', 'Structural Engineer', 'Structural engineers', 'Structural engineer', 'truss'),
  role('site', 'Site Engineer', 'Site supervisors', 'Site supervisor', 'building'),
  role(
    'geotechnical',
    'Geotechnical Engineer',
    'Geotechnical engineers',
    'Geotechnical engineer',
    'floors',
  ),
  role('hvac', 'HVAC Specialist', 'HVAC specialists', 'HVAC specialist', 'airConditioner'),
  role('safety', 'Safety Officer (HSE Engineer)', 'Safety officers', 'Safety officer', 'shield'),
  role('vastu', 'Vastu Shastra Consultant', 'Vastu consultants', 'Vastu consultant', 'home'),
  role(
    'planning',
    'Space Planning & 3D Visualization',
    '2D and 3D planners',
    '2D and 3D planner',
    'grid',
  ),
  role('interiors', 'Interior Designer', 'Interior designers', 'Interior designer', 'sofa'),
  role('auditors', 'Construction Auditor', 'Auditors', 'Auditor', 'document'),
  role(
    'accountants',
    'Chartered Accountants',
    'Chartered accountants',
    'Chartered accountant',
    'calculator',
  ),
  role('astrologers', 'Astrologers', 'Astrologers', 'Astrologer', 'star'),
];

export const findRole = (id: string) => EXPERT_ROLES.find((each) => each.id === id);

const WEBSITE_KINDS = expertFilters
  .flatMap((section) => section.niches.flatMap((niche) => niche.options))
  .filter((option) => !option.all);

/** Every word the website searches for under this kind: an expert may be saved under any of them. */
export const expertTerms = ({ term }: ExpertRole): readonly string[] =>
  WEBSITE_KINDS.find(({ terms }) => terms.some((each) => each.toLowerCase() === term.toLowerCase()))
    ?.terms ?? [term];
