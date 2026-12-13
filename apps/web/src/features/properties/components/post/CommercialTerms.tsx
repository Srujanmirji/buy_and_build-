import { branchAsks } from '@buybuild/utils/listing-form/post-branches';
import { percentText as percent } from '@buybuild/utils/listing-form/post-inputs';
import { ChoiceGroup, TextField } from './PostFields';
import type { StepProps } from './BasicsStep';
import { YES_NO, digits, moneyText } from './post-inputs';

/**
 * A sale of commercial space or land that already has a tenant, or the
 * return a buyer can expect. Asked of nothing else, so a home's price step
 * is unchanged.
 */
export function CommercialTerms({ draft, errors, update }: StepProps) {
  const ask = branchAsks(draft);
  if (!ask.preLease) return null;

  return (
    <>
      <h2 className="property-post-subhead">Tenant and returns</h2>
      <ChoiceGroup
        name="pre-leased"
        legend={ask.land ? 'Is it leased out now?' : 'Is it already rented out to a tenant?'}
        options={YES_NO}
        value={draft.isPreLeased}
        onChange={(isPreLeased) => update({ isPreLeased })}
        optional
      />
      {draft.isPreLeased === 'yes' ? (
        <div className="property-post-row">
          <TextField
            id="post-current-lease-rent"
            label="Current tenant pays a month"
            prefix="₹"
            inputMode="numeric"
            value={draft.currentLeaseRent}
            onChange={(text) => update({ currentLeaseRent: moneyText(text) })}
            error={errors.currentLeaseRent}
            optional
          />
          <TextField
            id="post-lease-years-remaining"
            label="Years left on the lease"
            inputMode="numeric"
            value={draft.leaseYearsRemaining}
            onChange={(text) => update({ leaseYearsRemaining: digits(text, 2) })}
            error={errors.leaseYearsRemaining}
            optional
          />
        </div>
      ) : null}
      {draft.isPreLeased === 'no' && ask.roi ? (
        <TextField
          id="post-expected-roi"
          label="Expected return (% a year)"
          inputMode="decimal"
          placeholder="7.5"
          value={draft.expectedRoi}
          onChange={(text) => update({ expectedRoi: percent(text) })}
          hint="From 0 to 20."
          error={errors.expectedRoi}
          optional
        />
      ) : null}
    </>
  );
}

/** A commercial lease's own terms, inside the price step's "Rental terms". */
export function CommercialLeaseTerms({ draft, errors, update }: StepProps) {
  if (!branchAsks(draft).commercialRent) return null;

  return (
    <>
      <div className="property-post-field">
        <label className="property-post-check">
          <input
            type="checkbox"
            checked={draft.isDepositNegotiable}
            onChange={(event) => update({ isDepositNegotiable: event.target.checked })}
          />
          <span>Deposit is negotiable</span>
        </label>
      </div>
      <div className="property-post-row">
        <TextField
          id="post-lease-duration"
          label="Lease length (years)"
          inputMode="numeric"
          value={draft.leaseDuration}
          onChange={(text) => update({ leaseDuration: digits(text, 2) })}
          error={errors.leaseDuration}
          optional
        />
        <TextField
          id="post-rent-escalation"
          label="Yearly rent increase (%)"
          inputMode="decimal"
          placeholder="5"
          value={draft.rentEscalation}
          onChange={(text) => update({ rentEscalation: percent(text) })}
          error={errors.rentEscalation}
          optional
        />
      </div>
      <ChoiceGroup
        name="dg-ups"
        legend="DG and UPS charges included in rent"
        options={YES_NO}
        value={draft.isDgUpsIncluded}
        onChange={(isDgUpsIncluded) => update({ isDgUpsIncluded })}
        optional
      />
    </>
  );
}
