import { useEffect, useRef, useState } from 'react';
import type { ProjectCard } from '@buybuild/contracts/types';
import { lookupPincode } from '../../../../shared/api/geo.api';
import { searchProjects } from '../../../../shared/api/projects.api';
import { getStoredPlace, hasChosenPlace, placeLabel } from '../../../../shared/stores/location.store';
import { LocationPin } from '../../../../shared/components/LocationPin';
import { MarketplaceIcon } from '../../../../shared/components/MarketplaceIcon';
import type { StepProps } from './BasicsStep';
import { TextArea, TextField } from './PostFields';

/**
 * Where it is: the pincode fills in the city, a project fills in the locality,
 * and the unit number and full address are kept private.
 */
export function LocationStep({ draft, errors, update }: StepProps) {
  const lookup = usePincodePlace(draft, update);
  const localities = lookup.status === 'idle' ? lookup.localities : [];
  const projects = useProjectSuggestions(draft.city, draft.projectName);
  const isLand = draft.category === 'plot';

  return (
    <>
      <div className="property-post-row">
        <TextField
          id="post-pincode"
          label="Pincode"
          inputMode="numeric"
          autoComplete="postal-code"
          maxLength={6}
          value={draft.pincode}
          onChange={(text) =>
            // A changed pincode forgets the old city, so a stale one cannot pass this step.
            update({ pincode: text.replace(/\D/g, '').slice(0, 6), city: '', state: '' })
          }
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

      <TextField
        id="post-project"
        label="Society or project"
        optional
        maxLength={160}
        autoComplete="off"
        placeholder="e.g. Prestige Lakeside"
        list={projects.length > 0 ? PROJECT_OPTIONS_ID : undefined}
        value={draft.projectName}
        onChange={(projectName) => {
          // Picking a published project fills in its locality, unless one is already typed.
          const picked = projects.find((project) => project.name === projectName);
          update(picked && draft.locality.trim() === '' ? { projectName, locality: picked.localityPublic } : { projectName });
        }}
        hint={
          draft.city
            ? `Projects on Buy N Build in ${draft.city} appear as you type. Any other name is fine too.`
            : 'Enter the pincode first to see projects near it.'
        }
        error={errors.projectName}
      />
      {projects.length > 0 && (
        <datalist id={PROJECT_OPTIONS_ID}>
          {projects.map((project) => (
            <option key={project.projectCode} value={project.name}>
              {project.localityPublic}
            </option>
          ))}
        </datalist>
      )}

      <div className="property-post-row">
        <TextField
          id="post-sub-locality"
          label="Sub-locality"
          optional
          maxLength={160}
          placeholder="e.g. Shirur Park"
          value={draft.subLocality}
          onChange={(subLocality) => update({ subLocality })}
          error={errors.subLocality}
        />
        {isLand ? (
          <TextField
            id="post-landmark"
            label="Landmark"
            optional
            maxLength={160}
            placeholder="e.g. Opposite the water tank"
            value={draft.landmark}
            onChange={(landmark) => update({ landmark })}
            error={errors.landmark}
          />
        ) : (
          <TextField
            id="post-tower"
            label="Tower or block"
            optional
            maxLength={80}
            placeholder="e.g. Tower B"
            value={draft.towerName}
            onChange={(towerName) => update({ towerName })}
            error={errors.towerName}
          />
        )}
      </div>

      {isLand ? null : (
        <TextField
          id="post-landmark"
          label="Landmark"
          optional
          maxLength={160}
          placeholder="e.g. Near Unkal Lake"
          value={draft.landmark}
          onChange={(landmark) => update({ landmark })}
          error={errors.landmark}
        />
      )}

      <TextArea
        id="post-directions"
        label="Directions for visitors"
        optional
        rows={3}
        maxLength={500}
        value={draft.directions}
        onChange={(directions) => update({ directions })}
        placeholder="e.g. Second left after the bus stop, the blue gate."
        error={errors.directions}
      />

      <fieldset className="property-post-private">
        <legend>
          <MarketplaceIcon name="lock" className="property-post-private-mark h-4 w-4" />
          Only you and our team see these
        </legend>
        <p className="property-post-hint">Buyers see the locality, never the door number or the full address.</p>
        <div className="property-post-row">
          <TextField
            id="post-unit"
            label={isLand ? 'Plot no.' : 'Unit no.'}
            optional
            maxLength={40}
            placeholder={isLand ? 'e.g. 27' : 'e.g. B-404'}
            autoComplete="address-line2"
            value={draft.unitNoPrivate}
            onChange={(unitNoPrivate) => update({ unitNoPrivate })}
          />
          <TextField
            id="post-address"
            label="Full address"
            optional
            maxLength={300}
            autoComplete="street-address"
            value={draft.exactAddressPrivate}
            onChange={(exactAddressPrivate) => update({ exactAddressPrivate })}
          />
        </div>
      </fieldset>

      <LocationPin
        near={[draft.locality, draft.city, draft.state, draft.pincode].filter(Boolean).join(', ')}
        // Kept as text in the draft so a saved draft restores it.
        point={
          draft.latitude && draft.longitude
            ? { latitude: Number(draft.latitude), longitude: Number(draft.longitude) }
            : null
        }
        onChange={(point) =>
          update(
            point
              ? { latitude: String(point.latitude), longitude: String(point.longitude) }
              : { latitude: '', longitude: '' },
          )
        }
      />
    </>
  );
}

