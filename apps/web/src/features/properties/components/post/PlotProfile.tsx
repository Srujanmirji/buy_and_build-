import {
  CONSTRUCTION_OPTIONS,
  ELECTRICITY_OPTIONS,
  SEWAGE_OPTIONS,
  branchAsks,
  plotSidesSqft,
} from '@buybuild/utils/listing-form/post-branches';
import { CheckGroup, ChoiceGroup, TextField } from './PostFields';
import type { StepProps } from './BasicsStep';
import { YES_NO, digits } from './post-inputs';

/**
 * "About the land": its sides, what may be built, what is on it, and the
 * connections it has. The sides are in feet whatever unit the area is in.
 */
export function PlotProfile({ draft, errors, update }: StepProps) {
  const ask = branchAsks(draft);
  const sidesSqft = plotSidesSqft(draft);

  return (
    <>
      <h2 className="property-post-subhead">About the land</h2>
      <div className="property-post-row">
        <TextField
          id="post-plot-length"
          label="Length (ft)"
          inputMode="numeric"
          value={draft.plotLength}
          onChange={(text) => update({ plotLength: digits(text, 6) })}
          error={errors.plotLength}
          optional
        />
        <TextField
          id="post-plot-breadth"
          label="Breadth (ft)"
          inputMode="numeric"
          value={draft.plotBreadth}
          onChange={(text) => update({ plotBreadth: digits(text, 6) })}
          error={errors.plotBreadth}
          optional
        />
      </div>
      {/* Always mounted, so a screen reader hears the text when it appears. */}
      <p className="property-post-hint" aria-live="polite">
        {sidesSqft === undefined ? '' : `Length × breadth = ${sidesSqft.toLocaleString('en-IN')} sq ft`}
      </p>
      {ask.floorsAllowed ? (
        <TextField
          id="post-floors-allowed"
          label="Floors allowed to build"
          inputMode="numeric"
          value={draft.floorsAllowed}
          onChange={(text) => update({ floorsAllowed: digits(text, 3) })}
          error={errors.floorsAllowed}
          optional
        />
      ) : null}
      <ChoiceGroup
        name="has-construction"
        legend="Any construction on it?"
        options={YES_NO}
        value={draft.hasConstruction}
        onChange={(hasConstruction) => update({ hasConstruction })}
        optional
      />
      {draft.hasConstruction === 'yes' ? (
        <CheckGroup
          name="construction-types"
          legend="What is built"
          options={CONSTRUCTION_OPTIONS}
          values={draft.constructionTypes}
          onChange={(constructionTypes) => update({ constructionTypes })}
        />
      ) : null}
      <ChoiceGroup
        name="electricity"
        legend="Electricity"
        options={ELECTRICITY_OPTIONS}
        value={draft.electricityConnection}
        onChange={(electricityConnection) => update({ electricityConnection })}
        optional
      />
      <ChoiceGroup
        name="sewage"
        legend="Sewage"
        options={SEWAGE_OPTIONS}
        value={draft.sewage}
        onChange={(sewage) => update({ sewage })}
        optional
      />
    </>
  );
}
