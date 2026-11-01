import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import type { ProfessionalDetail } from '@buybuild/contracts/types';
import { zProfessionalDetail } from '@buybuild/contracts/schemas';
import { formatINR } from '@buybuild/utils/formatters';
import { ProfessionalProfileTabs } from '../components/ProfessionalProfileTabs';
import { ProfessionalAvatar, ReferenceServicesNav } from '../components/ReferenceServices';
import { RevealContactCard } from '../../../shared/components/RevealContactCard';
import { serviceCall } from '../services.api';
import '../services-reference.css';

export function ProviderDetailPage() {
  const { providerCode } = useParams();
  const [data, setData] = useState<ProfessionalDetail | null>(null),
    [error, setError] = useState(''),
    [attempt, retry] = useState(0);
  useEffect(() => {
    let current = true;
    setData(null);
    setError('');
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
  }, [providerCode, attempt]);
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
                    <a className="service-button service-button-primary" href="#contact">
                      Connect now
                    </a>
                  </>
                )}
              </div>
            </header>
            <ProfessionalProfileTabs code={p.listingCode} initialData={data} />
            <div className="service-profile-contact">
              <RevealContactCard
                subjectType="provider"
                subjectCode={p.listingCode}
                redirectTo={`/services/${p.listingCode}#contact`}
                heading="Connect with this professional"
                signInPrompt="Sign in to view contact details"
                sharesWith="business"
              />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
export default ProviderDetailPage;
