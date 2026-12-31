import type { MetaFunction } from 'react-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';
import type { PublicProvider, ServiceCatalogue } from '@buybuild/contracts/types';
import { zProfessionalSettings } from '@buybuild/contracts/schemas';
import { Button } from '@buybuild/ui/Button';
import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';
import { serviceIcon } from '../service-icons';
import { registrationCityAreas } from '../registration-city-areas';
import { useSession } from '../../../shared/stores/session.store';
import { showExampleProviders } from '../../../shared/lib/provider-contact';
import { placeLabel, useSelectedPlace } from '../../../shared/stores/location.store';
import { listDistrictAreas } from '../../../shared/api/geo.api';
import { catalogue, mutateService, serviceCall } from '../services.api';
import { myBusinesses } from '../../../shared/api/businesses.api';
import { listProvider } from '../providers-search.api';
import { expertConsultantsNiche, ProviderServicePicker } from '../components/ProviderServicePicker';
import {
  businessInput,
  headlineFor,
  newProfessionalDraft,
  onboardingErrors,
  professionalInput,
  restoreProfessionalDraft,
  roleLabels,
  splitValues,
  toggleValue,
  type ProfessionalDraft,
} from '../onboarding';
import { nicheForTerm, tradeName, tradeNiches } from '@buybuild/contracts/trade-labels';
import {
  experienceChoices,
  genderChoices,
  expertCredentialChoices,
  expertRoleChoices,
  expertSpecializationChoices,
  languageChoices,
  projectChoices,
  providerCredentialChoices,
  providerSpecializationChoices,
  providerWorkCredentialChoices,
  rolesFromProfile,
} from '../onboarding-options';
import { ICON_TIP } from '../../../shared/lib/icon-tip';
import '../../../styles/services-reference.css';
import '../services-onboarding.css';
import '../components/services-touch.css';
import { pageUrl, publicPageTags } from '../../../shared/lib/page-meta';

export const meta: MetaFunction = ({ matches }) =>
  publicPageTags({
    title: 'List my business or service — Buy N Build',
    description:
      'List your business or trade on Buy N Build so buyers and builders near you can find you.',
    url: pageUrl(matches, '/services/list-your-business'),
  });

