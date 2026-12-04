import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';
import type { PublicProvider, ServiceCatalogue } from '@buybuild/contracts/types';
import { zProfessionalSettings } from '@buybuild/contracts/schemas';
import { Button } from '@buybuild/ui/Button';
import { useSession } from '../../../shared/stores/session.store';
import { showExampleProviders } from '../../../shared/lib/provider-contact';
import { placeLabel, useSelectedPlace } from '../../../shared/stores/location.store';
import { listDistrictAreas } from '../../../shared/api/geo.api';
import { catalogue, mutateService, serviceCall } from '../services.api';
import { myBusinesses } from '../../../shared/api/businesses.api';
import { listProvider } from '../providers-search.api';
import { ProviderServicePicker } from '../components/ProviderServicePicker';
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
import {
  experienceChoices,
  expertCredentialChoices,
  expertRoleChoices,
  expertSpecializationChoices,
  languageChoices,
  nicheForTerm,
  projectChoices,
  providerCredentialChoices,
  providerSpecializationChoices,
  rolesFromProfile,
  tradeLabel,
  tradeNiches,
} from '../onboarding-options';
import '../../../styles/services-reference.css';
import '../services-onboarding.css';

export function ListYourBusinessPage({ initialExpert = false }: { initialExpert?: boolean }) {
  const session = useSession(),
    place = useSelectedPlace(),
    location = useLocation();
  const [params] = useSearchParams();
  const localPreview = import.meta.env.DEV && params.get('preview') === '1';
  const startsExpert = initialExpert || params.get('category') === 'expert_advisory';
  const userId = localPreview ? 'local-form-preview' : session?.user.id;
  const draftKey = userId
    ? `buybuild-professional-draft:${userId}:${startsExpert ? 'expert' : 'provider'}`
    : '';
  const [draft, setDraft] = useState(() =>
    newProfessionalDraft(startsExpert, place.district, place.pincode),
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
  const [areas, setAreas] = useState<string[] | null>(null);
  const [complete, setComplete] = useState<PublicProvider | null>(null),
    [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState(''),
    [saving, setSaving] = useState(false),
    [confirmed, setConfirmed] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const expert = draft.role === 'expert';
  const update = <K extends keyof ProfessionalDraft>(key: K, value: ProfessionalDraft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: '' }));
    setConfirmed(false);
  };
  useEffect(() => {
    document.title = 'Join as a professional — BuyNBuild';
  }, []);
  useEffect(() => {
    if (!draftKey) return;
    const fallback = newProfessionalDraft(startsExpert, place.district, place.pincode);
    if (params.get('category')) fallback.category = params.get('category')!;
    let restored = fallback;
    try {
      restored = restoreProfessionalDraft(sessionStorage.getItem(draftKey), fallback);
    } catch {
      /* Storage is optional. */
    }
    setDraft({ ...restored, alsoCategories: [] });
    setNicheId(nicheForTerm(restored.category)?.id ?? '');
    setHydratedKey(draftKey);
    setCreatedBusiness(null);
    setComplete(null);
    setConfirmed(false);
    // Capture location defaults once per account, rather than overwriting the form when the header changes.
  }, [draftKey, startsExpert]);
  useEffect(() => {
    if (!ready || !draftKey || complete) return;
    try {
      sessionStorage.setItem(draftKey, JSON.stringify(draft));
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
          setBusinesses(value);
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
    if (!nicheId && draft.category) setNicheId(nicheForTerm(draft.category)?.id ?? '');
  }, [draft.category, nicheId]);
  // The city is the one picked with the location button at the top of the
  // page; the areas to choose from are that district's.
  useEffect(() => {
    if (!ready || createdBusiness) return;
    const city = placeLabel(place);
    setDraft((current) =>
      current.city === city
        ? current
        : { ...current, city, pincode: place.pincode || current.pincode, locality: '' },
    );
  }, [place, ready, createdBusiness]);
  useEffect(() => {
    if (localPreview) {
      setAreas([placeLabel(place)]);
      return;
    }
    let current = true;
    setAreas(null);
    listDistrictAreas(place)
      .then((result) => current && setAreas(result.areas))
      .catch(() => current && setAreas([]));
    return () => {
      current = false;
    };
  }, [place, localPreview]);
  const publish = async () => {
    const found = onboardingErrors(draft, 3);
    if (!/^[1-9][0-9]{5}$/.test(draft.pincode.trim()))
      found.pincode = 'Enter a valid six-digit pincode.';
    if (draft.experienceYears === '') found.experienceYears = 'Choose your experience.';
    if (draft.projectsCompleted === '') found.projectsCompleted = 'Choose your completed projects.';
    if (!splitValues(draft.specializations).length)
      found.specializations = 'Choose the work you take on.';
    if (!splitValues(draft.languages).length) found.languages = 'Choose at least one language.';
    if (!draft.credentials.trim())
      found.credentials = 'Choose a qualification or experience option.';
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
        sessionStorage.removeItem(draftKey);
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
  const categoryName =
    tradeLabel(draft.category) ??
    data?.categories.find((category) => category.slug === draft.category)?.name ??
    draft.category.replaceAll('_', ' ');
  // Only a category the database already has can be published under. Sheet1
  // trades it lacks show as coming soon until migration 0054 has run.
  const liveCategories = new Set((data?.categories ?? []).map((category) => category.slug));
  const field = (
    key: 'businessName' | 'pincode',
    label: string,
    options: {
      max?: number;
      required?: boolean;
      numeric?: boolean;
      multiline?: boolean;
      placeholder?: string;
      locked?: boolean;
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
          onChange={(event) =>
            update(
              key,
              options.numeric ? event.target.value.replace(/\D/g, '') : event.target.value,
            )
          }
        />
      )}
    </Field>
  );
  return (
    <div className="services-reference professional-onboarding professional-single-page">
      <div className="professional-onboarding-shell">
        <Link to={expert ? '/services/experts' : '/services'} className="professional-back">
          ← Back to services
        </Link>
        <header className="professional-intro">
          <p>Grow your business with BuyNBuild</p>
          <h1>{expert ? 'Become an expert advisor' : 'Become a service provider'}</h1>
          <p>
            {expert
              ? 'Bring your expertise to people planning, building and improving their spaces.'
              : 'Help customers near you find your trade, experience and services.'}
          </p>
        </header>
        <div className="professional-onboarding-layout">
          <section className="professional-form-panel" aria-label="Professional onboarding">
            {!session && !localPreview ? (
              <div className="professional-account">
                <h2>Start with your BuyNBuild account</h2>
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
                  Your phone number follows BuyNBuild’s contact access settings. Creating a profile
                  does not grant a verified badge.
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
                      <fieldset className="professional-role-picker" disabled={!!createdBusiness}>
                        <legend>I am joining as</legend>
                        {(['provider', 'expert'] as const).map((role) => (
                          <label key={role}>
                            <input
                              type="radio"
                              name="professional-role"
                              checked={draft.role === role}
                              onChange={() => {
                                update('role', role);
                                update('category', role === 'expert' ? 'expert_advisory' : '');
                              }}
                            />
                            <strong>
                              {role === 'provider' ? 'Service provider' : 'Expert advisor'}
                            </strong>
                            <small>
                              {role === 'provider'
                                ? 'Repairs, installations and project work'
                                : 'Professional advice and consultations'}
                            </small>
                          </label>
                        ))}
                      </fieldset>
                      {!expert && createdBusiness ? (
                        <p>
                          Listed under <strong>{categoryName}</strong>
                          {draft.alsoCategories.length
                            ? `, also ${draft.alsoCategories
                                .map((term) => tradeLabel(term) ?? term.replaceAll('_', ' '))
                                .join(', ')}`
                            : ''}
                          . A listing keeps its services; list another business to work in a
                          different niche.
                        </p>
                      ) : !expert ? (
                        <>
                          <ProviderServicePicker
                            nicheId={nicheId}
                            category={draft.category}
                            available={liveCategories}
                            loading={!data}
                            error={errors.category}
                            onNicheChange={(id) => {
                              setNicheId(id);
                              update('category', '');
                              update('alsoCategories', []);
                            }}
                            onServiceChange={(term) => {
                              update('category', term);
                              update(
                                'alsoCategories',
                                draft.alsoCategories.filter((item) => item !== term),
                              );
                            }}
                          />
                        </>
                      ) : (
                        <details
                          className="professional-service-picker"
                          open={!!errors.expertRoles}
                        >
                          <summary>
                            {draft.expertRoles.length
                              ? roleLabels(draft.expertRoles).join(', ')
                              : 'Choose your expert roles'}
                          </summary>
                          <p>Build and Repair / Expert Consultants</p>
                          <Choices
                            legend="Your roles"
                            name="expertRoles"
                            required
                            error={errors.expertRoles}
                            options={expertRoleChoices.map((choice) => ({
                              value: choice.value,
                              label: choice.label,
                            }))}
                            selected={draft.expertRoles}
                            onToggle={(value) =>
                              update(
                                'expertRoles',
                                draft.expertRoles.includes(value)
                                  ? draft.expertRoles.filter((item) => item !== value)
                                  : [...draft.expertRoles, value],
                              )
                            }
                            note="Choose every role you advise in. Customers find you by these."
                          />
                        </details>
                      )}
                      {field(
                        'businessName',
                        expert ? 'Professional or business name' : 'Business name',
                        {
                          max: 120,
                          required: true,
                          locked: true,
                          placeholder: 'Your name, business or consulting practice',
                        },
                      )}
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
                      <Field label="City" id="city" error={errors.city} required>
                        <input id="city" value={draft.city} readOnly disabled />
                        {createdBusiness ? null : (
                          <small>
                            Change the city with the location button at the top of the page.
                          </small>
                        )}
                      </Field>
                      <Field
                        label="Area you work from"
                        id="locality"
                        error={errors.locality}
                        required
                      >
                        <select
                          id="locality"
                          value={draft.locality}
                          disabled={!!createdBusiness || areas === null}
                          aria-invalid={!!errors.locality}
                          onChange={(event) => update('locality', event.target.value)}
                        >
                          <option value="">
                            {areas === null ? 'Loading areas…' : 'Choose your area'}
                          </option>
                          {[
                            ...new Set([
                              ...(draft.locality ? [draft.locality] : []),
                              ...(areas ?? []),
                              ...(areas?.length === 0 && draft.city ? [draft.city] : []),
                            ]),
                          ].map((name) => (
                            <option key={name} value={name}>
                              {name}
                            </option>
                          ))}
                        </select>
                      </Field>
                      {field('pincode', 'Pincode', {
                        max: 6,
                        numeric: true,
                        required: true,
                        locked: true,
                      })}
                      <p>
                        Customers see your area and city. Set the pincodes you serve when adding
                        packages in your workspace.
                      </p>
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
                          required
                          value={draft.projectsCompleted}
                          options={projectChoices}
                          locked={!!createdBusiness}
                          error={errors.projectsCompleted}
                          onChange={(value) => update('projectsCompleted', value)}
                        />
                      </div>
                      <Choices
                        legend="Work you take on"
                        required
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
                      <Choices
                        legend="Languages you speak"
                        required
                        name="languages"
                        error={errors.languages}
                        options={languageChoices.map((value) => ({ value, label: value }))}
                        selected={splitValues(draft.languages)}
                        onToggle={(value) =>
                          update('languages', toggleValue(draft.languages, value))
                        }
                      />
                      <Choices
                        legend="Qualifications and experience"
                        required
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
                          <p>
                            Also:{' '}
                            {draft.alsoCategories
                              .map((term) => tradeLabel(term) ?? term.replaceAll('_', ' '))
                              .join(', ')}
                          </p>
                        ) : null}
                        <p>
                          {draft.locality}, {draft.city}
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
                            <dd>{draft.projectsCompleted || '0'}</dd>
                          </div>
                          {draft.credentials ? (
                            <div>
                              <dt>Qualifications and experience</dt>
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
                        Your account contact information follows BuyNBuild’s contact access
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
                    Your unfinished details are kept in this tab for your signed-in account. Nothing
                    is published until you confirm.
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
