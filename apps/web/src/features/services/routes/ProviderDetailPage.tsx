import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import type { ProfessionalDetail } from '@buybuild/contracts/types';
import { zProfessionalDetail } from '@buybuild/contracts/schemas';
import { formatINR, formatPhone } from '@buybuild/utils/formatters';
import { ProfessionalProfileTabs } from '../components/ProfessionalProfileTabs';
import { ExampleEnquiryForm, ExampleRevealCard } from '../components/ExampleContact';
import {
  ProfessionalAvatar,
  ReferenceServicesNav,
  ServicesDialog,
} from '../components/ReferenceServices';
import { RevealContactCard } from '../../../shared/components/RevealContactCard';
import {
  LOCKED_CONTACT,
  exampleProfessionalDetail,
  findExampleProvider,
} from '../provider-contact';
import { serviceCall } from '../services.api';
import '../services-reference.css';

export function ProviderDetailPage() {
  const { providerCode } = useParams();
  const [data, setData] = useState<ProfessionalDetail | null>(null),
    [error, setError] = useState(''),
    [attempt, retry] = useState(0),
    [enquire, setEnquire] = useState(false);
  const example = findExampleProvider(providerCode);
  const contact = example?.contact ?? LOCKED_CONTACT;
  useEffect(() => {
    let current = true;
    setData(null);
    setError('');
    if (example) {
      setData(exampleProfessionalDetail(providerCode) ?? null);
      return;
    }
    serviceCall(`/professionals/${encodeURIComponent(providerCode ?? '')}`, zProfessionalDetail)
      .then((result) => {
        if (current) {
          setData(result);
          document.title = `${result.provider.businessName} — Buy N Build`;
        }
      })
      .catch((err: unknown) => {
        if (current) setError(err instanceof Error ? err.message : 'Could not load this profile.');
      });
    return () => {
      current = false;
    };
  }, [providerCode, attempt, example]);
  const expert = data?.profile?.isExpert,
    p = data?.provider;
  const fees = data?.offerings.map((offering) => offering.pricePaise) ?? [];
  return (
    <div className="services-reference" data-testid="provider-detail-page">
      <ReferenceServicesNav />
      <div className="service-profile-page">
        <Link className="service-profile-back" to={expert ? '/services/experts' : '/services'}>
          ← {expert ? 'Expert advisors' : 'Service providers'}
        </Link>
        {error ? (
          <div className="service-result-state" role="alert">
            <p>{error}</p>
            <button
              className="service-button service-button-outline"
              onClick={() => retry((n) => n + 1)}
            >
              Try again
            </button>
          </div>
        ) : !data || !p ? (
          <div className="service-loading-card animate-pulse" role="status">
            <span className="sr-only">Loading professional…</span>
          </div>
        ) : (
          <>
            <header className="service-profile-summary">
              <ProfessionalAvatar provider={p} />
              <div className="service-profile-identity">
                <div className="service-profile-title">
                  <h1>{p.businessName}</h1>
                  {p.isVerified ? <span className="service-verified-label">✓ Verified</span> : null}
                </div>
                <p className="service-profile-headline">
                  {data.profile?.headline || p.category.replace(/_/g, ' ')}
                </p>
                <p>{data.profile?.expertTypes.join(' · ')}</p>
                <div className="service-card-facts">
                  <span className="service-rating">
                    {p.averageRating == null ? 'Not rated' : `${p.averageRating.toFixed(1)} ★`}
                  </span>
                  <span>{p.ratingCount} reviews</span>
                  <span>{p.experienceYears}+ years</span>
                  <span>⌖ {[p.locality, p.city].filter(Boolean).join(', ')}</span>
                </div>
                {data.profile?.languages.length ? (
                  <p className="service-profile-language">
                    Languages: {data.profile.languages.join(', ')}
                  </p>
                ) : null}
              </div>
              <div className="service-profile-cta">
                {expert ? (
                  <>
                    <p>Consultation fee</p>
                    <strong>{fees.length ? formatINR(Math.min(...fees)) : 'No offers yet'}</strong>
                    {fees.length ? (
                      <Link
                        className="service-button service-button-primary"
                        to={`/services/experts/${p.listingCode}/book`}
                      >
                        Book appointment
                      </Link>
                    ) : null}
                  </>
                ) : (
                  <>
                    <p>Discuss your project directly</p>
                    {contact.state === 'public' ? (
                      <a
                        className="service-button service-button-primary"
                        href={`tel:${contact.phone}`}
                      >
                        Call {formatPhone(contact.phone)}
                      </a>
                    ) : (
                      <a className="service-button service-button-primary" href="#contact">
                        Reveal number
                      </a>
                    )}
                    {example ? (
                      <button
                        type="button"
                        className="service-button service-button-outline"
                        onClick={() => setEnquire(true)}
                      >
                        Send enquiry
                      </button>
                    ) : (
                      <Link
                        className="service-button service-button-outline"
                        to={`/services/request?provider=${encodeURIComponent(p.listingCode)}&category=${encodeURIComponent(p.category)}`}
                      >
                        Send enquiry
                      </Link>
                    )}
                  </>
                )}
              </div>
            </header>
            <ProfessionalProfileTabs code={p.listingCode} initialData={data} />
            <div className="service-profile-contact">
              {contact.state === 'public' ? (
                <div className="rounded-2xl border border-outline-variant p-5 mt-6" id="contact">
                  <h2 className="font-heading font-black text-base text-on-surface">
                    Connect with this professional
                  </h2>
                  <p className="mt-2 text-sm text-on-surface-variant">
                    <span className="service-subscribed-label">★ Subscribed</span> — this provider
                    shares their number with everyone.
                  </p>
                  <a
                    className="service-button service-button-primary mt-4"
                    href={`tel:${contact.phone}`}
                  >
                    Call {formatPhone(contact.phone)}
                  </a>
                </div>
              ) : example ? (
                <ExampleRevealCard listingCode={p.listingCode} businessName={p.businessName} />
              ) : (
                <RevealContactCard
                  subjectType="provider"
                  subjectCode={p.listingCode}
                  redirectTo={`/services/${p.listingCode}#contact`}
                  heading="Connect with this professional"
                  signInPrompt="Sign in to view contact details"
                  sharesWith="business"
                />
              )}
            </div>
            {enquire ? (
              <ServicesDialog
                title={`Send enquiry to ${p.businessName}`}
                onClose={() => setEnquire(false)}
              >
                <ExampleEnquiryForm
                  businessName={p.businessName}
                  onClose={() => setEnquire(false)}
                />
              </ServicesDialog>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
export default ProviderDetailPage;
