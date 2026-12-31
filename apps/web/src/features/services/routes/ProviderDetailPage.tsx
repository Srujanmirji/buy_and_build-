import { useEffect, useState } from 'react';
import { useParams } from 'react-router';
import type { LoaderFunctionArgs, MetaFunction } from 'react-router';
import { visitorHeaders } from '../../../shared/api/api-origin';
import { loaded } from '../../../shared/api/problem';
import { RouteErrorBoundary } from '../../../shared/components/RouteErrorBoundary';
import type { ProfessionalDetail, PublicProvider } from '@buybuild/contracts/types';
import { zProfessionalDetail } from '@buybuild/contracts/schemas';
import { savedName, tradeName } from '@buybuild/contracts/trade-labels';
import { formatPhone } from '@buybuild/utils/formatters';
import { ProfessionalProfileTabs } from '../components/ProfessionalProfileTabs';
import { TrustBadge } from '../../../shared/components/TrustBadge';
import { ExampleRevealCard } from '../components/ExampleContact';
import { InterestDialog } from '../components/InterestDialog';
import { ProfessionalAvatar } from '../components/ReferenceServices';
import { RevealContactCard } from '../../../shared/components/RevealContactCard';
import { ReportProvider } from '../components/ReportProvider';
import { ServiceTrail } from '../components/ServiceTrail';
import { LOCKED_CONTACT } from '../../../shared/lib/provider-contact';
import {
  exampleProfessionalDetail,
  findExampleProvider,
  providerServiceNames,
} from '../directory-examples';
import { serviceCall } from '../services.api';
import '../../../styles/services-reference.css';
import { pageUrl, publicPageTags } from '../../../shared/lib/page-meta';

/**
 * Only whether the professional exists, and their name for the title. The
 * profile itself still loads in the browser with the visitor's session, so
 * nothing here depends on who is looking. An unknown code is a real 404.
 */
export async function loader({ params, request }: LoaderFunctionArgs) {
  const example = findExampleProvider(params.providerCode);
  if (example) return pageFacts(example.provider);
  const detail = await loaded(
    serviceCall(
      `/professionals/${encodeURIComponent(params.providerCode ?? '')}`,
      zProfessionalDetail,
      { headers: visitorHeaders(request) },
    ),
  );
  return pageFacts(detail.provider);
}

/** An expert's page opens under both addresses; the one their links use is the page's own. */
function pageFacts({ businessName, category, listingCode }: PublicProvider) {
  const directory = category === 'expert_advisory' ? '/services/experts' : '/services';
  return { name: businessName, path: `${directory}/${encodeURIComponent(listingCode)}` };
}

export const meta: MetaFunction<typeof loader> = ({ data, matches }) =>
  data
    ? publicPageTags({
        title: `${data.name} — Buy N Build`,
        description: `${data.name} on Buy N Build: the services they offer, their work and how to reach them.`,
        url: pageUrl(matches, data.path),
      })
    : [{ title: 'Professional not found — Buy N Build' }];

export { RouteErrorBoundary as ErrorBoundary };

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
  return (
    <div className="services-reference" data-testid="provider-detail-page">
      <div className="service-profile-page">
        {/* Inside the page container, so it lines up with the profile below it. */}
        <ServiceTrail
          steps={[
            ...(expert ? [{ name: 'Expert advisors', to: '/services/experts' }] : []),
            ...(p ? [{ name: p.businessName }] : []),
          ]}
        />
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
                  <TrustBadge subscribed={contact.state === 'public'} verified={p.isVerified} />
                </div>
                <p className="service-profile-headline">
                  {savedName(data.profile?.headline ?? '') || tradeName(p.category)}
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
                  <button
                    type="button"
                    className="service-button service-button-outline"
                    onClick={() => setEnquire(true)}
                  >
                    I’m interested
                  </button>
                </>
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
                    This provider shares their number with everyone.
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
              {example ? null : <ReportProvider listingCode={p.listingCode} />}
            </div>
            {enquire ? (
              <InterestDialog
                listingCode={p.listingCode}
                businessName={p.businessName}
                services={
                  providerServiceNames(p.listingCode).length
                    ? providerServiceNames(p.listingCode)
                    : [p.category.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase())]
                }
                interestCount={p.interestCount}
                isExample={Boolean(example)}
                onClose={() => setEnquire(false)}
              />
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
export default ProviderDetailPage;
