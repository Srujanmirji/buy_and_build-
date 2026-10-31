import { useEffect, useState } from 'react';
import { formatINR, parseRupeesToPaise } from '@buybuild/utils/formatters';
import { currentPosition, lookupPincode } from '../../../../shared/api/geo.api';
import { MarketplaceIcon } from '../../../../shared/components/MarketplaceIcon';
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
  const localities = lookup.status === 'idle' ? lookup.localities : [];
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
          // The browser's own suggestion list: filters as they type, works
          // with the keyboard and on phones, and never stops them typing a
          // name India Post does not use.
          list={localities.length > 0 ? LOCALITY_OPTIONS_ID : undefined}
          value={draft.locality}
          onChange={(locality) => update({ locality })}
          hint={
            localities.length > 0
              ? `Areas in ${draft.pincode} appear as you type. Shown on the listing; your exact address never is.`
              : 'Shown on the listing. Your exact address is never shown.'
          }
          error={errors.locality}
        />
        {localities.length > 0 && (
          <datalist id={LOCALITY_OPTIONS_ID}>
            {localities.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
        )}
      </div>

      <PinLocation draft={draft} update={update} />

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

const LOCALITY_OPTIONS_ID = 'post-locality-options';

/** Six places is about ten centimetres, finer than any phone's fix. */
const COORD_DECIMALS = 6;

/**
 * An optional pin from the poster's own device, for when they are standing
 * at the property. It is kept private: buyers see only the rough area.
 */
function PinLocation({ draft, update }: Pick<StepProps, 'draft' | 'update'>) {
  const [status, setStatus] = useState<{ state: 'idle' | 'finding' } | { state: 'failed'; message: string }>({
    state: 'idle',
  });
  const isPinned = draft.latitude !== '' && draft.longitude !== '';

  const pin = async () => {
    setStatus({ state: 'finding' });
    try {
      // A fresh, precise fix: a cached one could be from somewhere else.
      const coords = await currentPosition({ enableHighAccuracy: true, maximumAge: 0 });
      update({
        latitude: coords.latitude.toFixed(COORD_DECIMALS),
        longitude: coords.longitude.toFixed(COORD_DECIMALS),
      });
      setStatus({ state: 'idle' });
    } catch (cause) {
      setStatus({ state: 'failed', message: cause instanceof Error ? cause.message : 'Could not find your location.' });
    }
  };

  return (
    <div className="property-post-pin" role="group" aria-labelledby="post-pin-label">
      <p id="post-pin-label" className="property-post-pin-label">
        Pin the property on a map <span>(optional)</span>
      </p>
      <p className="property-post-pin-hint">
        Standing at the property? Use your phone's location. Buyers see only the rough area on a map,
        never the exact spot.
      </p>
      {isPinned ? (
        <p className="property-post-pin-done" role="status">
          <MarketplaceIcon name="check" className="h-4 w-4" />
          Location pinned
          <button type="button" onClick={() => update({ latitude: '', longitude: '' })}>
            Remove
          </button>
        </p>
      ) : (
        <button
          type="button"
          className="property-compare-button"
          onClick={() => void pin()}
          disabled={status.state === 'finding'}
        >
          <MarketplaceIcon name="locate" className="h-4 w-4" />
          {status.state === 'finding' ? 'Finding your location…' : 'Use my current location'}
        </button>
      )}
      {status.state === 'failed' && (
        <p role="alert" className="property-post-pin-error">
          {status.message}
        </p>
      )}
    </div>
  );
}
const NO_LOCALITIES: readonly string[] = [];

type Lookup =
  | { status: 'idle'; localities: readonly string[] }
  | { status: 'looking' }
  | { status: 'failed'; message: string };

/**
 * City and state from India Post's pincode list, so nobody types "Bangalore"
 * where the listings say "Bengaluru Urban" and becomes unfindable — and the
 * areas that pincode covers, to suggest as the locality.
 */
function usePincodePlace(pincode: string, update: StepProps['update']): Lookup {
  const [lookup, setLookup] = useState<Lookup>({ status: 'idle', localities: NO_LOCALITIES });

  useEffect(() => {
    if (!/^[1-9]\d{5}$/.test(pincode)) {
      setLookup({ status: 'idle', localities: NO_LOCALITIES });
      return;
    }

    let isCurrent = true;
    setLookup({ status: 'looking' });
    lookupPincode(pincode)
      .then((place) => {
        if (!isCurrent) return;
        update({ city: place.district, state: place.state });
        setLookup({ status: 'idle', localities: place.localities });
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
