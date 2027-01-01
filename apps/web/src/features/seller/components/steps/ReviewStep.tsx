import { useState } from 'react';
import { Button } from '@buybuild/ui/Button';
import { Modal } from '@buybuild/ui/Modal';
import { formatINR, parseRupeesToPaise } from '@buybuild/utils/formatters';
import type { SellerApplication } from '../../types';
import type { WizardStep, WizardStepName } from '../../wizard-steps';
import { MarketplaceIcon } from '../../../../shared/components/MarketplaceIcon';
import { useIsOrderingOpen } from '../../../../shared/hooks/use-materials-ordering';

interface ReviewStepProps {
  application: SellerApplication;
  /** The steps this application has; bank details only while ordering is on. */
  steps: WizardStep[];
  onEditStep: (step: WizardStepName) => void;
  onSubmitForReview: () => void;
  onBack: () => void;
}

/** Only the last four digits are shown back, as the Privacy Policy says. */
function masked(value: string | undefined, prefix: string): string {
  const digits = (value ?? '').replace(/\D/g, '');
  return digits ? `${prefix}${digits.slice(-4)}` : 'Not provided';
}

/**
 * What is about to be submitted.
 *
 * Three fields fell back to invented values when left blank — a masked
 * Aadhaar, a real-looking GSTIN and an account number — on the one screen
 * whose job is to show the applicant exactly what they are sending. Somebody
 * could confirm a GSTIN they had never entered. Blank now reads as blank.
 */
