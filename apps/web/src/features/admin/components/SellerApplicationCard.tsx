import type { SellerApplicationReview } from '@buybuild/contracts/types';
import { formatINR } from '@buybuild/utils/formatters';
import { fetchApplicationDocuments } from '../admin.api';
import { ApplicationDocuments, DECIDED, DecisionPanel, type Decision } from './ApplicationReview';

const sellerFileUrl = (documentId: string) =>
  `/v1/admin/seller-applications/documents/${documentId}/file`;

interface SellerApplicationCardProps {
  application: SellerApplicationReview;
  onDecide: (id: string, decision: Decision, feedback: string) => Promise<void>;
}

/**
 * One seller application, and the decision on it.
 *
 * Rejecting or asking for more requires a reason — the server refuses without
 * one, and the field is shown before the buttons so it does not read as
 * optional. An approval needs none.
 *
 * Identity numbers appear as their last four digits because that is all the
 * server holds; the PAN it does hold is never sent here.
 */
export function SellerApplicationCard({ application, onDecide }: SellerApplicationCardProps) {
  const isWaiting = application.status === 'more_info_required';
  const isOpen = application.status === 'submitted' || isWaiting;

  return (
    <li className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
              {application.referenceNumber}
            </span>
            <span
              className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                DECIDED[application.status] ?? 'bg-amber-100 text-amber-900 border-amber-200'
              }`}
            >
              {application.status.replace(/_/g, ' ')}
            </span>
          </div>

          <p className="font-heading font-black text-base text-slate-900 mt-2">
            {application.businessName ?? 'Business not named'}
          </p>
          <p className="text-xs text-slate-600 font-semibold mt-1">
            {application.applicantName ?? 'Name not given'} · {application.applicantPhone}
            {application.primaryCity ? ` · ${application.primaryCity}` : ''}
          </p>
          <p className="text-xs text-slate-500 font-medium mt-1">
            {application.sellerTypes.join(', ') || 'No categories'}
            {application.gstin ? ` · GSTIN ${application.gstin}` : ' · No GSTIN'}
          </p>
          <p className="text-xs text-slate-500 font-medium mt-1">
            {/* Last four only — the full numbers never leave the server. */}
            {application.aadhaarLast4 ? `Aadhaar ending ${application.aadhaarLast4}` : 'No Aadhaar'}
            {application.bankAccountLast4
              ? ` · account ending ${application.bankAccountLast4}`
              : ' · no bank account'}
            {application.submittedAt
              ? ` · submitted ${new Date(application.submittedAt).toLocaleDateString('en-IN')}`
              : ''}
          </p>
          {application.listing ? <ListingForReview listing={application.listing} /> : null}
          <ApplicationDocuments
            applicationId={application.id}
            load={fetchApplicationDocuments}
            fileUrl={sellerFileUrl}
          />
        </div>
      </div>

      {isOpen && (
        <DecisionPanel
          // A new status starts afresh: the last decision's reason must not go out with the next.
          key={application.status}
          applicationId={application.id}
          canOnlyReject={isWaiting}
          onDecide={onDecide}
        />
      )}
    </li>
  );
}

/**
 * What goes live the moment this application is approved: the pincodes the
 * seller will be found in, and their exact prices. Shown so a wrong price
 * (₹36 for a bag of cement) is caught here, not by a buyer.
 */
function ListingForReview({ listing }: { listing: NonNullable<SellerApplicationReview['listing']> }) {
  return (
    <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs" data-testid="application-listing">
      <p className="font-bold text-slate-800">Goes live on approval</p>
      <p className="mt-1 text-slate-600">
        <span className="font-semibold">Delivers to {listing.pincodes.length}:</span>{' '}
        {listing.pincodes.join(', ') || 'none'}
      </p>
      <p className="mt-2 font-semibold text-slate-600">Sells {listing.products.length}, prices before GST:</p>
      <ul className="mt-1 space-y-0.5">
        {listing.products.map((product) => (
          <li key={product.skuId} className="flex justify-between gap-3 text-slate-700">
            <span>{product.name}</span>
            <span className="font-bold">
              {product.pricePaise === null ? 'No price yet' : `${formatINR(product.pricePaise)} / ${product.unit}`}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
