import { formatINR, parseRupeesToPaise } from '@buybuild/utils/formatters';
import { priceWithGstPaise } from '../price-with-gst';

/** What buyers will see for a price typed before GST. Shows nothing until there is a price and a rate. */
export function GstHint({ priceText, gstRateBp }: { priceText: string; gstRateBp?: number }) {
  const paise = parseRupeesToPaise(priceText);
  if (paise === null || gstRateBp === undefined) return null;
  return (
    <span data-testid="gst-hint" className="block text-xs text-slate-600">
      Buyers see about {formatINR(priceWithGstPaise(paise, gstRateBp))} with GST
    </span>
  );
}
