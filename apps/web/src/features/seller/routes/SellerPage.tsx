import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { MetaFunction } from 'react-router';
import { Button } from '@buybuild/ui/Button';
import { SellerOnboardingLanding } from '../components/SellerOnboardingLanding';
import { SellerWizardLayout } from '../components/SellerWizardLayout';
import { AccountStep } from '../components/steps/AccountStep';
import { SellingTypeStep } from '../components/steps/SellingTypeStep';
import { IdentityStep } from '../components/steps/IdentityStep';
import { BusinessStep } from '../components/steps/BusinessStep';
import { BankStep } from '../components/steps/BankStep';
import { DeliveryAreasStep } from '../components/steps/DeliveryAreasStep';
import { ProductsStep } from '../components/steps/ProductsStep';
import { ReviewStep } from '../components/steps/ReviewStep';
import { StatusStep } from '../components/steps/StatusStep';
import { EMPTY_SELLER_APPLICATION } from '../empty-application';
import { clearApplicationDraft, loadApplicationDraft, offeredTypes, saveApplicationDraft } from '../application-draft';
import { useHasOrders } from '../../../shared/hooks/use-has-orders';
import { useSession } from '../../../shared/stores/session.store';
import { fetchMySellerApplication, hasSoldBefore, submitSellerApplication } from '../seller.api';
import type {
  SellerApplication,
  SellingType,
  SellerAccountForm,
  SellerSellingTypeForm,
  SellerIdentityForm,
  SellerBusinessForm,
  SellerBankForm,
  SellerListingForm,
  ListedProduct,
} from '../types';
import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';
import { ICON_TIP } from '../../../shared/lib/icon-tip';
import { useIsOrderingOpen } from '../../../shared/hooks/use-materials-ordering';
import { stepAfter, stepBefore, stepFromUrl, wizardSteps, type WizardStepName } from '../wizard-steps';
import { pageUrl, publicPageTags } from '../../../shared/lib/page-meta';

const withPincodes = (listing: SellerListingForm | undefined, pincodes: string[]): SellerListingForm => ({
  products: listing?.products ?? [],
  pincodes,
});
const withProducts = (listing: SellerListingForm | undefined, products: ListedProduct[]): SellerListingForm => ({
  pincodes: listing?.pincodes ?? [],
  products,
});

/** On the server, so a link sent to a shop says what it opens. */
export const meta: MetaFunction = ({ matches }) =>
  publicPageTags({
    title: 'Seller & Provider Hub — Buy N Build',
    description:
      'Apply to sell construction materials or list properties on Buy N Build, and carry on an application you have started.',
    url: pageUrl(matches, '/seller'),
  });

