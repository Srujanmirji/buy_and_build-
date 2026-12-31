import { useState } from 'react';
import { Input } from '@buybuild/ui/Input';
import { Button } from '@buybuild/ui/Button';
import { MarketplaceIcon } from '../../../../shared/components/MarketplaceIcon';
import { ICON_TIP } from '../../../../shared/lib/icon-tip';

interface DeliveryAreasStepProps {
  initialPincodes?: string[];
  onNext: (pincodes: string[]) => void;
  onBack: () => void;
  onSaveDraft: (pincodes: string[]) => void;
}

const PINCODE = /^[1-9][0-9]{5}$/;
/** The API's own cap (SellerApplicationListing in openapi.yaml). */
const MAX_PINCODES = 500;

/**
 * Where the applicant delivers. Buyers in these pincodes see them in
 * "Sellers near you" and can send them enquiries, from the day they are
 * approved. Changeable later from the seller dashboard.
 */
export function DeliveryAreasStep({ initialPincodes = [], onNext, onBack, onSaveDraft }: DeliveryAreasStepProps) {
  const [pincodes, setPincodes] = useState<string[]>(initialPincodes);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');

  const add = () => {
    // Several at once, as people paste them: "580020, 580021 580030".
    const typed = draft.split(/[\s,]+/).filter(Boolean);
    if (typed.length === 0) return;

    const wrong = typed.find((pincode) => !PINCODE.test(pincode));
    if (wrong) {
      setError(`${wrong} is not a pincode. A pincode is 6 digits, like 580020.`);
      return;
    }
    const next = [...new Set([...pincodes, ...typed])];
    if (next.length > MAX_PINCODES) {
      setError('That is more than 500 pincodes. Add the areas you actually deliver to.');
      return;
    }
    setPincodes(next);
    setDraft('');
    setError('');
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (pincodes.length === 0) {
      setError('Add at least one pincode you deliver to.');
      return;
    }
    onNext(pincodes);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6" data-testid="step-areas" noValidate>
      <div className="space-y-1">
        <h2 className="font-heading text-xl font-extrabold text-slate-900">Where do you deliver?</h2>
        <p className="text-sm text-slate-600">
          Buyers in these pincodes will find your shop and can send you enquiries once you are
          approved. You can change them later.
        </p>
      </div>

      <div className="space-y-2">
        <label htmlFor="pincode" className="block text-xs font-bold text-slate-800">
          Pincode
        </label>
        <div className="flex gap-2">
          <Input
            id="pincode"
            value={draft}
            inputMode="numeric"
            placeholder="580020"
            aria-describedby="pincode-hint"
            onChange={(event) => setDraft(event.target.value.replace(/[^\d,\s]/g, ''))}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                add();
              }
            }}
          />
          <Button type="button" variant="outline" size="sm" onClick={add} className="text-xs font-bold">
            Add
          </Button>
        </div>
        <p id="pincode-hint" className="text-xs text-slate-600">
          Add several at once by separating them with commas or spaces.
        </p>
        {error ? (
          <p role="alert" className="text-xs font-bold text-rose-700">
            {error}
          </p>
        ) : null}
      </div>

      {pincodes.length > 0 ? (
        <div className="space-y-2">
          <p className="text-xs font-bold text-slate-800">
            You deliver to {pincodes.length} {pincodes.length === 1 ? 'pincode' : 'pincodes'}
          </p>
          <ul className="flex flex-wrap gap-2" aria-label="Your delivery pincodes">
            {pincodes.map((pincode) => (
              <li
                key={pincode}
                className="flex items-center gap-1 rounded-full border border-slate-300 bg-slate-50 py-1 pl-3 pr-1 text-sm font-bold text-slate-800"
              >
                {pincode}
                <button
                  type="button"
                  onClick={() => setPincodes(pincodes.filter((each) => each !== pincode))}
                  aria-label={`Remove ${pincode}`}
                  data-tip="Remove"
                  className={`relative inline-flex min-h-11 min-w-11 items-center justify-center rounded-full p-1 text-slate-500 hover:bg-slate-200 hover:text-slate-900 ${ICON_TIP}`}
                >
                  <MarketplaceIcon name="close" className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-600">
          No pincodes yet. Start with the one your shop is in.
        </p>
      )}

      <div className="flex items-center justify-between pt-6 border-t border-slate-200">
        <Button type="button" variant="outline" size="sm" onClick={onBack} className="text-xs font-bold">
          Back
        </Button>
        <div className="flex gap-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onSaveDraft(pincodes)}
            className="text-xs font-bold"
          >
            Save Draft
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="sm"
            className="text-xs font-black bg-amber-500 hover:bg-amber-600 text-brand-ink px-6 border-none"
          >
            Save &amp; Continue →
          </Button>
        </div>
      </div>
    </form>
  );
}
