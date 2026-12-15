/** Land is measured and priced by its plot, not a built-up area. */
export const LAND_TYPES: ReadonlySet<string> = new Set(['plot', 'agricultural']);

/** Long enough to say something a title cannot. */
const MIN_DESCRIPTION = 60;

/** What a listing says about itself, whichever form or list it comes from. */
export interface StrengthFacts {
  isRent: boolean;
  isPlot: boolean;
  /** Only homes have bedrooms to give. */
  asksBedrooms: boolean;
  photoCount: number;
  hasType: boolean;
  hasLocation: boolean;
  hasPrice: boolean;
  hasArea: boolean;
  hasBedrooms: boolean;
  hasFurnishing: boolean;
  hasDeposit: boolean;
  hasAvailableFrom: boolean;
  hasPossession: boolean;
  descriptionLength: number;
}

/** Where an owner fixes it: the photos, or the details they can edit. */
export type StrengthFix = 'photos' | 'details';

/** The post form's step that asks for it; the owner's edit form opens there. */
export type StrengthStep = 'basics' | 'location' | 'details' | 'pricing' | 'photos' | 'amenities' | 'review';

export interface StrengthTip {
  text: string;
  fix: StrengthFix;
  step: StrengthStep;
}

interface Check {
  isDone: boolean;
  weight: number;
  tip: string;
  fix: StrengthFix;
  step: StrengthStep;
}

/**
 * How complete a listing is, and the next things worth adding, in the order
 * they matter to a buyer. It scores only what an owner can change, and never
 * "visibility": we do not measure how many people see a listing.
 *
 * One place for the rules, so the post form's preview and the owner's own
 * list can never disagree about what a complete listing is.
 */
export function strengthOf(facts: StrengthFacts): { percent: number; tips: StrengthTip[] } {
  const checks: Check[] = [
    { isDone: facts.photoCount >= 1, weight: 20, fix: 'photos', step: 'photos', tip: 'Add a photo — buyers scroll past listings without one.' },
    { isDone: facts.photoCount >= 3, weight: 10, fix: 'photos', step: 'photos', tip: 'Add at least 3 photos so buyers can see each room.' },
    { isDone: facts.hasType, weight: 5, fix: 'details', step: 'basics', tip: 'Choose what kind of property it is.' },
    { isDone: facts.hasLocation, weight: 10, fix: 'details', step: 'location', tip: 'Add the pincode and locality.' },
    { isDone: facts.hasPrice, weight: 10, fix: 'details', step: 'pricing', tip: `Add the ${facts.isRent ? 'monthly rent' : 'asking price'}.` },
    { isDone: facts.hasArea, weight: 10, fix: 'details', step: 'details', tip: `Add the ${facts.isPlot ? 'plot' : 'built-up'} area.` },
    ...(facts.asksBedrooms
      ? [{ isDone: facts.hasBedrooms, weight: 5, fix: 'details' as const, step: 'details' as const, tip: 'Say how many bedrooms it has.' }]
      : []),
    ...(facts.isPlot
      ? []
      : [{ isDone: facts.hasFurnishing, weight: 5, fix: 'details' as const, step: 'details' as const, tip: 'Say whether it is furnished.' }]),
    ...(facts.isRent
      ? [
          { isDone: facts.hasDeposit, weight: 5, fix: 'details' as const, step: 'pricing' as const, tip: 'Add the security deposit.' },
          { isDone: facts.hasAvailableFrom, weight: 5, fix: 'details' as const, step: 'details' as const, tip: 'Say when it is free to move in.' },
        ]
      : [{ isDone: facts.hasPossession, weight: 5, fix: 'details' as const, step: 'details' as const, tip: 'Say whether it is ready to move in.' }]),
    {
      isDone: facts.descriptionLength >= MIN_DESCRIPTION,
      weight: 15,
      fix: 'details',
      step: 'photos',
      tip: 'Describe it in a few lines: light, neighbours, what is nearby.',
    },
  ];

  const total = checks.reduce((sum, check) => sum + check.weight, 0);
  const done = checks.filter((check) => check.isDone).reduce((sum, check) => sum + check.weight, 0);
  return {
    percent: Math.round((done / total) * 100),
    tips: checks.filter((check) => !check.isDone).map(({ tip, fix, step }) => ({ text: tip, fix, step })),
  };
}
