import { useState } from 'react';
import type { FieldsProps } from '../fields';
import { postKind } from '../stepPlan';
import { SpaceDetails } from './details/CommercialProfile';
import { FurnishingPage } from './details/FurnishingPage';
import { FlatmateDetails, HomeDetails } from './details/HomeDetails';
import { PgProfile } from './details/PgProfile';
import { PlotProfile } from './details/PlotProfile';
import { ShopDetails } from './details/ShopDetails';

/**
 * The property profile (step 3): the website's DetailsStep for every kind,
 * question for question, one board for each. What buyers compare first comes
 * first.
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
