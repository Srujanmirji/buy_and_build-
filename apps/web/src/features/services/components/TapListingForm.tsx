import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import type { PublicProvider } from '@buybuild/contracts/types';
import { listDistrictAreas } from '../../../shared/api/geo.api';
import {
  MarketplaceIcon,
  type MarketplaceIconName,
} from '../../../shared/components/MarketplaceIcon';
import { SignInDialog } from '../../../shared/components/SignInDialog';
import { placeLabel, useSelectedPlace } from '../../../shared/stores/location.store';
import { useSession } from '../../../shared/stores/session.store';
import { listProvider } from '../providers-search.api';
import { catalogue } from '../services.api';
import { ListedSuccess } from './ListedSuccess';
import {
  EXAMPLE_NOTE,
  exampleAreas,
  exampleBusiness,
  exampleCategories,
} from '../../../shared/lib/example-business';
import { showExampleProviders } from '../../../shared/lib/provider-contact';

/** The trades most people list under, as big tiles. Everything else is under "More". */
const TILES: { slug: string; label: string; icon: MarketplaceIconName }[] = [
  { slug: 'contractors', label: 'Construction', icon: 'crane' },
  { slug: 'plumbers', label: 'Plumbing', icon: 'droplet' },
  { slug: 'electricians', label: 'Electrical', icon: 'zap' },
  { slug: 'painting', label: 'Painting', icon: 'brush' },
  { slug: 'interiors', label: 'Interiors', icon: 'home' },
  { slug: 'carpenters', label: 'Carpentry', icon: 'ruler' },
  { slug: 'pest_control', label: 'Pest control', icon: 'shield' },
];

/** The jobs a customer asks for, per trade. A trade without a list skips the step. */
const SERVICES: Record<string, string[]> = {
  contractors: ['House construction', 'Renovation', 'Extension', 'Compound wall', 'Slab work'],
  plumbers: [
    'Leak repair',
    'Bathroom fitting',
    'Drainage',
    'Water tank',
    'Borewell connection',
    'Pipe laying',
  ],
  electricians: ['House wiring', 'Repairs', 'New connection', 'Panel upgrade', 'Lights and fans'],
  painting: ['Interior painting', 'Exterior painting', 'Waterproof coating', 'Texture finish'],
  interiors: ['Modular kitchen', 'Wardrobes', 'False ceiling', 'Full home interiors'],
  carpenters: ['Furniture', 'Doors', 'Repairs', 'Modular units'],
  pest_control: ['Termite', 'Cockroach', 'Bed bugs', 'General pest control'],
};

/** A range on screen, its lower bound in the database ("5–10 yrs" is stored as 5). */
const EXPERIENCE = [
  { label: 'Under 2 yrs', value: 0 },
  { label: '2–5 yrs', value: 2 },
  { label: '5–10 yrs', value: 5 },
  { label: '10+ yrs', value: 10 },
];
const JOBS = [
  { label: 'Under 50', value: 0 },
  { label: '50–200', value: 50 },
  { label: '200–500', value: 200 },
  { label: '500+', value: 500 },
];

