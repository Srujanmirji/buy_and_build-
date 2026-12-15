import type { MarketplaceIconName } from '../../shared/components/MarketplaceIcon';

/**
 * The seller wizard's steps, in order: the one place that decides which
 * steps there are and what comes next. The page, the progress sidebar and
 * Back and Continue all read it, so they cannot disagree.
 *
 * It used to be step numbers compared with `>`, which is why a new step in
 * the middle meant renumbering everything after it.
 */
export type WizardStepName =
  | 'account'
  | 'selling-type'
  | 'identity'
  | 'business'
  | 'areas'
  | 'products'
  | 'bank'
  | 'review'
  | 'status';

export interface WizardStep {
  name: WizardStepName;
  label: string;
  icon: MarketplaceIconName;
}

const ALL: readonly (WizardStep & { materialsOnly?: true; orderingOnly?: true })[] = [
  { name: 'account', label: 'Account', icon: 'user' },
  { name: 'selling-type', label: 'Selling Type', icon: 'cart' },
  { name: 'identity', label: 'Identity', icon: 'shield' },
  { name: 'business', label: 'Business Profile', icon: 'building', materialsOnly: true },
  { name: 'areas', label: 'Delivery Areas', icon: 'pin', materialsOnly: true },
  { name: 'products', label: 'Products & Prices', icon: 'tag', materialsOnly: true },
  // No payments go to sellers while materials take enquiries; the step comes
  // back with ordering (MATERIALS_ORDERING).
  { name: 'bank', label: 'Bank Details', icon: 'bank', materialsOnly: true, orderingOnly: true },
  { name: 'review', label: 'Review', icon: 'file' },
  { name: 'status', label: 'Status', icon: 'chart' },
];

export function wizardSteps({
  isMaterials,
  isOrdering,
}: {
  isMaterials: boolean;
  isOrdering: boolean;
}): WizardStep[] {
  return ALL.filter((step) => (isMaterials || !step.materialsOnly) && (isOrdering || !step.orderingOnly)).map(
    ({ name, label, icon }) => ({ name, label, icon }),
  );
}

/** The step in the URL, or the first step for anything else. */
export function stepFromUrl(steps: readonly WizardStep[], value: string | null): WizardStepName {
  return steps.find((step) => step.name === value)?.name ?? 'account';
}

export function stepAfter(steps: readonly WizardStep[], name: WizardStepName): WizardStepName {
  const index = steps.findIndex((step) => step.name === name);
  return steps[Math.min(index + 1, steps.length - 1)]?.name ?? name;
}

export function stepBefore(steps: readonly WizardStep[], name: WizardStepName): WizardStepName {
  const index = steps.findIndex((step) => step.name === name);
  return steps[Math.max(index - 1, 0)]?.name ?? name;
}

/** Steps before this one are done; Status means all of them are. */
export function isStepDone(steps: readonly WizardStep[], step: WizardStepName, current: WizardStepName): boolean {
  if (current === 'status') return true;
  return steps.findIndex((each) => each.name === step) < steps.findIndex((each) => each.name === current);
}