const LOCALITY_OPTIONS_ID = 'post-locality-options';
const PROJECT_OPTIONS_ID = 'post-project-options';
const NO_PROJECTS: readonly ProjectCard[] = [];

/**
 * Published projects in the city whose name matches what is typed, after a
 * short pause. A failed search only means no suggestions: the name is still typed.
 */
function useProjectSuggestions(city: string, typed: string): readonly ProjectCard[] {
  const [projects, setProjects] = useState<readonly ProjectCard[]>(NO_PROJECTS);
  const q = typed.trim();

  useEffect(() => {
    if (!city || q.length < 2) {
      setProjects(NO_PROJECTS);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      searchProjects({ city, q, limit: 8 }, undefined, controller.signal)
        .then((result) => {
          if (!controller.signal.aborted) setProjects(result.items);
        })
        .catch(() => {
          if (!controller.signal.aborted) setProjects(NO_PROJECTS);
        });
    }, 250);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [city, q]);

  return projects;
}
const NO_LOCALITIES: readonly string[] = [];

type Lookup =
  | { status: 'idle'; localities: readonly string[] }
  | { status: 'looking' }
  | { status: 'failed'; message: string };

/**
 * The city chosen in the header, for a pincode the data alone cannot name:
 * Kukatpally is in Hyderabad to anyone but the post office. Not a place
 * nobody chose (the starting one, or the account's), and not for a pincode in another postal area (its first
 * three digits): Kalyan shares a district with Navi Mumbai and is not in it.
 */
function chosenCityFor(pincode: string): string | undefined {
  const place = getStoredPlace();
  const isNear = hasChosenPlace() && place.pincode.slice(0, 3) === pincode.slice(0, 3);
  return isNear ? placeLabel(place) : undefined;
}

/**
 * City and state from India Post's pincode list, so nobody types a spelling
 * no search knows and becomes unfindable — and the areas that pincode covers,
 * to suggest as the locality.
 *
 * A listing that already has a city keeps it while its pincode stays the same:
 * a changed city undoes its document check.
 */
function usePincodePlace(draft: StepProps['draft'], update: StepProps['update']): Lookup {
  const { pincode } = draft;
  const latest = useRef(draft);
  const kept = useRef(draft);
  const [lookup, setLookup] = useState<Lookup>({ status: 'idle', localities: NO_LOCALITIES });

  useEffect(() => {
    latest.current = draft;
  }, [draft]);

  useEffect(() => {
    if (!/^[1-9]\d{5}$/.test(pincode)) {
      setLookup({ status: 'idle', localities: NO_LOCALITIES });
      return;
    }

    if (latest.current.city) kept.current = latest.current;
    let isCurrent = true;
    setLookup({ status: 'looking' });
    lookupPincode(pincode, chosenCityFor(pincode))
      .then((place) => {
        if (!isCurrent) return;
        const { city, state } = kept.current;
        update(
          city && kept.current.pincode === pincode
            ? { city, state }
            : { city: placeLabel(place), state: place.state },
        );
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