export function ReviewStep({
  application,
  steps,
  onEditStep,
  onSubmitForReview,
  onBack,
}: ReviewStepProps) {
  const isOrdering = useIsOrderingOpen();
  const [confirmModalOpen, setConfirmModalOpen] = useState(false);
  const [declAccurate, setDeclAccurate] = useState(application.declarations.accurateInfo);
  const [declTerms, setDeclTerms] = useState(application.declarations.sellerTerms);
  const [error, setError] = useState('');

  const handleAttemptSubmit = () => {
    if (!declAccurate || !declTerms) {
      setError('Please check both required confirmation boxes before submitting');
      return;
    }
    setError('');
    setConfirmModalOpen(true);
  };

  const isMaterialsSelected = application.selling.selectedTypes.includes('materials');
  const asksForBank = steps.some((step) => step.name === 'bank');
  const listing = application.listing;

  return (
    <div className="space-y-6" data-testid="step-review">
      <div className="border-b border-slate-200 pb-4">
        <h2 className="font-heading font-black text-2xl text-slate-900">Review Application</h2>
        <p className="text-xs text-slate-600 font-medium mt-1">
          Please review your submitted information carefully before final submission.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <div className="p-5 bg-white rounded-xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 font-heading font-bold text-sm text-slate-900">
                <MarketplaceIcon name="user" className="h-4 w-4" />
                <span>Account &amp; Identity</span>
              </div>
              <button
                type="button"
                onClick={() => onEditStep('account')}
                className="min-h-11 min-w-11 justify-end text-xs font-extrabold text-amber-700 hover:text-amber-900 flex items-center gap-1"
              >
                <MarketplaceIcon name="edit" className="h-3.5 w-3.5" />
                Edit
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <span className="text-slate-600 font-medium block">Full Name</span>
                <span className="font-bold text-slate-900">{application.account.fullName}</span>
              </div>
              <div>
                <span className="text-slate-600 font-medium block">Phone Number</span>
                <span className="font-bold text-slate-900">{application.account.mobile}</span>
              </div>
              <div>
                <span className="text-slate-600 font-medium block">National ID (Masked)</span>
                <span className="font-bold text-slate-900">
                  {masked(application.identity.aadhaarNumber, '•••• •••• ')}
                </span>
              </div>
            </div>
          </div>

          {isMaterialsSelected && application.business && (
            <div className="p-5 bg-white rounded-xl border border-slate-200 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2 font-heading font-bold text-sm text-slate-900">
                  <MarketplaceIcon name="building" className="h-4 w-4" />
                  <span>Business Profile</span>
                </div>
                <button
                  type="button"
                  onClick={() => onEditStep('business')}
                  className="min-h-11 min-w-11 justify-end text-xs font-extrabold text-amber-700 hover:text-amber-900 flex items-center gap-1"
                >
                  <MarketplaceIcon name="edit" className="h-3.5 w-3.5" />
                  Edit
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <span className="text-slate-600 font-medium block">Company Legal Name</span>
                  <span className="font-bold text-slate-900">
                    {application.business.businessName}
                  </span>
                </div>
                <div>
                  <span className="text-slate-600 font-medium block">GSTIN / Registration No</span>
                  <span className="font-bold text-slate-900">
                    {application.business.gstin || 'Not provided'}
                  </span>
                </div>
                <div className="sm:col-span-2">
                  <span className="text-slate-600 font-medium block">Registered Address</span>
                  <span className="font-bold text-slate-900">
                    {application.business.registeredAddress}
                  </span>
                </div>
              </div>
            </div>
          )}

          {isMaterialsSelected && (
            <div className="p-5 bg-white rounded-xl border border-slate-200 space-y-4" data-testid="review-listing">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2 font-heading font-bold text-sm text-slate-900">
                  <MarketplaceIcon name="pin" className="h-4 w-4" />
                  <span>Delivery areas</span>
                </div>
                <button
                  type="button"
                  onClick={() => onEditStep('areas')}
                  className="min-h-11 min-w-11 justify-end text-xs font-extrabold text-amber-700 hover:text-amber-900 flex items-center gap-1"
                >
                  <MarketplaceIcon name="edit" className="h-3.5 w-3.5" />
                  Edit
                </button>
              </div>
              <p className="text-xs font-bold text-slate-900">
                {listing && listing.pincodes.length > 0 ? listing.pincodes.join(', ') : 'None added'}
              </p>

              <div className="flex items-center justify-between border-b border-slate-100 pb-3 pt-2">
                <div className="flex items-center gap-2 font-heading font-bold text-sm text-slate-900">
                  <MarketplaceIcon name="tag" className="h-4 w-4" />
                  <span>Products &amp; prices ({listing?.products.length ?? 0})</span>
                </div>
                <button
                  type="button"
                  onClick={() => onEditStep('products')}
                  className="min-h-11 min-w-11 justify-end text-xs font-extrabold text-amber-700 hover:text-amber-900 flex items-center gap-1"
                >
                  <MarketplaceIcon name="edit" className="h-3.5 w-3.5" />
                  Edit
                </button>
              </div>
              {listing && listing.products.length > 0 ? (
                <ul className="space-y-1 text-xs">
                  {listing.products.map((product) => {
                    const pricePaise = parseRupeesToPaise(product.priceText);
                    return (
                      <li key={product.skuId} className="flex justify-between gap-3">
                        <span className="text-slate-700">
                          {product.optionLabel ?? product.name}
                          {product.stockText?.trim() ? ` · ${product.stockText.trim()} ${product.unit} in stock` : ''}
                          {product.dispatchText?.trim()
                            ? ` · dispatch ${product.dispatchText.trim() === '0' ? 'same day' : `in ${product.dispatchText.trim()} days`}`
                            : ''}
                        </span>
                        <span className="font-bold text-slate-900">
                          {pricePaise === null ? 'Price later, hidden until then' : `${formatINR(pricePaise)} / ${product.unit} + GST`}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="text-xs font-bold text-slate-900">None added</p>
              )}
              <p className="text-xs text-slate-600">
                Once approved, buyers in these pincodes see your price (with GST)
                {isOrdering ? ', stock and dispatch time' : ' and stock'} beside other
                sellers&apos;, and can send you enquiries. Your number is shared only through an enquiry.
              </p>
            </div>
          )}

          {isMaterialsSelected && asksForBank && application.bank && (
            <div className="p-5 bg-white rounded-xl border border-slate-200 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2 font-heading font-bold text-sm text-slate-900">
                  <MarketplaceIcon name="bank" className="h-4 w-4" />
                  <span>Bank Details</span>
                </div>
                <button
                  type="button"
                  onClick={() => onEditStep('bank')}
                  className="min-h-11 min-w-11 justify-end text-xs font-extrabold text-amber-700 hover:text-amber-900 flex items-center gap-1"
                >
                  <MarketplaceIcon name="edit" className="h-3.5 w-3.5" />
                  Edit
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <span className="text-slate-600 font-medium block">Bank Name</span>
                  <span className="font-bold text-slate-900">{application.bank.bankName}</span>
                </div>
                <div>
                  <span className="text-slate-600 font-medium block">Account Name</span>
                  <span className="font-bold text-slate-900">
                    {application.bank.accountHolderName}
                  </span>
                </div>
                <div>
                  <span className="text-slate-600 font-medium block">Account Number (Masked)</span>
                  <span className="font-bold text-slate-900">
                    {masked(application.bank.accountNumber, '•••• ')}
                  </span>
                </div>
                <div>
                  <span className="text-slate-600 font-medium block">IFSC Code</span>
                  <span className="font-bold text-slate-900">{application.bank.ifscCode}</span>
                </div>
              </div>
            </div>
          )}
        </div>

        <div>
          <div className="p-5 bg-white rounded-xl border border-slate-200 space-y-5 sticky top-24">
            <h3 className="font-heading font-bold text-sm text-slate-900 border-b border-slate-100 pb-2">
              Final Confirmation
            </h3>

            <div className="space-y-3 text-xs text-slate-700">
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={declAccurate}
                  onChange={(e) => setDeclAccurate(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-amber-500 rounded"
                />
                <span className="font-medium leading-snug">
                  I confirm that all provided information is accurate and matches official
                  documentation.
                </span>
              </label>

              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={declTerms}
                  onChange={(e) => setDeclTerms(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-amber-500 rounded"
                />
                <span className="font-medium leading-snug">
                  I agree to the{' '}
                  {/* A new tab, so reading them does not lose the application. */}
                  <a
                    href="/terms"
                    target="_blank"
                    rel="noopener"
                    className="text-amber-700 underline font-bold"
                  >
                    Terms of Service
                  </a>
                  {/* The Seller Agreement joins this line once it is written: a
                      link to nothing asked sellers to agree to a document that
                      did not exist. */}{' '}
                  and{' '}
                  <a
                    href="/privacy"
                    target="_blank"
                    rel="noopener"
                    className="text-amber-700 underline font-bold"
                  >
                    Privacy Policy
                  </a>
                  .
                </span>
              </label>
            </div>

            {/* Beside the button: at the top of this long step it was off screen. */}
            {error && (
              <div role="alert" className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold rounded-xl">
                <MarketplaceIcon name="alert" className="inline h-3.5 w-3.5 align-text-bottom" /> {error}
              </div>
            )}

            <Button
              type="button"
              variant="primary"
              size="lg"
              onClick={handleAttemptSubmit}
              className="w-full bg-amber-500 hover:bg-amber-600 text-brand-ink font-black text-xs py-3 justify-center shadow-sm border-none"
            >
              Submit for Review →
            </Button>

            <p className="text-[11px] text-slate-600 text-center font-medium">
              Our team checks every application before a shop opens.
            </p>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between pt-6 border-t border-slate-200">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onBack}
          className="text-xs font-bold"
        >
          ← Back
        </Button>
      </div>

      <Modal
        isOpen={confirmModalOpen}
        onClose={() => setConfirmModalOpen(false)}
        title="Submit Application for Review?"
      >
        <div className="space-y-4 text-left">
          <p className="text-xs text-slate-600 font-medium leading-relaxed">
            Are you sure you want to submit your seller verification application? Once submitted,
            your credentials will enter compliance review.
          </p>
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setConfirmModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => {
                setConfirmModalOpen(false);
                onSubmitForReview();
              }}
              className="bg-amber-500 hover:bg-amber-600 text-brand-ink font-black border-none"
            >
              Yes, Submit Now
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