export function SellerPage() {
  const session = useSession();
  const isOrdering = useIsOrderingOpen();
  const [searchParams, setSearchParams] = useSearchParams();
  const [application, setApplication] = useState<SellerApplication>(EMPTY_SELLER_APPLICATION);
  const [isSavedNoticeOpen, setIsSavedNoticeOpen] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const submitErrorRef = useRef<HTMLDivElement>(null);
  /** Until this is 'done', `application.status` is only the blank form's 'draft'. */
  const [lookup, setLookup] = useState<'pending' | 'done' | 'failed'>('pending');
  const [lookupAttempt, setLookupAttempt] = useState(0);
  /**
   * Read from the server's own answer rather than from `application.status`.
   *
   * That field is cast into this feature's local union, which still says
   * `full_approved` where the API says `approved` — so a comparison against it
   * is a comparison the types insist can never be true. Worth reconciling; not
   * worth building a link on top of in the meantime.
   */
  const [isApprovedSeller, setIsApprovedSeller] = useState(false);
  const hasOrders = useHasOrders(hasSoldBefore, isOrdering, isApprovedSeller);

  // An application already sent should be shown as sent, not offered as a
  // blank form the applicant fills in a second time.
  useEffect(() => {
    // Nobody signed in has no application to fetch, and asking anyway answers
    // 401 and logs a console error for every visitor who lands on this page.
    if (!session) return;

    let isCurrent = true;

    void fetchMySellerApplication()
      .then((existing) => {
        if (!isCurrent) return;
        setLookup('done');
        if (existing === null) return;

        setIsApprovedSeller(existing.status === 'approved');
        // Nothing left to change, so this browser's copy goes.
        if (existing.status === 'approved') clearApplicationDraft();

        setApplication((prev) => ({
          ...prev,
          referenceId: existing.referenceNumber,
          status: existing.status as SellerApplication['status'],
          submittedAt: existing.submittedAt ?? undefined,
          reviewNotes: existing.reviewerFeedback ?? undefined,
          // No draft on this device: what they sell still decides the steps.
          selling:
            prev.selling.selectedTypes.length > 0
              ? prev.selling
              : { ...prev.selling, selectedTypes: offeredTypes(existing.sellerTypes) },
        }));
      })
      /**
       * An unreachable server is not "you have never applied".
       *
       * Without this the rejection went unhandled and the page quietly showed
       * a blank form — which is the very thing the comment above says this
       * fetch exists to prevent. Saying so beats letting somebody fill in an
       * application they have already sent.
       */
      .catch(() => {
        // Not over a "done": sending the form while this waited settles it.
        if (isCurrent) setLookup((now) => (now === 'pending' ? 'failed' : now));
      });

    return () => {
      isCurrent = false;
    };
  }, [session, lookupAttempt]);

  const rawStep = searchParams.get('step');
  const viewMode = searchParams.get('view'); // 'landing' or 'wizard'

  const isMaterialsSelected = application.selling.selectedTypes.includes('materials');
  // Which steps there are, in order: business, delivery areas and products
  // for materials; bank details only while ordering is on (wizard-steps.ts).
  const steps = wizardSteps({ isMaterials: isMaterialsSelected, isOrdering });
  const activeStep = stepFromUrl(steps, rawStep);
  const isWizardActive = viewMode === 'wizard' || Boolean(rawStep);

  // The step changes as the message appears, and on a phone the progress card
  // comes first: without this the applicant sees a blank form and no reason.
  useEffect(() => {
    if (submitError) submitErrorRef.current?.focus();
  }, [submitError, activeStep]);

  const navigateToStep = (step: WizardStepName) => {
    setSearchParams({ view: 'wizard', step });
  };
  const next = (from: WizardStepName) => navigateToStep(stepAfter(steps, from));
  const back = (from: WizardStepName) => navigateToStep(stepBefore(steps, from));

  const handleStartSelling = (selectedTypes: SellingType[]) => {
    setApplication((prev) => ({
      ...prev,
      selling: {
        ...prev.selling,
        selectedTypes: selectedTypes.length > 0 ? selectedTypes : ['materials'],
      },
    }));
    navigateToStep('account');
  };

  const handleContinueApplication = () => {
    navigateToStep(application.status === 'submitted' ? 'status' : 'account');
  };

  /**
   * The draft kept in this browser, read back once the account is known, so
   * a reload carries on where the applicant was. Each answer is then kept as
   * it is given (below), which is what makes "Save Draft" true.
   */
  const userId = session?.user.id ?? null;
  // Sent back for more, it is being filled in again.
  const isEditable = application.status === 'draft' || application.status === 'more_info_required';
  const [restoredFor, setRestoredFor] = useState<string | null>(null);
  useEffect(() => {
    if (userId === null || restoredFor === userId) return;
    const draft = loadApplicationDraft(userId);
    if (draft) setApplication((prev) => ({ ...prev, ...draft }));
    setRestoredFor(userId);
  }, [userId, restoredFor]);

  useEffect(() => {
    // Not before the stored draft is read: the empty form would overwrite it.
    if (userId === null || restoredFor !== userId || !isEditable) return;
    saveApplicationDraft(userId, application);
  }, [userId, restoredFor, isEditable, application]);

  // A draft that held only 'services' loads with nothing chosen. Past the
  // selling-type step that would let Submit through to an API refusal, so
  // send the applicant back to choose.
  const hasNoSellingType = application.selling.selectedTypes.length === 0;
  const isPastSellingType = !['account', 'selling-type', 'status'].includes(activeStep);
  useEffect(() => {
    if (userId === null || restoredFor !== userId || !isEditable) return;
    if (isWizardActive && hasNoSellingType && isPastSellingType) {
      setSearchParams({ view: 'wizard', step: 'selling-type' }, { replace: true });
    }
  }, [userId, restoredFor, isEditable, isWizardActive, hasNoSellingType, isPastSellingType, setSearchParams]);

  const handleSaveDraft = () => {
    if (userId !== null) saveApplicationDraft(userId, application);
    setIsSavedNoticeOpen(true);
  };

  /**
   * Shown on the landing as well as in the wizard.
   *
   * The landing is where somebody presses "Start seller application" — which
   * is precisely where being unable to tell whether they already have one
   * matters.
   */
  const couldNotCheckNotice = session && lookup === 'failed' ? (
    <div
      role="status"
      className="mb-4 p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-sm font-bold"
    >
      <p>
        We could not check whether you have already applied. If you have, please do not send a second
        application.
      </p>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => {
          setLookup('pending');
          setLookupAttempt((attempt) => attempt + 1);
        }}
        className="mt-3 text-xs font-bold"
      >
        Try again
      </Button>
    </div>
  ) : null;

  /**
   * Shown only once an application has actually been approved.
   *
   * Offering it to everybody would be a link most visitors follow to be told
   * they are not a seller — a dead control dressed as a next step.
   */
  const approvedSellerLink =
    isApprovedSeller ? (
      <div className="mb-4 p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-sm">
        <p className="font-bold text-emerald-900">You are approved to sell.</p>
        <Link to="/seller/materials" className="font-bold text-emerald-800 underline">
          Open my shop →
        </Link>
        <Link to="/seller/enquiries" className="ml-4 font-bold text-emerald-800 underline">
          See enquiries →
        </Link>
        {(isOrdering || hasOrders) && (
          <>
            <Link to="/seller/orders" className="ml-4 font-bold text-emerald-800 underline">
              See your orders →
            </Link>
            <Link to="/seller/earnings" className="ml-4 font-bold text-emerald-800 underline">
              See your earnings →
            </Link>
          </>
        )}
      </div>
    ) : null;

  /** Sent back or refused: the notification opens this page, so say so and lead to the reason. */
  const reviewedLink =
    application.status === 'more_info_required' || application.status === 'rejected' ? (
      <div role="status" className="mb-4 p-4 rounded-2xl bg-amber-50 border border-amber-200 text-sm">
        <p className="font-bold text-amber-900">
          {application.status === 'rejected'
            ? 'Your application was not approved.'
            : 'We need a little more before we can approve your application.'}
        </p>
        <Link to="/seller?view=wizard&step=status" className="font-bold text-amber-900 underline">
          See what our reviewer said →
        </Link>
      </div>
    ) : null;

  /** Sent back for more, the form opens with blanks: say why, and where the answers are. */
  const isBlankHere = isMaterialsSelected && !application.business?.businessName;
  const blankFormNotice =
    application.status === 'more_info_required' &&
    activeStep !== 'status' &&
    (isBlankHere || activeStep === 'identity') ? (
      <p
        data-testid="blank-form-notice"
        className="mb-4 p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-sm font-medium"
      >
        {isBlankHere
          ? 'This form fills itself in only on the phone or computer you applied from, while you are still signed in there. Open this page on it to carry on, or fill the form in again here. The documents you sent are still with us.'
          : 'Type your name, date of birth, address and ID numbers again: we never keep them on this device. Your other answers are filled in.'}
      </p>
    ) : null;

  if (!isWizardActive) {
    return (
      <>
        {couldNotCheckNotice}
        {approvedSellerLink}
        {reviewedLink}
        <SellerOnboardingLanding
          onStartSelling={handleStartSelling}
          onContinueApplication={handleContinueApplication}
        />
      </>
    );
  }

  return (
    <SellerWizardLayout
      steps={steps}
      activeStep={activeStep}
      onNavigateStep={navigateToStep}
      onSaveAndContinueLater={handleSaveDraft}
    >
      {isSavedNoticeOpen && (
        <div role="status" className="mb-4 p-3 bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold rounded-xl flex items-center justify-between">
          {/* Kept in this browser (application-draft.ts), without the ID
              numbers, which are never stored on the device. */}
          <span>
            Saved on this device. Come back any time to carry on; your Aadhaar and PAN numbers are not
            kept, so you will type those again.
          </span>
          <button
            type="button"
            onClick={() => setIsSavedNoticeOpen(false)}
            aria-label="Dismiss notice"
            data-tip="Dismiss notice"
            className={`relative min-h-11 min-w-11 shrink-0 text-emerald-700 hover:text-emerald-950 font-bold ${ICON_TIP}`}
          >
            <MarketplaceIcon name="close" className="h-4 w-4" />
          </button>
        </div>
      )}

      {couldNotCheckNotice}
      {blankFormNotice}

      {submitError && (
        <div
          // A new one per step: focus on one already focused does not scroll to it.
          key={activeStep}
          ref={submitErrorRef}
          role="alert"
          tabIndex={-1}
          className="scroll-mt-28 mb-4 p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-sm font-bold"
        >
          {submitError}
        </div>
      )}

      {activeStep === 'account' && (
        <AccountStep
          onNext={(data: SellerAccountForm) => {
            setApplication((prev) => ({ ...prev, account: data }));
            next('account');
          }}
        />
      )}

      {activeStep === 'selling-type' && (
        <SellingTypeStep
          initialData={application.selling}
          onNext={(data: SellerSellingTypeForm) => {
            setApplication((prev) => ({ ...prev, selling: data }));
            // Worked out from the new answer, not the old one: choosing
            // materials here adds the steps that follow.
            const after = wizardSteps({
              isMaterials: data.selectedTypes.includes('materials'),
              isOrdering,
            });
            navigateToStep(stepAfter(after, 'selling-type'));
          }}
          onBack={() => back('selling-type')}
          onSaveDraft={(data) => {
            setApplication((prev) => ({ ...prev, selling: data }));
            handleSaveDraft();
          }}
        />
      )}

      {activeStep === 'identity' && (
        <IdentityStep
          initialData={application.identity}
          onNext={(data: SellerIdentityForm) => {
            setSubmitError('');
            setApplication((prev) => ({ ...prev, identity: data }));
            next('identity');
          }}
          onBack={() => back('identity')}
          onSaveDraft={handleSaveDraft}
        />
      )}

      {activeStep === 'business' && (
        <BusinessStep
          initialData={application.business}
          onNext={(data: SellerBusinessForm) => {
            setApplication((prev) => ({ ...prev, business: data }));
            next('business');
          }}
          onBack={() => back('business')}
          onSaveDraft={(data) => {
            setApplication((prev) => ({ ...prev, business: data }));
            handleSaveDraft();
          }}
        />
      )}

      {activeStep === 'areas' && (
        <DeliveryAreasStep
          initialPincodes={application.listing?.pincodes}
          onNext={(pincodes) => {
            setApplication((prev) => ({ ...prev, listing: withPincodes(prev.listing, pincodes) }));
            next('areas');
          }}
          onBack={() => back('areas')}
          onSaveDraft={(pincodes) => {
            setApplication((prev) => ({ ...prev, listing: withPincodes(prev.listing, pincodes) }));
            handleSaveDraft();
          }}
        />
      )}

      {activeStep === 'products' && (
        <ProductsStep
          initialProducts={application.listing?.products}
          onNext={(products) => {
            setApplication((prev) => ({ ...prev, listing: withProducts(prev.listing, products) }));
            next('products');
          }}
          onBack={() => back('products')}
          onSaveDraft={(products) => {
            setApplication((prev) => ({ ...prev, listing: withProducts(prev.listing, products) }));
            handleSaveDraft();
          }}
        />
      )}

      {activeStep === 'bank' && (
        <BankStep
          initialData={application.bank}
          onNext={(data: SellerBankForm) => {
            setApplication((prev) => ({ ...prev, bank: data }));
            next('bank');
          }}
          onBack={() => back('bank')}
          onSaveDraft={handleSaveDraft}
        />
      )}

      {approvedSellerLink}

      {activeStep === 'review' && (
        <ReviewStep
          application={application}
          steps={steps}
          onEditStep={navigateToStep}
          onSubmitForReview={() => {
            setSubmitError('');
            // Never kept on the device, so blank after a reload; sending them
            // blank would wipe the ones already on the application.
            if (!application.identity.aadhaarNumber || !application.identity.panNumber) {
              setSubmitError('Type your Aadhaar and PAN numbers again before sending: they are not kept on this device.');
              navigateToStep('identity');
              return;
            }
            void submitSellerApplication(application)
              .then((saved) => {
                setLookup('done');
                // This browser's copy stays until approval: the reviewer may
                // ask for more, and the server never sends the answers back.
                setApplication((prev) => ({
                  ...prev,
                  referenceId: saved.referenceNumber,
                  status: saved.status as SellerApplication['status'],
                  submittedAt: saved.submittedAt ?? undefined,
                  // What the reviewer said last time has been answered.
                  reviewNotes: saved.reviewerFeedback ?? undefined,
                }));
                navigateToStep('status');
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
          onBack={() => back('review')}
        />
      )}

      {activeStep === 'status' && !session && (
        <p className="text-sm text-slate-600">Sign in to see your application.</p>
      )}
      {activeStep === 'status' && session && lookup === 'pending' && (
        <p role="status" className="text-sm text-slate-600">
          Checking your application…
        </p>
      )}
      {activeStep === 'status' && session && lookup === 'done' && (
        <StatusStep
          application={application}
          // From Identity on: ID numbers are typed again each time, and
          // skipping them would send the application without them.
          onUpdateInfo={() => navigateToStep('identity')}
          onCompleteBusiness={() => navigateToStep('business')}
        />
      )}
    </SellerWizardLayout>
  );
}

// Route module: the framework renders the default export for this path.
export default SellerPage;