export function ListYourBusinessPage() {
  const session = useSession(),
    place = useSelectedPlace(),
    location = useLocation();
  const [params] = useSearchParams();
  const localPreview = import.meta.env.DEV && params.get('preview') === '1';
  const startsExpert = params.get('category') === 'expert_advisory';
  const userId = localPreview ? 'local-form-preview' : session?.user.id;
  const draftKey = userId
    ? `buybuild-professional-draft:${userId}:${startsExpert ? 'expert' : 'provider'}`
    : '';
  const [draft, setDraft] = useState(() =>
    newProfessionalDraft(startsExpert, placeLabel(place), place.pincode),
  );
  const [hydratedKey, setHydratedKey] = useState('');
  const ready = !!draftKey && hydratedKey === draftKey;
  const [data, setData] = useState<ServiceCatalogue | null>(null),
    [catalogueError, setCatalogueError] = useState('');
  const [catalogueAttempt, retryCatalogue] = useState(0),
    [accountAttempt, retryAccount] = useState(0);
  const [businesses, setBusinesses] = useState<PublicProvider[]>([]),
    [accountError, setAccountError] = useState('');
  const [businessesOwner, setBusinessesOwner] = useState('');
  const [checkingAccount, setCheckingAccount] = useState(false);
  // Dev server only: the account could not be checked (the /dev-login demo
  // user against an API that does not know it), so the form opens to look
  // through but cannot save. Everywhere else a failed check blocks the form.
  const [accountPreview, setPreview] = useState(false);
  const preview = localPreview || accountPreview;
  const [checkingProfile, setCheckingProfile] = useState(false);
  const checking = checkingAccount || checkingProfile;
  const [createdBusiness, setCreatedBusiness] = useState<PublicProvider | null>(null);
  // Which Sheet1 niche's trades are showing; follows a restored or saved trade.
  const [nicheId, setNicheId] = useState('');
  const [areas, setAreas] = useState<readonly string[] | null>(null);
  const [complete, setComplete] = useState<PublicProvider | null>(null),
    [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState(''),
    [saving, setSaving] = useState(false),
    [confirmed, setConfirmed] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const startingDraft = useRef('');
  const expert = draft.role === 'expert';
  const update = <K extends keyof ProfessionalDraft>(key: K, value: ProfessionalDraft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: '' }));
    setConfirmed(false);
  };
  useEffect(() => {
    document.title = 'List my business or service — Buy N Build';
  }, []);
  useEffect(() => {
    if (!draftKey) return;
    const fallback = newProfessionalDraft(startsExpert, placeLabel(place), place.pincode);
    if (params.get('category')) fallback.category = params.get('category')!;
    let restored = fallback;
    try {
      restored = restoreProfessionalDraft(localStorage.getItem(draftKey), fallback);
    } catch {
      /* Storage is optional. */
    }
    const cityAreas = registrationCityAreas(restored.city);
    const locality = cityAreas
      ? (cityAreas.find((area) => area.toLowerCase() === restored.locality.trim().toLowerCase()) ??
        '')
      : restored.locality;
    const starting = { ...restored, locality, alsoCategories: [] };
    startingDraft.current = JSON.stringify(starting);
    setDraft(starting);
    setNicheId(
      restored.role === 'expert'
        ? expertConsultantsNiche
        : (nicheForTerm(restored.category)?.id ?? ''),
    );
    setHydratedKey(draftKey);
    setCreatedBusiness(null);
    setComplete(null);
    setConfirmed(false);
    // Capture location defaults once per account, rather than overwriting the form when the header changes.
  }, [draftKey, startsExpert]);
  useEffect(() => {
    if (!ready || !draftKey || complete) return;
    try {
      const text = JSON.stringify(draft);
      // An unchanged form is not kept: a later visit starts at the place chosen then.
      if (text === startingDraft.current && localStorage.getItem(draftKey) === null) return;
      localStorage.setItem(draftKey, text);
    } catch {
      /* Blocked storage never prevents registration. */
    }
  }, [draft, draftKey, ready, complete]);
  useEffect(() => {
    if (localPreview) {
      const categories = [
        ...new Map(
          tradeNiches.flatMap((niche) =>
            niche.choices.map(
              (choice) =>
                [
                  choice.term,
                  { slug: choice.term, name: choice.label, group: niche.section, isActive: true },
                ] as const,
            ),
          ),
        ).values(),
      ];
      setData({
        categories: [
          ...categories,
          { slug: 'expert_advisory', name: 'Expert advisory', group: 'Experts', isActive: true },
        ],
        services: [],
      });
      setCatalogueError('');
      return;
    }
    let current = true;
    setCatalogueError('');
    catalogue()
      .then((value) => {
        if (current) setData(value);
      })
      .catch((cause: unknown) => {
        if (current)
          setCatalogueError(
            cause instanceof Error ? cause.message : 'Could not load service categories.',
          );
      });
    return () => {
      current = false;
    };
  }, [catalogueAttempt, localPreview]);
  useEffect(() => {
    if (!userId || localPreview) return;
    let current = true;
    setCheckingAccount(true);
    setAccountError('');
    setPreview(false);
    myBusinesses()
      .then((value) => {
        if (current) {
          // An unlisted business is gone: listing in its trade again starts a new one.
          setBusinesses(value.filter((business) => business.status !== 'archived'));
          setBusinessesOwner(userId);
        }
      })
      .catch(() => {
        if (!current) return;
        if (showExampleProviders) {
          setBusinesses([]);
          setBusinessesOwner(userId);
          setPreview(true);
        } else {
          setAccountError('We could not check your existing listings. Retry before continuing.');
        }
      })
      .finally(() => {
        if (current) setCheckingAccount(false);
      });
    return () => {
      current = false;
    };
  }, [userId, accountAttempt, localPreview]);
  const existing =
    businessesOwner === userId
      ? businesses.find((business) => business.category === draft.category)
      : undefined;
  useEffect(() => {
    if (!existing || !ready) {
      setCheckingProfile(false);
      return;
    }
    let current = true;
    setCheckingProfile(true);
    serviceCall(`/professionals/${existing.id}/settings`, zProfessionalSettings)
      .then((settings) => {
        if (!current) return;
        setCreatedBusiness(existing);
        setDraft((value) => ({
          ...value,
          businessName: existing.businessName,
          gender: settings.gender ?? value.gender,
          category: existing.category,
          alsoCategories: existing.alsoCategories ?? [],
          locality: existing.locality,
          city: existing.city,
          pincode: existing.pincode ?? '',
          about: existing.about ?? '',
          experienceYears: String(existing.experienceYears),
          projectsCompleted: String(existing.projectsCompleted),
          ...(settings.profile
            ? (() => {
                const roles = rolesFromProfile(
                  settings.profile.expertTypes,
                  settings.profile.specializations,
                );
                // A role saved as a specialization shows as a role, not twice.
                const lowered = new Set(roles.map((role) => role.toLowerCase()));
                return {
                  expertRoles: roles,
                  specializations: settings.profile.specializations
                    .filter((value) => !lowered.has(value.toLowerCase()))
                    .join(', '),
                  languages: settings.profile.languages.join(', '),
                  credentials: settings.profile.credentials,
                  modes: settings.profile.consultationModes,
                };
              })()
            : {}),
        }));
      })
      .catch(() => {
        if (current)
          setAccountError(
            'We found your listing but could not load its profile. Retry to continue safely.',
          );
      })
      .finally(() => {
        if (current) setCheckingProfile(false);
      });
    return () => {
      current = false;
    };
  }, [existing, ready, accountAttempt]);
  useEffect(() => {
    heading.current?.focus();
  }, [complete]);
  useEffect(() => {
    const city = draft.city.trim();
    if (city.length < 2) {
      setAreas([]);
      return;
    }
    const cityAreas = registrationCityAreas(city);
    if (cityAreas) {
      setAreas(cityAreas);
      return;
    }
    let current = true;
    setAreas(null);
    const timer = setTimeout(() => {
      const areaPlace =
        city === placeLabel(place)
          ? place
          : { ...place, district: city, latitude: null, longitude: null };
      listDistrictAreas(areaPlace)
        .then((result) => current && setAreas(result.areas))
        .catch(() => current && setAreas([]));
    }, 250);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [place, draft.city]);
  const publish = async () => {
    const found = onboardingErrors(draft, 3);
    if (!/^[1-9][0-9]{5}$/.test(draft.pincode.trim()))
      found.pincode = 'Enter a valid six-digit pincode.';
    if (draft.experienceYears === '') found.experienceYears = 'Choose your experience.';
    if (!splitValues(draft.languages).length) found.languages = 'Choose at least one language.';
    if (
      !createdBusiness &&
      !data?.categories.some((category) => category.slug === draft.category)
    ) {
      found.category = 'Choose an available service category.';
    }
    setErrors(found);
    if (
      Object.keys(found).length ||
      !confirmed ||
      !session ||
      saving ||
      checking ||
      accountError ||
      !ready ||
      preview
    ) {
      if (Object.keys(found).length)
        requestAnimationFrame(() =>
          document
            .querySelector<HTMLElement>(
              '.professional-fields [aria-invalid="true"], .professional-fields [role="alert"]',
            )
            ?.focus(),
        );
      return;
    }
    setSaving(true);
    setSubmitError('');
    try {
      const business =
        createdBusiness ?? (await listProvider(businessInput({ ...draft, alsoCategories: [] })));
      setCreatedBusiness(business);
      await mutateService(`/professionals/${business.id}/profile`, professionalInput(draft), 'PUT');
      try {
        localStorage.removeItem(draftKey);
      } catch {
        /* Storage is optional. */
      }
      setComplete(business);
    } catch (cause) {
      setSubmitError(
        cause instanceof Error
          ? cause.message
          : 'Could not publish your profile. Please try again.',
      );
      // Reconcile a possibly lost create response before another submission.
      try {
        const saved = (await myBusinesses()).find(
          (business) => business.category === draft.category,
        );
        if (saved) setCreatedBusiness(saved);
      } catch {
        /* Preserve the known saved business for retry. */
      }
    } finally {
      setSaving(false);
    }
  };
  const categoryName = tradeName(draft.category);
  // Only a category the database already has can be published under. Sheet1
  // trades it lacks show as coming soon until migration 0054 has run.
  const liveCategories = new Set((data?.categories ?? []).map((category) => category.slug));
  const field = (
    key: 'businessName' | 'city' | 'pincode',
    label: string,
    options: {
      max?: number;
      required?: boolean;
      numeric?: boolean;
      multiline?: boolean;
      placeholder?: string;
      locked?: boolean;
      onChange?: (value: string) => void;
    } = {},
  ) => (
    <Field key={key} id={key} label={label} error={errors[key]} required={options.required}>
      {options.multiline ? (
        <textarea
          id={key}
          value={draft[key]}
          rows={3}
          maxLength={options.max}
          disabled={options.locked && !!createdBusiness}
          aria-invalid={!!errors[key]}
          aria-describedby={errors[key] ? `${key}-error` : undefined}
          placeholder={options.placeholder}
          onChange={(event) => update(key, event.target.value)}
        />
      ) : (
        <input
          id={key}
          aria-label={label}
          value={draft[key]}
          maxLength={options.max}
          inputMode={options.numeric ? 'numeric' : 'text'}
          disabled={options.locked && !!createdBusiness}
          aria-invalid={!!errors[key]}
          aria-describedby={errors[key] ? `${key}-error` : undefined}
          placeholder={options.placeholder}
          onChange={(event) => {
            const value = options.numeric
              ? event.target.value.replace(/\D/g, '')
              : event.target.value;
            if (options.onChange) options.onChange(value);
            else update(key, value);
          }}
        />
      )}
    </Field>
  );
  return (
    <div className="services-reference professional-onboarding professional-single-page">
      <div className="professional-onboarding-shell">
        <Link to="/services" className="professional-back">
          ← Back to services
        </Link>
        <header className="professional-intro">
          <p>Grow your business with Buy N Build</p>
          <h1>List my business or service</h1>
          <p>Help customers near you find your services and expertise.</p>
        </header>
        <div className="professional-onboarding-layout">
          <section className="professional-form-panel" aria-label="Professional onboarding">
            {!session && !localPreview ? (
              <div className="professional-account">
                <h2>Start with your Buy N Build account</h2>
                <p>
                  Sign in with your mobile number to connect this profile to you and manage
                  enquiries and bookings.
                </p>
                <Link
                  className="service-button service-button-primary"
                  to={`/auth?redirect=${encodeURIComponent(location.pathname + location.search)}`}
                >
                  Sign in to continue
                </Link>
                <p>
                  Your phone number follows Buy N Build’s contact access settings. Creating a
                  profile does not grant a verified badge.
                </p>
              </div>
            ) : complete ? (
              <div className="professional-complete">
                <span className="professional-success-mark" aria-hidden="true">
                  ✓
                </span>
                <h2 tabIndex={-1} ref={heading}>
                  Your {expert ? 'expert' : 'service provider'} profile is ready
                </h2>
                <p role="status">
                  {complete.businessName} is listed in {complete.city}. Your professional
                  information has been saved.
                </p>
                <p>
                  Verification is a separate review. Add examples of your work and set up services
                  to help customers choose you.
                </p>
                <div className="professional-complete-actions">
                  <Link
                    className="service-button service-button-primary"
                    to={`/services/${expert ? 'experts/' : ''}${complete.listingCode}`}
                  >
                    View my profile
                  </Link>
                  <Link className="service-button service-button-outline" to="/services/workspace">
                    Open my workspace
                  </Link>
                </div>
                <ul>
                  <li>Add portfolio projects and photos</li>
                  <li>Set packages, rates and available slots</li>
                  <li>Manage customer requests and quotes</li>
                </ul>
              </div>
            ) : (
              <>
                <div className="professional-step-heading">
                  <h2 tabIndex={-1} ref={heading}>
                    Your professional profile
                  </h2>
                  <p>
                    Choose your services, fill in your details, and review everything here before
                    publishing.
                  </p>
                </div>
                {checking ? <p role="status">Checking your saved listings…</p> : null}
                {preview ? (
                  <p className="service-result-note" role="note">
                    Local preview — explore and fill in this form without signing in. Publishing is
                    unavailable and nothing is saved to the server.
                  </p>
                ) : null}
                {accountError ? (
                  <div className="professional-error" role="alert">
                    {accountError}
                    <Button variant="outline" onClick={() => retryAccount((value) => value + 1)}>
                      Retry account check
                    </Button>
                  </div>
                ) : null}
                {createdBusiness ? (
                  <p className="professional-saved" role="status">
                    Business details are saved. Complete or retry your professional information;
                    your business will not be created again.
                  </p>
                ) : null}
                <form
                  noValidate
                  data-testid="list-business-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void publish();
                  }}
                >
                  <fieldset
                    disabled={saving || checking || !!accountError}
                    className="professional-fields"
                  >
                    <section
                      className="professional-single-section"
                      aria-labelledby="registration-section-0"
                    >
                      <h3 id="registration-section-0">Your business</h3>
                      {!expert && createdBusiness ? (
                        <p>
                          Listed under <strong>{categoryName}</strong>
                          {draft.alsoCategories.length
                            ? `, also ${draft.alsoCategories.map(tradeName).join(', ')}`
                            : ''}
                          . A listing keeps its services; list another business to work in a
                          different niche.
                        </p>
                      ) : (
                        <ProviderServicePicker
                          nicheId={nicheId}
                          category={draft.category}
                          available={liveCategories}
                          loading={!data}
                          error={errors.category}
                          onNicheChange={(id) => {
                            if (createdBusiness || id === nicheId) return;
                            const nextExpert = id === expertConsultantsNiche;
                            setNicheId(id);
                            setDraft((current) => ({
                              ...current,
                              role: nextExpert ? 'expert' : 'provider',
                              category: nextExpert ? 'expert_advisory' : '',
                              alsoCategories: [],
                              ...(nextExpert !== expert
                                ? {
                                    expertRoles: [],
                                    modes: newProfessionalDraft(nextExpert).modes,
                                    credentials: '',
                                    specializations: '',
                                  }
                                : {}),
                            }));
                            setErrors({});
                            setConfirmed(false);
                          }}
                          onServiceChange={(term) => update('category', term)}
                          expertOptions={
                            <fieldset
                              className="registration-service-options"
                              aria-describedby={
                                errors.expertRoles ? 'registration-expert-role-error' : undefined
                              }
                            >
                              <legend>Expert consultants — your roles *</legend>
                              <div className="registration-trade-grid">
                                {expertRoleChoices.map(({ value, label }) => (
                                  <label className="registration-trade-choice" key={value}>
                                    <input
                                      type="checkbox"
                                      name="expertRoles"
                                      value={value}
                                      checked={draft.expertRoles.includes(value)}
                                      onChange={() =>
                                        update(
                                          'expertRoles',
                                          draft.expertRoles.includes(value)
                                            ? draft.expertRoles.filter((item) => item !== value)
                                            : [...draft.expertRoles, value],
                                        )
                                      }
                                    />
                                    <span className="svc-browse-icon" aria-hidden="true">
                                      <MarketplaceIcon name={serviceIcon(label, 'ruler')} />
                                    </span>
                                    <span>{label}</span>
                                  </label>
                                ))}
                              </div>
                              {errors.expertRoles ? (
                                <p
                                  id="registration-expert-role-error"
                                  role="alert"
                                  tabIndex={-1}
                                  className="professional-error"
                                >
                                  {errors.expertRoles}
                                </p>
                              ) : null}
                            </fieldset>
                          }
                          locked={!!createdBusiness}
                        />
                      )}
                      {field('businessName', 'Name', { max: 120, required: true, locked: true })}
                      {catalogueError ? (
                        <div role="alert" className="professional-error">
                          {catalogueError}
                          <Button
                            variant="outline"
                            onClick={() => retryCatalogue((value) => value + 1)}
                          >
                            Reload categories
                          </Button>
                        </div>
                      ) : !data ? (
                        <p role="status">Loading service categories…</p>
                      ) : null}
                    </section>
                    <section
                      className="professional-single-section"
                      aria-labelledby="registration-section-1"
                    >
                      <h3 id="registration-section-1">Service area</h3>
                      <div className="registration-area-heading">
                        <p>
                          Starts with the location selected on Buy N Build. You can edit it here.
                        </p>
                        {createdBusiness ? null : (
                          <button
                            type="button"
                            onClick={() => {
                              update('city', placeLabel(place));
                              update('pincode', place.pincode);
                              if (draft.city !== placeLabel(place)) update('locality', '');
                            }}
                          >
                            Use website location
                          </button>
                        )}
                      </div>
                      {field('city', 'City', {
                        max: 80,
                        required: true,
                        locked: true,
                        onChange: (city) => {
                          if (city.trim().toLowerCase() !== draft.city.trim().toLowerCase()) {
                            setAreas(null);
                            update('locality', '');
                          }
                          update('city', city);
                        },
                      })}
                      {field('pincode', 'Pincode', {
                        max: 6,
                        numeric: true,
                        required: true,
                        locked: true,
                      })}
                      <Field
                        label="Area you work from (optional)"
                        id="locality"
                        error={errors.locality}
                      >
                        <select
                          id="locality"
                          aria-label="Area you work from"
                          disabled={!!createdBusiness || !draft.city.trim()}
                          value={draft.locality}
                          aria-invalid={!!errors.locality}
                          aria-describedby={errors.locality ? 'locality-error' : undefined}
                          onChange={(event) => update('locality', event.target.value)}
                        >
                          <option value="">
                            {areas === null
                              ? 'Loading areas…'
                              : areas.length || draft.locality
                                ? 'Choose your area (optional)'
                                : 'No areas listed for this city'}
                          </option>
                          {[
                            ...new Set([
                              ...(draft.locality ? [draft.locality] : []),
                              ...(areas ?? []),
                            ]),
                          ].map((area) => (
                            <option key={area} value={area}>
                              {area}
                            </option>
                          ))}
                        </select>
                      </Field>
                    </section>
                    <section
                      className="professional-single-section"
                      aria-labelledby="registration-section-2"
                    >
                      <h3 id="registration-section-2">Professional details</h3>
                      <div className="professional-field-grid">
                        <PickOne
                          id="experienceYears"
                          label="Years of experience"
                          required
                          value={draft.experienceYears}
                          options={experienceChoices}
                          locked={!!createdBusiness}
                          error={errors.experienceYears}
                          onChange={(value) => update('experienceYears', value)}
                        />
                        <PickOne
                          id="projectsCompleted"
                          label="Projects completed"
                          value={draft.projectsCompleted}
                          options={
                            createdBusiness &&
                            !projectChoices.some(({ value }) => value === draft.projectsCompleted)
                              ? [
                                  ...projectChoices,
                                  {
                                    value: draft.projectsCompleted,
                                    label: draft.projectsCompleted,
                                  },
                                ]
                              : projectChoices
                          }
                          locked={!!createdBusiness}
                          error={errors.projectsCompleted}
                          onChange={(value) => update('projectsCompleted', value)}
                        />
                      </div>
                      <Choices
                        legend="Work you take on"
                        error={errors.specializations}
                        name="specializations"
                        options={(expert
                          ? expertSpecializationChoices
                          : providerSpecializationChoices
                        ).map((value) => ({ value, label: value }))}
                        selected={splitValues(draft.specializations)}
                        onToggle={(value) =>
                          update('specializations', toggleValue(draft.specializations, value))
                        }
                      />
                      <LanguagePicker
                        selected={splitValues(draft.languages)}
                        error={errors.languages}
                        onChange={(languages) => update('languages', languages.join(', '))}
                      />
                      <PickOne
                        id="gender"
                        label="Gender"
                        value={draft.gender}
                        options={genderChoices.map((choice) => choice)}
                        error={errors.gender}
                        onChange={(value) =>
                          update(
                            'gender',
                            genderChoices.find((choice) => choice.value === value)?.value ?? '',
                          )
                        }
                      />
                      <p className="registration-private-note">
                        Gender is optional and only visible in your registration settings.
                      </p>
                      <Choices
                        legend="Qualifications (optional)"
                        error={errors.credentials}
                        name="credentials"
                        options={(expert ? expertCredentialChoices : providerCredentialChoices).map(
                          (value) => ({ value, label: value }),
                        )}
                        selected={splitValues(draft.credentials)}
                        onToggle={(value) =>
                          update('credentials', toggleValue(draft.credentials, value))
                        }
                      />
                      {!expert ? (
                        <Choices
                          legend="Practical credentials"
                          name="workCredentials"
                          options={providerWorkCredentialChoices.map((value) => ({
                            value,
                            label: value,
                          }))}
                          selected={splitValues(draft.credentials)}
                          onToggle={(value) =>
                            update('credentials', toggleValue(draft.credentials, value))
                          }
                        />
                      ) : null}
                      {expert ? (
                        <fieldset className="professional-checks">
                          <legend>Consultation modes *</legend>
                          <div>
                            {(['video', 'chat', 'site_visit'] as const).map((mode) => (
                              <label key={mode}>
                                <input
                                  type="checkbox"
                                  checked={draft.modes.includes(mode)}
                                  onChange={() =>
                                    update(
                                      'modes',
                                      draft.modes.includes(mode)
                                        ? draft.modes.filter((value) => value !== mode)
                                        : [...draft.modes, mode],
                                    )
                                  }
                                />
                                {mode === 'video'
                                  ? 'Video call'
                                  : mode === 'chat'
                                    ? 'Private chat'
                                    : 'Site visit'}
                              </label>
                            ))}
                          </div>
                          {errors.modes ? <p role="alert">{errors.modes}</p> : null}
                        </fieldset>
                      ) : null}
                    </section>
                    <section
                      className="professional-single-section"
                      aria-labelledby="registration-section-3"
                    >
                      <h3 id="registration-section-3">Review</h3>
                      <article className="professional-preview">
                        <p>Public profile preview</p>
                        <h3>{draft.businessName}</h3>
                        <strong>{headlineFor(draft)}</strong>
                        <p>{expert ? roleLabels(draft.expertRoles).join(', ') : categoryName}</p>
                        {!expert && draft.alsoCategories.length ? (
                          <p>Also: {draft.alsoCategories.map(tradeName).join(', ')}</p>
                        ) : null}
                        <p>
                          {[draft.locality, draft.city].filter(Boolean).join(', ')}
                          {draft.pincode ? ` — ${draft.pincode}` : ''}
                        </p>
                        {draft.about ? <p>{draft.about}</p> : null}
                        <dl>
                          <div>
                            <dt>Experience</dt>
                            <dd>
                              {experienceChoices.find(
                                (choice) => choice.value === draft.experienceYears,
                              )?.label ?? 'Not specified'}
                            </dd>
                          </div>
                          <div>
                            <dt>Languages</dt>
                            <dd>{draft.languages || 'Not specified'}</dd>
                          </div>
                          <div>
                            <dt>Projects completed</dt>
                            <dd>{draft.projectsCompleted || 'Not specified'}</dd>
                          </div>
                          {draft.credentials ? (
                            <div>
                              <dt>Qualifications</dt>
                              <dd>{draft.credentials}</dd>
                            </div>
                          ) : null}
                          {draft.specializations ? (
                            <div>
                              <dt>Specializations</dt>
                              <dd>{draft.specializations}</dd>
                            </div>
                          ) : null}
                          {expert ? (
                            <div>
                              <dt>Consultations</dt>
                              <dd>
                                {draft.modes
                                  .map((mode) =>
                                    mode === 'video'
                                      ? 'Video call'
                                      : mode === 'chat'
                                        ? 'Private chat'
                                        : 'Site visit',
                                  )
                                  .join(', ')}
                              </dd>
                            </div>
                          ) : null}
                        </dl>
                      </article>
                      <p className="professional-privacy">
                        Your account contact information follows Buy N Build’s contact access
                        settings. A verified badge is a separate check we do afterwards.
                      </p>
                      <label className="professional-confirm">
                        <input
                          type="checkbox"
                          checked={confirmed}
                          onChange={(event) => setConfirmed(event.target.checked)}
                        />
                        I confirm these details describe my own business and professional
                        experience.
                      </label>
                    </section>
                  </fieldset>
                  {Object.values(errors).some(Boolean) ? (
                    <p role="alert" className="professional-error">
                      Check the highlighted details before publishing.
                    </p>
                  ) : null}
                  {submitError ? (
                    <p
                      role="alert"
                      data-testid="list-business-error"
                      className="professional-error"
                    >
                      {submitError} Your details are kept so you can retry.
                    </p>
                  ) : null}
                  <div className="professional-form-actions">
                    <Button
                      type="submit"
                      isLoading={saving}
                      disabled={
                        checking ||
                        !!accountError ||
                        !ready ||
                        (!createdBusiness && !data) ||
                        !confirmed ||
                        preview
                      }
                    >
                      {createdBusiness
                        ? 'Save professional profile'
                        : expert
                          ? 'Publish expert profile'
                          : 'Publish service profile'}
                    </Button>
                  </div>
                  <p className="professional-draft-note">
                    Your unfinished details are kept in this browser until you sign out. Nothing is
                    published until you confirm.
                  </p>
                </form>
              </>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

function Field({
  label,
  id,
  error,
  required,
  children,
}: {
  label: string;
  id: string;
  error?: string;
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="professional-field">
      <label htmlFor={id}>
        {label}
        {required ? <span aria-hidden="true"> *</span> : null}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** A labelled dropdown of fixed options. */
function PickOne({
  id,
  label,
  value,
  options,
  locked,
  required,
  error,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  options: readonly { value: string; label: string }[];
  locked?: boolean;
  required?: boolean;
  error?: string;
  onChange: (value: string) => void;
}) {
  return (
    <Field label={label} id={id} error={error} required={required}>
      <select
        id={id}
        aria-label={label}
        value={value}
        disabled={locked}
        required={required}
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-error` : undefined}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">Choose</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </Field>
  );
}

/**
 * A grid of options to tick — the form's way of asking without a box to type
 * in. Radios pick one, checkboxes several. A trade the database cannot take
 * yet is shown, marked, and cannot be picked.
 */
function LanguagePicker({
  selected,
  error,
  onChange,
}: {
  selected: string[];
  error?: string;
  onChange: (languages: string[]) => void;
}) {
  return (
    <Field label="Languages you speak" id="registration-language" required error={error}>
      <select
        id="registration-language"
        aria-label="Languages you speak"
        aria-invalid={!!error}
        aria-describedby={error ? 'registration-language-error' : undefined}
        disabled={selected.length >= 10}
        value=""
        onChange={(event) => {
          const language = event.target.value;
          if (language && !selected.includes(language) && selected.length < 10)
            onChange([...selected, language]);
        }}
      >
        <option value="">
          {selected.length >= 10 ? '10 languages selected' : 'Add a language'}
        </option>
        {languageChoices
          .filter((language) => !selected.includes(language))
          .map((language) => (
            <option key={language} value={language}>
              {language}
            </option>
          ))}
      </select>
      {selected.length ? (
        <ul className="registration-language-ribbon" aria-label="Selected languages">
          {selected.map((language) => (
            <li key={language}>
              <span>{language}</span>
              <button
                type="button"
                aria-label={`Remove ${language}`}
                data-tip="Remove"
                className={`relative ${ICON_TIP}`}
                onClick={(event) => {
                  // The cross goes with its language, so focus moves to one beside it, or the list.
                  const item = event.currentTarget.closest('li');
                  const beside = item?.nextElementSibling ?? item?.previousElementSibling;
                  (
                    beside?.querySelector('button') ??
                    document.getElementById('registration-language')
                  )?.focus();
                  onChange(selected.filter((each) => each !== language));
                }}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </Field>
  );
}

function Choices({
  legend,
  name,
  options,
  selected,
  onToggle,
  type = 'checkbox',
  required,
  error,
  note,
}: {
  legend: string;
  name: string;
  options: readonly { value: string; label: string; soon?: boolean }[];
  selected: readonly string[];
  onToggle: (value: string) => void;
  type?: 'checkbox' | 'radio';
  required?: boolean;
  error?: string;
  note?: string;
}) {
  return (
    <fieldset
      className="professional-checks"
      aria-describedby={error ? `${name}-error` : undefined}
    >
      <legend>
        {legend}
        {required ? <span aria-hidden="true"> *</span> : null}
      </legend>
      {note ? <small>{note}</small> : null}
      <div>
        {options.map((option) => (
          <label key={option.value} className={option.soon ? 'professional-soon' : undefined}>
            <input
              type={type}
              name={name}
              value={option.value}
              checked={selected.includes(option.value)}
              disabled={option.soon}
              onChange={() => onToggle(option.value)}
            />
            {option.label}
            {option.soon ? <small>Coming soon</small> : null}
          </label>
        ))}
      </div>
      {error ? (
        <p id={`${name}-error`} role="alert">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
export default ListYourBusinessPage;
