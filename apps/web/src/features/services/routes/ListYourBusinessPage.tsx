import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import type { ListProviderRequest } from '@buybuild/contracts/types';
import { Card } from '@buybuild/ui/Card';
import { Button } from '@buybuild/ui/Button';
import { listProvider } from '../providers-search.api';
import { useSelectedPlace } from '../../../shared/stores/location.store';

/**
 * Where a tradesperson lists their own business.
 *
 * The directory was seeded with four demo providers and nothing could add a
 * fifth — a plumber had no way onto a plumbing marketplace. The seller wizard
 * covers this eventually, but it collects Aadhaar, PAN and bank details before
 * it will list anyone, which is a lot to ask before you can be found at all.
 *
 * Deliberately short: the fields here are the ones a customer needs to decide
 * whether to call. Verification is a separate step, and the form says so
 * rather than implying that filling it in makes you verified.
 */
const TRADES = [
  { value: 'plumbers', label: 'Plumbing' },
  { value: 'electricians', label: 'Electrical' },
  { value: 'contractors', label: 'Contracting & civil work' },
  { value: 'architects', label: 'Architecture & design' },
] as const;

const inputClass =
  'w-full px-4 py-2.5 rounded-xl border border-outline-variant text-sm bg-surface-container-lowest font-medium focus:outline-none focus:ring-2 focus:ring-primary-container';

type Errors = Partial<Record<'businessName' | 'locality' | 'city', string>>;

export function ListYourBusinessPage() {
  const navigate = useNavigate();
  const place = useSelectedPlace();

  const [businessName, setBusinessName] = useState('');
  const [category, setCategory] = useState<ListProviderRequest['category']>('plumbers');
  const [about, setAbout] = useState('');
  const [locality, setLocality] = useState('');
  const [city, setCity] = useState(place.district);
  const [pincode, setPincode] = useState(place.pincode);
  const [experienceYears, setExperienceYears] = useState('');
  const [projectsCompleted, setProjectsCompleted] = useState('');

  const [errors, setErrors] = useState<Errors>({});
  const [submitError, setSubmitError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    document.title = 'List your business — Buy N Build';
  }, []);

  const validate = (): Errors => {
    const found: Errors = {};
    if (businessName.trim().length < 2) found.businessName = 'Enter the name customers will see';
    if (locality.trim().length < 2) found.locality = 'Which area do you work from?';
    if (city.trim().length < 2) found.city = 'Enter your city';
    return found;
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setIsSaving(true);
    setSubmitError('');
    try {
      const listed = await listProvider({
        businessName: businessName.trim(),
        category,
        locality: locality.trim(),
        city: city.trim(),
        ...(about.trim() ? { about: about.trim() } : {}),
        ...(/^[1-9][0-9]{5}$/.test(pincode.trim()) ? { pincode: pincode.trim() } : {}),
        ...(experienceYears ? { experienceYears: Number(experienceYears) } : {}),
        ...(projectsCompleted ? { projectsCompleted: Number(projectsCompleted) } : {}),
      });

      navigate(`/services/${listed.listingCode}`);
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Could not list your business.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="bg-surface min-h-screen">
      <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <Link to="/services" className="text-xs font-bold text-on-surface-variant hover:underline">
          ← Back to services
        </Link>

        <h1 className="font-heading font-black text-2xl sm:text-3xl text-on-surface mt-4">
          List your business
        </h1>
        <p className="text-sm text-on-surface-variant mt-2 leading-relaxed">
          You will appear in the directory straight away. Free, and no documents needed to be
          listed — the verified badge is a separate check we do afterwards.
        </p>

        <Card className="mt-6">
          <form onSubmit={handleSubmit} data-testid="list-business-form" className="space-y-4">
            <Field label="Business name" id="businessName" error={errors.businessName} required>
              <input
                id="businessName"
                className={inputClass}
                value={businessName}
                onChange={(event) => setBusinessName(event.target.value)}
                placeholder="Hubli Plumbing & Sanitary Works"
              />
            </Field>

            <Field label="Trade" id="category" required>
              <select
                id="category"
                className={inputClass}
                value={category}
                onChange={(event) =>
                  setCategory(event.target.value as ListProviderRequest['category'])
                }
              >
                {TRADES.map((trade) => (
                  <option key={trade.value} value={trade.value}>
                    {trade.label}
                  </option>
                ))}
              </select>
            </Field>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field label="Area you work from" id="locality" error={errors.locality} required>
                <input
                  id="locality"
                  className={inputClass}
                  value={locality}
                  onChange={(event) => setLocality(event.target.value)}
                  placeholder="Deshpande Nagar"
                />
              </Field>

              <Field label="City" id="city" error={errors.city} required>
                <input
                  id="city"
                  className={inputClass}
                  value={city}
                  onChange={(event) => setCity(event.target.value)}
                />
              </Field>

              <Field label="Pincode" id="pincode">
                <input
                  id="pincode"
                  inputMode="numeric"
                  className={inputClass}
                  value={pincode}
                  onChange={(event) => setPincode(event.target.value)}
                />
              </Field>

              <Field label="Years in the trade" id="experienceYears">
                <input
                  id="experienceYears"
                  inputMode="numeric"
                  className={inputClass}
                  value={experienceYears}
                  onChange={(event) => setExperienceYears(event.target.value.replace(/\D/g, ''))}
                  placeholder="12"
                />
              </Field>

              <Field label="Jobs completed" id="projectsCompleted">
                <input
                  id="projectsCompleted"
                  inputMode="numeric"
                  className={inputClass}
                  value={projectsCompleted}
                  onChange={(event) => setProjectsCompleted(event.target.value.replace(/\D/g, ''))}
                  placeholder="300"
                />
              </Field>
            </div>

            <Field label="What you do" id="about">
              <textarea
                id="about"
                rows={4}
                className={inputClass}
                value={about}
                onChange={(event) => setAbout(event.target.value)}
                placeholder="Bathroom fittings, drainage, borewell connections. Same-day callouts across Hubballi."
              />
            </Field>

            {submitError && (
              <p
                role="alert"
                data-testid="list-business-error"
                className="text-xs font-bold text-error bg-error-container/40 border border-error/30 rounded-xl p-3"
              >
                {submitError}
              </p>
            )}

            <Button type="submit" variant="primary" size="lg" isLoading={isSaving} className="w-full">
              List my business
            </Button>

            <p className="text-xs text-on-surface-variant leading-relaxed">
              Customers see your business name, trade and area. Your phone number is never shown on
              the directory — buyers ask for it, and each request is counted.
            </p>
          </form>
        </Card>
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
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-xs font-bold text-on-surface">
        {label} {required && <span className="text-error">*</span>}
      </label>
      {children}
      {error && (
        <p role="alert" className="text-xs font-bold text-error">
          {error}
        </p>
      )}
    </div>
  );
}

// Route module: the framework renders the default export for this path.
export default ListYourBusinessPage;
