import { useEffect, useState } from 'react';
import { formatINR, parseRupeesToPaise } from '@buybuild/utils/formatters';
import { lookupPincode } from '../../../../shared/api/geo.api';
import { CATEGORIES, type Category, type OwnerListingDraft } from '../../post-property';
import { ChoiceGroup, TextField } from './PostFields';

interface StepProps {
  draft: OwnerListingDraft;
  errors: Partial<Record<keyof OwnerListingDraft, string>>;
  update: (patch: Partial<OwnerListingDraft>) => void;
}

/**
 * What it is, where, and for how much — the only questions asked before
 * signing in, and the ones that decide which details come next.
 */
export function BasicsStep({ draft, errors, update }: StepProps) {
  const lookup = usePincodePlace(draft.pincode, update);
  const category = CATEGORIES.find((option) => option.id === draft.category) ?? CATEGORIES[0]!;
  const price = parseRupeesToPaise(draft.price);

  return (
    <>
      <ChoiceGroup
        name="purpose"
        legend="You want to"
        options={[
          { value: 'rent', label: 'Rent it out' },
          { value: 'sale', label: 'Sell it' },
        ]}
        value={draft.purpose}
        onChange={(purpose) => update({ purpose })}
      />

      <ChoiceGroup<Category>
        name="category"
        legend="Property type"
        options={CATEGORIES.map((option) => ({ value: option.id, label: option.label }))}
        value={draft.category}
        // A shop is not a kind of flat: changing the group clears the kind.
        onChange={(next) => update({ category: next, propertyType: '' })}
      />

      <ChoiceGroup
        name="propertyType"
        legend={`What kind of ${category.label.toLowerCase()} property`}
        options={category.types}
        value={draft.propertyType}
        onChange={(propertyType) => update({ propertyType })}
        error={errors.propertyType}
      />

      <div className="property-post-row">
        <TextField
          id="post-pincode"
          label="Pincode"
          inputMode="numeric"
          autoComplete="postal-code"
          maxLength={6}
          value={draft.pincode}
          onChange={(text) => update({ pincode: text.replace(/\D/g, '').slice(0, 6) })}
          hint={
            lookup.status === 'looking'
              ? 'Finding your area…'
              : draft.city
                ? `${draft.city}, ${draft.state}`
                : 'We fill in the city and state from it.'
          }
          error={lookup.status === 'failed' ? lookup.message : errors.pincode}
        />
        <TextField
          id="post-locality"
          label="Locality"
          autoComplete="address-level3"
          maxLength={160}
          placeholder="e.g. Vidyanagar"
          value={draft.locality}
          onChange={(locality) => update({ locality })}
          hint="Shown on the listing. Your exact address is never shown."
          error={errors.locality}
        />
      </div>

      <TextField
        id="post-price"
        label={draft.purpose === 'rent' ? 'Monthly rent' : 'Asking price'}
        prefix="₹"
        inputMode="numeric"
        placeholder={draft.purpose === 'rent' ? '15,000' : '45,00,000'}
        value={draft.price}
        onChange={(text) => update({ price: text.replace(/[^\d,.]/g, '') })}
        hint={price !== null ? `${formatINR(price)}${draft.purpose === 'rent' ? ' a month' : ''}` : undefined}
        error={errors.price}
      />
    </>
  );
}

type Lookup = { status: 'idle' | 'looking' } | { status: 'failed'; message: string };

/**
 * City and state from India Post's pincode list, so nobody types "Bangalore"
 * where the listings say "Bengaluru Urban" and becomes unfindable.
 */
function usePincodePlace(pincode: string, update: StepProps['update']): Lookup {
  const [lookup, setLookup] = useState<Lookup>({ status: 'idle' });

  useEffect(() => {
    if (!/^[1-9]\d{5}$/.test(pincode)) {
      setLookup({ status: 'idle' });
      return;
    }

    let isCurrent = true;
    setLookup({ status: 'looking' });
    lookupPincode(pincode)
      .then((place) => {
        if (!isCurrent) return;
        update({ city: place.district, state: place.state });
        setLookup({ status: 'idle' });
      })
      .catch((cause: unknown) => {
        if (!isCurrent) return;
        update({ city: '', state: '' });
        // The server's own words: "We do not recognise that pincode", or that
        // it could not be reached at all.
        setLookup({
          status: 'failed',
          message: cause instanceof Error ? cause.message : 'Could not check that pincode.',
        });
      });

    return () => {
      isCurrent = false;
    };
  }, [pincode, update]);

  return lookup;
}
