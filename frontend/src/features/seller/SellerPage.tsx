import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { SellerOnboardingLanding } from './components/SellerOnboardingLanding';
import { SellerWizardLayout } from './components/SellerWizardLayout';
import { AccountStep } from './components/steps/AccountStep';
import { SellingTypeStep } from './components/steps/SellingTypeStep';
import { IdentityStep } from './components/steps/IdentityStep';
import { BusinessStep } from './components/steps/BusinessStep';
import { BankStep } from './components/steps/BankStep';
import { ReviewStep } from './components/steps/ReviewStep';
import { StatusStep } from './components/steps/StatusStep';
import { EMPTY_SELLER_APPLICATION } from './emptyApplication';
import { useSession } from '../../lib/sessionStore';
import { fetchMySellerApplication, submitSellerApplication } from './seller.client';
import type {
  SellerApplication,
  SellingType,
  SellerAccountForm,
  SellerSellingTypeForm,
  SellerIdentityForm,
  SellerBusinessForm,
  SellerBankForm,
} from './types';

export function SellerPage() {
  const session = useSession();
  const [searchParams, setSearchParams] = useSearchParams();
  const [application, setApplication] = useState<SellerApplication>(EMPTY_SELLER_APPLICATION);
  const [isSavedNoticeOpen, setIsSavedNoticeOpen] = useState(false);
  const [submitError, setSubmitError] = useState('');

  // An application already sent should be shown as sent, not offered as a
  // blank form the applicant fills in a second time.
  useEffect(() => {
    // Nobody signed in has no application to fetch, and asking anyway answers
    // 401 and logs a console error for every visitor who lands on this page.
    if (!session) return;

    let isCurrent = true;

    void fetchMySellerApplication().then((existing) => {
      if (!isCurrent || existing === null) return;

      setApplication((prev) => ({
        ...prev,
        referenceId: existing.referenceNumber,
        status: existing.status as SellerApplication['status'],
        submittedAt: existing.submittedAt ?? undefined,
        reviewNotes: existing.reviewerFeedback ?? undefined,
      }));
    });

    return () => {
      isCurrent = false;
    };
  }, [session]);

  useEffect(() => {
    document.title = 'Seller & Provider Hub — Buy N Build';
  }, []);

  const rawStep = searchParams.get('step');
  const viewMode = searchParams.get('view'); // 'landing' or 'wizard'

  // Map step string to number (1 to 7)
  const getStepNumber = (stepStr: string | null): number => {
    if (!stepStr) return 1;
    if (stepStr === 'account' || stepStr === '1') return 1;
    if (stepStr === 'selling-type' || stepStr === '2') return 2;
    if (stepStr === 'identity' || stepStr === '3') return 3;
    if (stepStr === 'business' || stepStr === '4') return 4;
    if (stepStr === 'bank' || stepStr === '5') return 5;
    if (stepStr === 'review' || stepStr === '6') return 6;
    if (stepStr === 'status' || stepStr === '7') return 7;
    return 1;
  };

  const activeStep = getStepNumber(rawStep);
  const isWizardActive = viewMode === 'wizard' || Boolean(rawStep);

  const navigateToStep = (step: number) => {
    const stepNames: Record<number, string> = {
      1: 'account',
      2: 'selling-type',
      3: 'identity',
      4: 'business',
      5: 'bank',
      6: 'review',
      7: 'status',
    };
    setSearchParams({ view: 'wizard', step: stepNames[step] || 'account' });
  };

  const handleStartSelling = (selectedTypes: SellingType[]) => {
    setApplication((prev) => ({
      ...prev,
      selling: {
        ...prev.selling,
        selectedTypes: selectedTypes.length > 0 ? selectedTypes : ['materials'],
      },
    }));
    navigateToStep(1);
  };

  const handleContinueApplication = () => {
    navigateToStep(application.status === 'submitted' ? 7 : 1);
  };

  const handleSaveDraft = () => {
    setIsSavedNoticeOpen(true);
    setTimeout(() => setIsSavedNoticeOpen(false), 3000);
  };

  const isMaterialsSelected = application.selling.selectedTypes.includes('materials');

  // Next step calculator skipping business/bank if materials not selected
  const getNextStep = (current: number): number => {
    if (current === 3 && !isMaterialsSelected) return 6;
    if (current === 4 && !isMaterialsSelected) return 6;
    return current + 1;
  };

  const getPrevStep = (current: number): number => {
    if (current === 6 && !isMaterialsSelected) return 3;
    return Math.max(1, current - 1);
  };

  if (!isWizardActive) {
    return (
      <SellerOnboardingLanding
        onStartSelling={handleStartSelling}
        onContinueApplication={handleContinueApplication}
      />
    );
  }

  return (
    <SellerWizardLayout
      activeStep={activeStep}
      application={application}
      onNavigateStep={(s) => navigateToStep(s)}
      onSaveAndContinueLater={handleSaveDraft}
    >
      {isSavedNoticeOpen && (
        <div className="mb-4 p-3 bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold rounded-xl flex items-center justify-between">
          {/* Honest copy: this draft lives in component state only. Saying
              "saved" would promise persistence that does not exist yet — a
              refresh loses everything. Revisit when seller drafts are stored. */}
          <span>
            Your progress is kept for this session only — don&apos;t close this tab or it will be
            lost.
          </span>
          <button
            type="button"
            onClick={() => setIsSavedNoticeOpen(false)}
            className="text-emerald-700 hover:text-emerald-950 font-bold"
          >
            ✕
          </button>
        </div>
      )}

      {/* Step 1: Account */}
      {activeStep === 1 && (
        <AccountStep
          initialData={application.account}
          onNext={(data: SellerAccountForm) => {
            setApplication((prev) => ({ ...prev, account: data }));
            navigateToStep(2);
          }}
          onSaveDraft={handleSaveDraft}
        />
      )}

      {/* Step 2: Selling Type */}
      {activeStep === 2 && (
        <SellingTypeStep
          initialData={application.selling}
          onNext={(data: SellerSellingTypeForm) => {
            setApplication((prev) => ({ ...prev, selling: data }));
            navigateToStep(3);
          }}
          onBack={() => navigateToStep(1)}
          onSaveDraft={handleSaveDraft}
        />
      )}

      {/* Step 3: Identity */}
      {activeStep === 3 && (
        <IdentityStep
          initialData={application.identity}
          onNext={(data: SellerIdentityForm) => {
            setApplication((prev) => ({ ...prev, identity: data }));
            navigateToStep(getNextStep(3));
          }}
          onBack={() => navigateToStep(2)}
          onSaveDraft={handleSaveDraft}
        />
      )}

      {/* Step 4: Business Profile (Materials Only) */}
      {activeStep === 4 && (
        <BusinessStep
          initialData={application.business}
          onNext={(data: SellerBusinessForm) => {
            setApplication((prev) => ({ ...prev, business: data }));
            navigateToStep(5);
          }}
          onBack={() => navigateToStep(3)}
          onSaveDraft={handleSaveDraft}
        />
      )}

      {/* Step 5: Bank Details (Materials Only) */}
      {activeStep === 5 && (
        <BankStep
          initialData={application.bank}
          onNext={(data: SellerBankForm) => {
            setApplication((prev) => ({ ...prev, bank: data }));
            navigateToStep(6);
          }}
          onBack={() => navigateToStep(4)}
          onSaveDraft={handleSaveDraft}
        />
      )}

      {/* Step 6: Review Application */}
      {submitError && (
        <div
          role="alert"
          className="mb-4 p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-sm font-bold"
        >
          {submitError}
        </div>
      )}

      {activeStep === 6 && (
        <ReviewStep
          application={application}
          onEditStep={(st) => navigateToStep(st)}
          onSubmitForReview={() => {
            setSubmitError('');
            void submitSellerApplication(application)
              .then((saved) => {
                setApplication((prev) => ({
                  ...prev,
                  referenceId: saved.referenceNumber,
                  status: saved.status as SellerApplication['status'],
                  submittedAt: saved.submittedAt ?? undefined,
                }));
                navigateToStep(7);
              })
              .catch((cause: unknown) => {
                // Staying on the review step, because telling someone their
                // application is under review when it was refused is the bug
                // this replaced.
                setSubmitError(
                  cause instanceof Error ? cause.message : 'Could not submit your application.',
                );
              });
          }}
          onBack={() => navigateToStep(getPrevStep(6))}
        />
      )}

      {/* Step 7: Application Status */}
      {activeStep === 7 && (
        <StatusStep
          application={application}
          onUpdateInfo={() => navigateToStep(4)}
          onCompleteBusiness={() => navigateToStep(4)}
        />
      )}
    </SellerWizardLayout>
  );
}
