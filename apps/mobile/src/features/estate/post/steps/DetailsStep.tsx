import { useState } from 'react';
import type { FieldsProps } from '../fields';
import { postKind } from '../stepPlan';
import { SPACE_LIFT, SpaceDetails } from './details/CommercialProfile';
import { FurnishingPage } from './details/FurnishingPage';
import { FLATMATE_LIFT, FlatmateDetails, HOME_LIFT, HomeDetails } from './details/HomeDetails';
import { PG_LIFT, PgProfile } from './details/PgProfile';
import { PLOT_LIFT, PlotProfile } from './details/PlotProfile';
import { SHOP_LIFT, ShopDetails } from './details/ShopDetails';

const LIFTS = {
  home: HOME_LIFT,
  flatmate: FLATMATE_LIFT,
  pg: PG_LIFT,
  plot: PLOT_LIFT,
  shop: SHOP_LIFT,
  office: SPACE_LIFT,
  commercial: SPACE_LIFT,
} as const;

/** How far this step's first card reaches up into the header: the header leaves that much room. */
export const detailsLift = (draft: FieldsProps['draft']): number => LIFTS[postKind(draft)];

/**
 * The property profile (step 3): the website's DetailsStep for every kind,
 * question for question, one board for each. What buyers compare first is on
 * the page; the rest opens from its rows.
 */
export function DetailsStep({ draft, errors, update }: FieldsProps) {
  const [isPicking, setPicking] = useState(false);
  const fields = { draft, errors, update };
  const board = { ...fields, onPick: () => setPicking(true) };
  const kind = postKind(draft);

  if (kind === 'pg') return <PgProfile {...fields} />;
  if (kind === 'plot') return <PlotProfile {...fields} />;

  return (
    <>
      {kind === 'home' ? <HomeDetails {...board} /> : null}
      {kind === 'flatmate' ? <FlatmateDetails {...board} /> : null}
      {kind === 'shop' ? <ShopDetails {...board} /> : null}
      {kind === 'office' || kind === 'commercial' ? <SpaceDetails {...board} /> : null}
      <FurnishingPage {...fields} isVisible={isPicking} onClose={() => setPicking(false)} />
    </>
  );
}