function Chips<T extends string | number>({
  options,
  selected,
  onToggle,
  label,
}: {
  options: { label: string; value: T }[];
  selected: T[];
  onToggle: (value: T) => void;
  label: string;
}) {
  return (
    <div className="tap-chips" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={String(option.value)}
          type="button"
          aria-pressed={selected.includes(option.value)}
          onClick={() => onToggle(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

/**
 * Listing a business by tapping. Only the name is typed, and it starts from
 * the account name. Services go into the description customers read.
 */
export function TapListingForm({ initialCategory }: { initialCategory?: string }) {
  const session = useSession();
  const place = useSelectedPlace();
  const city = place.district || placeLabel(place);

  const [categories, setCategories] = useState<{ slug: string; name: string }[] | null>(null);
  const [categoryError, setCategoryError] = useState('');
  const [categoryAttempt, setCategoryAttempt] = useState(0);
  const [areas, setAreas] = useState<string[] | null>(null);
  // Local dev without the services tables: tap through with example trades, save nothing.
  const [isExample, setIsExample] = useState(false);

  const [category, setCategory] = useState(initialCategory ?? '');
  const [services, setServices] = useState<string[]>([]);
  const [area, setArea] = useState('');
  const [experience, setExperience] = useState<number | null>(null);
  const [jobs, setJobs] = useState<number | null>(null);
  const [businessName, setBusinessName] = useState(session?.user.name ?? '');

  const [signingIn, setSigningIn] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [listed, setListed] = useState<PublicProvider | null>(null);

  useEffect(() => {
    let current = true;
    setCategoryError('');
    catalogue()
      .then(
        (data) =>
          current &&
          setCategories(
            data.categories
              .filter((item) => item.slug !== 'expert_advisory')
              .map((item) => ({ slug: item.slug, name: item.name })),
          ),
      )
      .catch((cause: unknown) => {
        if (!current) return;
        if (showExampleProviders) {
          setIsExample(true);
          setCategories(exampleCategories);
        } else
          setCategoryError(cause instanceof Error ? cause.message : 'Could not load the trades.');
      });
    return () => {
      current = false;
    };
  }, [categoryAttempt]);

  useEffect(() => {
    let current = true;
    listDistrictAreas(place)
      .then(
        (result) =>
          current &&
          setAreas(result.areas.length || !showExampleProviders ? result.areas : exampleAreas),
      )
      .catch(() => current && setAreas(showExampleProviders ? exampleAreas : []));
    return () => {
      current = false;
    };
  }, [place]);

  useEffect(() => {
    if (!businessName && session?.user.name) setBusinessName(session.user.name);
  }, [session, businessName]);

  if (listed) return <ListedSuccess provider={listed} />;

  const available = new Set(categories?.map((item) => item.slug));
  const tiles = TILES.filter((tile) => !categories || available.has(tile.slug));
  const offered = SERVICES[category] ?? [];
  const missing = [
    !category && 'pick your work',
    offered.length && services.length === 0 && 'tap at least one service',
    !area && 'choose your area',
    businessName.trim().length < 2 && 'add your business name',
  ].filter(Boolean);

  const save = async () => {
    if (isExample) {
      setListed({
        ...exampleBusiness,
        businessName: businessName.trim(),
        category,
        locality: area,
        city,
      });
      return;
    }
    setSaving(true);
    setError('');
    try {
      setListed(
        await listProvider({
          businessName: businessName.trim(),
          category,
          locality: area,
          city,
          ...(services.length ? { about: services.join(' · ') } : {}),
          ...(/^[1-9][0-9]{5}$/.test(place.pincode) ? { pincode: place.pincode } : {}),
          ...(experience !== null ? { experienceYears: experience } : {}),
          ...(jobs !== null ? { projectsCompleted: jobs } : {}),
        }),
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not list your business.');
    } finally {
      setSaving(false);
    }
  };

  const submit = () => {
    if (missing.length) {
      setError(`To finish, ${missing.join(', ')}.`);
      return;
    }
    if (!session && !isExample) setSigningIn(true);
    else void save();
  };

  return (
    <div className="tap-form">
      {isExample ? (
        <p className="service-result-note" role="note">
          {EXAMPLE_NOTE}
        </p>
      ) : null}
      <section className="tap-step" aria-labelledby="tap-trade">
        <h2 id="tap-trade">
          <span className="tap-num">1</span>What kind of work do you do?
        </h2>
        {categoryError ? (
          <p className="tap-error" role="alert">
            {categoryError}{' '}
            <button type="button" onClick={() => setCategoryAttempt((count) => count + 1)}>
              Try again
            </button>
          </p>
        ) : null}
        <div className="tap-tiles">
          {tiles.map((tile) => (
            <button
              key={tile.slug}
              type="button"
              aria-pressed={category === tile.slug}
              onClick={() => {
                setCategory(tile.slug);
                setServices([]);
              }}
            >
              <span className="tap-tile-icon" aria-hidden="true">
                <MarketplaceIcon name={tile.icon} />
              </span>
              {tile.label}
            </button>
          ))}
        </div>
        <label className="tap-more">
          <span>Something else?</span>
          <select
            value={tiles.some((tile) => tile.slug === category) ? '' : category}
            disabled={!categories}
            onChange={(event) => {
              setCategory(event.target.value);
              setServices([]);
            }}
          >
            <option value="">
              {categories
                ? 'More trades ▾'
                : categoryError
                  ? 'Trades unavailable'
                  : 'Loading trades…'}
            </option>
            {categories?.map((item) => (
              <option key={item.slug} value={item.slug}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
      </section>

      {offered.length ? (
        <section className="tap-step" aria-labelledby="tap-services">
          <h2 id="tap-services">
            <span className="tap-num">2</span>Which services do you offer?
            <small>tap all that apply</small>
          </h2>
          <Chips
            label="Services"
            options={offered.map((name) => ({ label: name, value: name }))}
            selected={services}
            onToggle={(name) =>
              setServices((current) =>
                current.includes(name)
                  ? current.filter((item) => item !== name)
                  : [...current, name],
              )
            }
          />
        </section>
      ) : null}

      <section className="tap-step" aria-labelledby="tap-area">
        <h2 id="tap-area">
          <span className="tap-num">{offered.length ? 3 : 2}</span>Where do you work?
        </h2>
        <div className="tap-two">
          <p className="tap-box" title="Change the city at the top of the page">
            <MarketplaceIcon name="pin" />
            {city}
            <small>from the top of the page</small>
          </p>
          <label className="tap-select">
            <span className="sr-only">Area</span>
            <select value={area} onChange={(event) => setArea(event.target.value)}>
              <option value="">{areas === null ? 'Loading areas…' : 'Choose your area ▾'}</option>
              {areas?.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
              {areas?.length === 0 && city ? <option value={city}>{city}</option> : null}
            </select>
          </label>
        </div>
      </section>

      <section className="tap-step" aria-labelledby="tap-experience">
        <h2 id="tap-experience">
          <span className="tap-num">{offered.length ? 4 : 3}</span>How long have you done this work?
        </h2>
        <Chips
          label="Experience"
          options={EXPERIENCE}
          selected={experience === null ? [] : [experience]}
          onToggle={(value) => setExperience(value)}
        />
        <p className="tap-sub">Jobs completed</p>
        <Chips
          label="Jobs completed"
          options={JOBS}
          selected={jobs === null ? [] : [jobs]}
          onToggle={(value) => setJobs(value)}
        />
      </section>

      <section className="tap-step" aria-labelledby="tap-name">
        <h2 id="tap-name">
          <span className="tap-num">{offered.length ? 5 : 4}</span>Business name
        </h2>
        <label className="tap-input">
          <span className="sr-only">Business name</span>
          <input
            value={businessName}
            maxLength={120}
            placeholder="e.g. Hubli Plumbing Works"
            onChange={(event) => setBusinessName(event.target.value)}
          />
          {session?.user.name ? <small>filled from your account · edit</small> : null}
        </label>
      </section>

      {error ? (
        <p className="tap-error" role="alert">
          {error}
        </p>
      ) : null}
      <button
        type="button"
        className="svc-btn svc-btn-primary tap-submit"
        onClick={submit}
        disabled={saving}
      >
        {saving ? 'Listing your business…' : 'List my business — free'}
      </button>
      <p className="tap-foot">
        Are you an engineer, architect or advisor?{' '}
        <Link to="/services/list-your-business?category=expert_advisory">Join as an expert →</Link>
      </p>

      <SignInDialog
        isOpen={signingIn}
        onClose={() => setSigningIn(false)}
        title="Sign in to list your business"
        onSignedIn={() => {
          setSigningIn(false);
          void save();
        }}
      />
    </div>
  );
}
