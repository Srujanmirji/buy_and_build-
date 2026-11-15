import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';
import type { PublicProvider, ServiceCatalogue } from '@buybuild/contracts/types';
import { zExpertType, zProfessionalSettings } from '@buybuild/contracts/schemas';
import { Button } from '@buybuild/ui/Button';
import { useSession } from '../../../shared/stores/session.store';
import { useSelectedPlace } from '../../../shared/stores/location.store';
import { catalogue, mutateService, serviceCall } from '../services.api';
import { myBusinesses } from '../../../shared/api/businesses.api';
import { listProvider } from '../providers-search.api';
import { expertSpecializations } from '../service-types';
import {
  businessInput,
  newProfessionalDraft,
  onboardingErrors,
  onboardingSteps,
  professionalInput,
  restoreProfessionalDraft,
  splitValues,
  type ProfessionalDraft,
} from '../onboarding';
import '../../../styles/services-reference.css';
import '../services-onboarding.css';

export function ListYourBusinessPage({ initialExpert = false }: { initialExpert?: boolean }) {
  const session = useSession(),
    place = useSelectedPlace(),
    location = useLocation();
  const [params] = useSearchParams();
  const startsExpert = initialExpert || params.get('category') === 'expert_advisory';
  const userId = session?.user.id;
  const draftKey = userId
    ? `buybuild-professional-draft:${userId}:${startsExpert ? 'expert' : 'provider'}`
    : '';
  const [draft, setDraft] = useState(() =>
    newProfessionalDraft(startsExpert, place.district, place.pincode),
  );
  const [hydratedKey, setHydratedKey] = useState(''),
    [step, setStep] = useState(0);
  const ready = !!draftKey && hydratedKey === draftKey;
  const [data, setData] = useState<ServiceCatalogue | null>(null),
    [catalogueError, setCatalogueError] = useState('');
  const [catalogueAttempt, retryCatalogue] = useState(0),
    [accountAttempt, retryAccount] = useState(0);
  const [businesses, setBusinesses] = useState<PublicProvider[]>([]),
    [accountError, setAccountError] = useState('');
  const [businessesOwner, setBusinessesOwner] = useState('');
  const [checkingAccount, setCheckingAccount] = useState(false);
  const [checkingProfile, setCheckingProfile] = useState(false);
  const checking = checkingAccount || checkingProfile;
  const [createdBusiness, setCreatedBusiness] = useState<PublicProvider | null>(null);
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
    setDraft(restored);
    setHydratedKey(draftKey);
    setStep(0);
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
  }, [catalogueAttempt]);
  useEffect(() => {
    if (!userId) return;
    let current = true;
    setCheckingAccount(true);
    setAccountError('');
    myBusinesses()
      .then((value) => {
        if (current) {
          setBusinesses(value);
          setBusinessesOwner(userId);
        }
      })
      .catch(() => {
        if (current)
          setAccountError('We could not check your existing listings. Retry before continuing.');
      })
      .finally(() => {
        if (current) setCheckingAccount(false);
      });
    return () => {
      current = false;
    };
  }, [userId, accountAttempt]);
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
          locality: existing.locality,
          city: existing.city,
          pincode: existing.pincode ?? '',
          about: existing.about ?? '',
          experienceYears: String(existing.experienceYears),
          projectsCompleted: String(existing.projectsCompleted),
          ...(settings.profile
            ? {
                headline: settings.profile.headline,
                expertTypes: settings.profile.expertTypes,
                specializations: settings.profile.specializations.join(', '),
                languages: settings.profile.languages.join(', '),
                credentials: settings.profile.credentials,
                modes: settings.profile.consultationModes,
              }
            : {}),
        }));
        setStep(2);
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
  }, [step, complete]);
  const changeStep = (value: number) => {
    setStep(value);
    setErrors({});
    setSubmitError('');
  };
  const next = () => {
    const found = onboardingErrors(draft, step);
    if (
      step === 0 &&
      !createdBusiness &&
      !data?.categories.some((category) => category.slug === draft.category)
    )
      found.category = 'Choose an available service category.';
    setErrors(found);
    if (!Object.keys(found).length) changeStep(step + 1);
  };
  const publish = async () => {
    const found = onboardingErrors(draft, 3);
    setErrors(found);
    if (Object.keys(found).length || !confirmed || !session || saving) return;
    setSaving(true);
    setSubmitError('');
    try {
      const business = createdBusiness ?? (await listProvider(businessInput(draft)));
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
    data?.categories.find((category) => category.slug === draft.category)?.name ??
    draft.category.replaceAll('_', ' ');
  const groups = [
    ...new Set(
      (data?.categories ?? [])
        .filter((category) => category.slug !== 'expert_advisory')
        .map((category) => category.group),
    ),
  ].sort();
  const field = (
    key: Exclude<keyof ProfessionalDraft, 'role' | 'expertTypes' | 'modes'>,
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
    <div className="services-reference professional-onboarding">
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
          <aside className="professional-guide" aria-label="Onboarding guide">
            <h2>Your work. Your profile.</h2>
            <p>
              Create your listing, then add portfolio photos, packages and availability from your
              workspace.
            </p>
            <ol>
              {onboardingSteps.map((label, index) => (
                <li key={label} aria-current={!complete && step === index ? 'step' : undefined}>
                  <span>{complete || index < step ? '✓' : index + 1}</span>
                  <div>
                    <strong>{label}</strong>
                    <small>
                      {
                        [
                          'Choose how you work',
                          'Help local customers find you',
                          'Show your skills and experience',
                          'Check before publishing',
                        ][index]
                      }
                    </small>
                  </div>
                </li>
              ))}
            </ol>
            <div className="professional-guide-note">
              <strong>Payments stay direct</strong>
              <p>Agree the scope and price with your customer. Customers pay you directly.</p>
            </div>
          </aside>
          <section className="professional-form-panel" aria-label="Professional onboarding">
            {!session ? (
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
                  <p>
                    Step {step + 1} of {onboardingSteps.length}
                  </p>
                  <h2 tabIndex={-1} ref={heading}>
                    {onboardingSteps[step]}
                  </h2>
                  <p>
                    {
                      [
                        'Tell customers who you are and choose your main trade.',
                        'Use the area and city where customers can hire you.',
                        'Show what you know and how you work.',
                        'Check your public details before your profile goes live.',
                      ][step]
                    }
                  </p>
                </div>
                {checking ? <p role="status">Checking your saved listings…</p> : null}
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
                    if (step < 3) next();
                    else void publish();
                  }}
                >
                  <fieldset
                    disabled={saving || checking || !!accountError}
                    className="professional-fields"
                  >
                    {step === 0 ? (
                      <>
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
                        {!expert ? (
                          <Field
                            label="Primary trade"
                            id="category"
                            error={errors.category}
                            required
                          >
                            <select
                              id="category"
                              value={draft.category}
                              disabled={!!createdBusiness || !data}
                              onChange={(event) => update('category', event.target.value)}
                            >
                              <option value="">Choose your trade</option>
                              {groups.map((group) => (
                                <optgroup key={group} label={group}>
                                  {data?.categories
                                    .filter(
                                      (category) =>
                                        category.group === group &&
                                        category.slug !== 'expert_advisory',
                                    )
                                    .sort((a, b) => a.name.localeCompare(b.name))
                                    .map((category) => (
                                      <option key={category.slug} value={category.slug}>
                                        {category.name}
                                      </option>
                                    ))}
                                </optgroup>
                              ))}
                            </select>
                            <small>
                              Add services and packages in your workspace after publishing.
                            </small>
                          </Field>
                        ) : (
                          <p>Your listing will appear under Expert advisors.</p>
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
                      </>
                    ) : null}
                    {step === 1 ? (
                      <>
                        {field('locality', 'Area you work from', {
                          max: 80,
                          required: true,
                          locked: true,
                          placeholder: 'For example, Vidyanagar',
                        })}
                        <div className="professional-field-grid">
                          {field('city', 'City', { max: 80, required: true, locked: true })}
                          {field('pincode', 'Pincode', { max: 6, numeric: true, locked: true })}
                        </div>
                        <p>
                          Customers see your locality and city. Set the pincodes you serve when
                          adding packages in your workspace.
                        </p>
                      </>
                    ) : null}
                    {step === 2 ? (
                      <>
                        {field('headline', 'Professional headline', {
                          max: 160,
                          required: true,
                          placeholder: expert
                            ? 'Residential structural design and advice'
                            : 'Electrical installations and earthing solutions',
                        })}
                        <div className="professional-field-grid">
                          {field('experienceYears', 'Years of experience', {
                            max: 2,
                            numeric: true,
                            locked: true,
                          })}
                          {field('projectsCompleted', 'Projects completed', {
                            max: 6,
                            numeric: true,
                            locked: true,
                          })}
                        </div>
                        {field('about', 'About your work', {
                          max: 2000,
                          multiline: true,
                          locked: true,
                          placeholder:
                            'Describe the work you handle and what customers can expect.',
                        })}
                        {expert ? (
                          <fieldset className="professional-checks">
                            <legend>Professional roles *</legend>
                            <small>Choose all roles that describe your expertise.</small>
                            <div>
                              {zExpertType.options.map((type) => (
                                <label key={type}>
                                  <input
                                    type="checkbox"
                                    checked={draft.expertTypes.includes(type)}
                                    onChange={() =>
                                      update(
                                        'expertTypes',
                                        draft.expertTypes.includes(type)
                                          ? draft.expertTypes.filter((item) => item !== type)
                                          : [...draft.expertTypes, type],
                                      )
                                    }
                                  />
                                  {type}
                                </label>
                              ))}
                            </div>
                            {errors.expertTypes ? <p role="alert">{errors.expertTypes}</p> : null}
                          </fieldset>
                        ) : null}
                        {field('specializations', 'Specializations (comma separated)', {
                          max: 2000,
                          placeholder: 'For example, Residential, Renovation',
                        })}
                        {expert ? (
                          <div
                            className="professional-suggestions"
                            aria-label="Suggested specializations"
                          >
                            {expertSpecializations.slice(0, 5).map((value) => (
                              <button
                                key={value}
                                type="button"
                                aria-pressed={splitValues(draft.specializations).includes(value)}
                                onClick={() =>
                                  update(
                                    'specializations',
                                    (splitValues(draft.specializations).includes(value)
                                      ? splitValues(draft.specializations).filter(
                                          (item) => item !== value,
                                        )
                                      : [...splitValues(draft.specializations), value]
                                    ).join(', '),
                                  )
                                }
                              >
                                {value}
                              </button>
                            ))}
                          </div>
                        ) : null}
                        {field('languages', 'Languages (comma separated)', {
                          max: 500,
                          placeholder: 'English, Kannada, Hindi',
                        })}
                        {field('credentials', 'Qualifications and experience', {
                          max: 2000,
                          multiline: true,
                        })}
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
                      </>
                    ) : null}
                    {step === 3 ? (
                      <>
                        <article className="professional-preview">
                          <p>Public profile preview</p>
                          <h3>{draft.businessName}</h3>
                          <strong>{draft.headline}</strong>
                          <p>{expert ? draft.expertTypes.join(', ') : categoryName}</p>
                          <p>
                            {draft.locality}, {draft.city}
                            {draft.pincode ? ` — ${draft.pincode}` : ''}
                          </p>
                          {draft.about ? <p>{draft.about}</p> : null}
                          <dl>
                            <div>
                              <dt>Experience</dt>
                              <dd>{draft.experienceYears || '0'} years</dd>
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
                        <div className="professional-review-edit">
                          <Button
                            variant="ghost"
                            onClick={() => changeStep(createdBusiness ? 2 : 0)}
                          >
                            Edit details
                          </Button>
                        </div>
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
                      </>
                    ) : null}
                  </fieldset>
                  {Object.values(errors).some(Boolean) ? (
                    <p role="alert" className="professional-error">
                      Check the highlighted details before continuing.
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
                    {step > 0 ? (
                      <Button
                        variant="outline"
                        disabled={saving || checking}
                        onClick={() => changeStep(step - 1)}
                      >
                        Back
                      </Button>
                    ) : (
                      <span />
                    )}
                    <Button
                      type="submit"
                      isLoading={saving}
                      disabled={
                        checking ||
                        !!accountError ||
                        !ready ||
                        (step === 0 && !createdBusiness && !data) ||
                        (step === 3 && !confirmed)
                      }
                    >
                      {step === 3
                        ? createdBusiness
                          ? 'Save professional profile'
                          : expert
                            ? 'Publish expert profile'
                            : 'Publish service profile'
                        : 'Continue'}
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
export default ListYourBusinessPage;
