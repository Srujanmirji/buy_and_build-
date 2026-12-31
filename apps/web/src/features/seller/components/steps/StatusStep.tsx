import { Link } from 'react-router';
import { Badge } from '@buybuild/ui/Badge';
import { Button } from '@buybuild/ui/Button';
import { SELLER_SUPPORT_EMAIL, SUPPORT_PHONE } from '../../../../shared/lib/contact-details';
import type { SellerApplication } from '../../types';
import { SELLER_DOCUMENTS } from '../../seller.api';
import { DocumentUpload } from '../../../../shared/components/DocumentUpload';
import { describeApplication } from '../../application-state';
import { useIsOrderingOpen, useMaterialsOrdering } from '../../../../shared/hooks/use-materials-ordering';
import { MarketplaceIcon } from '../../../../shared/components/MarketplaceIcon';

interface StatusStepProps {
  application: SellerApplication;
  onUpdateInfo?: () => void;
  onCompleteBusiness?: () => void;
}

/** Everything the wizard asks for, for somebody who sent the form without it. */
function documentKinds(isMaterials: boolean, isOrderingOpen: boolean) {
  return [
    { kind: 'pan', label: 'PAN card copy' },
    { kind: 'address_proof', label: 'Address proof' },
    ...(isMaterials
      ? [
          { kind: 'gst_certificate', label: 'GST registration certificate', hint: 'If you have a GSTIN' },
          { kind: 'business_proof', label: 'Business registration proof' },
        ]
      : []),
    ...(isMaterials && isOrderingOpen
      ? [{ kind: 'bank_proof', label: 'Cancelled cheque or bank statement' }]
      : []),
  ];
}

const TIMELINE = ['Submitted', 'Identity review', 'Business review', 'Decision'] as const;

/**
 * Where an applicant's own application has got to.
 *
 * Everything here comes from the server. It previously did not: the screen
 * switched on statuses the API has never sent, so an approved applicant saw an
 * empty card; it invented a reference number and a submission date when the
 * real ones were missing; it told anyone asked for more information that their
 * GST certificate was blurry, whatever the reviewer had actually written; and
 * it shipped a row of buttons letting the applicant change their own displayed
 * status.
 */
export function StatusStep({ application, onUpdateInfo }: StatusStepProps) {
  const state = describeApplication(application.status);
  const isOrdering = useMaterialsOrdering();
  const isOrderingOpen = useIsOrderingOpen();

  const submittedDate =
    application.submittedAt === undefined
      ? null
      : new Date(application.submittedAt).toLocaleDateString('en-IN', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        });

  return (
    <div className="space-y-6" data-testid="step-status">
      <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 space-y-8 max-w-3xl mx-auto text-left shadow-sm">
        <div className="text-center space-y-3">
          <div className="w-16 h-16 rounded-full bg-slate-100 text-slate-900 mx-auto flex items-center justify-center text-2xl font-black shadow-inner">
            <MarketplaceIcon name={state.icon} className="h-7 w-7" />
          </div>

          {/* Only when there is one. An invented reference is worse than none:
              somebody quotes it to support, who cannot find it. */}
          {application.referenceId && (
            <Badge
              variant="secondary"
              className="bg-amber-100 text-amber-900 font-extrabold text-xs"
            >
              Reference: {application.referenceId}
            </Badge>
          )}

          <h1 className="font-heading font-black text-2xl sm:text-3xl text-slate-900">
            {state.title}
          </h1>

          <p className="text-xs sm:text-sm text-slate-600 font-medium max-w-lg mx-auto leading-relaxed">
            {state.body}
          </p>
        </div>

        <div className="p-5 bg-slate-50 rounded-xl border border-slate-200 space-y-4">
          <h3 className="font-heading font-bold text-xs text-slate-800 uppercase tracking-wider">
            Progress
          </h3>

          <ol className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-center">
            {TIMELINE.map((label, index) => {
              const step = index + 1;
              const isDone = step < state.stage || (state.isDecided && step <= state.stage);
              const isHere = step === state.stage && !isDone;

              return (
                <li key={label} className="space-y-1">
                  <div
                    className={`w-7 h-7 rounded-full text-xs font-bold mx-auto flex items-center justify-center ${
                      isDone
                        ? 'bg-emerald-600 text-white'
                        : isHere
                          ? 'bg-amber-400 text-brand-ink ring-2 ring-amber-200'
                          : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {isDone ? <MarketplaceIcon name="check" className="h-4 w-4" /> : step}
                  </div>
                  <span className="text-xs font-bold text-slate-900 block">{label}</span>
                  {/* Said only where it is known: a date under a step nobody
                      has reached yet is an invented date. */}
                  {step === 1 && submittedDate !== null && (
                    <span className="text-[10px] text-slate-600 font-medium block">
                      {submittedDate}
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
        </div>

        {/*
          The reviewer's own words, not a stand-in for them. This screen used to
          tell everybody the same invented thing about a blurry GST certificate,
          which sent applicants to fix a document that was never the problem.
        */}
        {application.reviewNotes && (
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 space-y-3">
            <p className="text-sm font-bold text-amber-900">What our reviewer said</p>
            <p className="text-xs text-amber-950 leading-relaxed font-medium">
              {application.reviewNotes}
            </p>
            {application.status === 'more_info_required' && onUpdateInfo && (
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={onUpdateInfo}
                className="bg-amber-700 hover:bg-amber-800 text-white font-bold text-xs"
              >
                Update my application
              </Button>
            )}
          </div>
        )}

        {(application.status === 'submitted' || application.status === 'more_info_required') && (
          <div className="space-y-3">
            <p className="text-xs text-slate-600 font-medium leading-relaxed">
              {application.status === 'submitted'
                ? 'We check these before we decide. Add any that are missing.'
                : 'Add or replace a document here, then update your application and send it again so we know it is ready.'}
            </p>
            <DocumentUpload
              api={SELLER_DOCUMENTS}
              kinds={documentKinds(application.selling.selectedTypes.includes('materials'), isOrderingOpen)}
            />
          </div>
        )}

        {application.status === 'approved' && (
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-3">
            <p className="text-sm font-bold text-emerald-900">What you can do now</p>
            <ul className="space-y-1 text-xs font-medium text-emerald-900">
              {isOrdering ? (
                <>
                  <li>Set your prices and say where you deliver</li>
                  <li>Add the materials you sell</li>
                </>
              ) : (
                <>
                  <li>Set your prices. Buyers see them once you say where you deliver.</li>
                  <li>
                    Read the enquiries buyers send you, at{' '}
                    <Link to="/seller/enquiries" className="underline">
                      Enquiries
                    </Link>
                  </li>
                </>
              )}
            </ul>
            <Link to="/seller/materials">
              <Button
                variant="primary"
                size="sm"
                className="bg-amber-500 hover:bg-amber-600 text-brand-ink font-black text-xs border-none"
              >
                {isOrdering ? 'Set your prices and delivery areas →' : 'Update your prices →'}
              </Button>
            </Link>
          </div>
        )}

        <div className="flex items-center justify-between pt-6 border-t border-slate-200">
          <Link to="/">
            <Button variant="outline" size="sm" className="text-xs font-bold">
              ← Return to marketplace
            </Button>
          </Link>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              alert(
                `Email: ${SELLER_SUPPORT_EMAIL}${SUPPORT_PHONE ? `\nPhone: ${SUPPORT_PHONE}` : ''}`,
              )
            }
            className="text-xs font-bold"
          >
            <MarketplaceIcon name="headset" className="mr-1.5 h-4 w-4" />
            Contact Support
          </Button>
        </div>
      </div>
    </div>
  );
}
