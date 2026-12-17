import type { RevenueSheetResponse } from '@buybuild/contracts/types';

import type { OrderGstRegisterRow } from './revenue-sheets.repository.js';

const UTF8_BOM = '\uFEFF';
const FORMULA_PREFIX = /^[=+\-@\t\r\n]/;

/**
 * Escapes an arbitrary text cell for Excel/Calc/Tally safety:
 * neutralises leading formula characters (=, +, -, @, tab, CR) and quotes RFC 4180 delimiters.
 */
function textCell(value: string | null | undefined): string {
  const raw = value ?? '';
  const safe = FORMULA_PREFIX.test(raw) || FORMULA_PREFIX.test(raw.trimStart()) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

/** Integer paise rendered as fixed 2-decimal rupees without thousand separators for spreadsheet math. */
function rupeesCell(paise: number): string {
  return (paise / 100).toFixed(2);
}

function intCell(n: number): string {
  return String(Math.trunc(n));
}

function rowLine(cells: string[]): string {
  return cells.join(',');
}

export function renderSummaryCsv(sheet: RevenueSheetResponse): string {
  const headers = [
    'Period Key',
    'Period Label',
    'Start Date (IST)',
    'End Date (IST)',
    'Paid Orders',
    'Refunds Count',
    'Subtotal Ex-GST (INR)',
    'GST Collected (INR)',
    '1P Delivery Fee (INR)',
    'Gross Collected GMV (INR)',
    'Settled Refunds (INR)',
    'Net Collected (INR)',
    '1P Gross Sales (INR)',
    '1P Subtotal Ex-GST (INR)',
    '1P Refunds Ex-GST (INR)',
    '3P Seller Share Net (INR)',
    'Gross Commission (INR)',
    'Refunded Commission (INR)',
    'Net Commission (INR)',
    'Membership Revenue (INR)',
    'Net Platform Revenue (INR)',
    'Seller Payouts Sent (INR)',
    'Referral Earned (INR)',
    'Referral Paid Out (INR)',
  ];

  const lines: string[] = [rowLine(headers.map(textCell))];

  for (const r of sheet.rows) {
    lines.push(
      rowLine([
        textCell(r.periodKey),
        textCell(r.periodLabel),
        textCell(r.startDate),
        textCell(r.endDate),
        intCell(r.paidOrders),
        intCell(r.refundCount),
        rupeesCell(r.subtotalPaise),
        rupeesCell(r.gstCollectedPaise),
        rupeesCell(r.deliveryCollectedPaise),
        rupeesCell(r.grossCollectedPaise),
        rupeesCell(r.refundedPaise),
        rupeesCell(r.netCollectedPaise),
        rupeesCell(r.firstPartyGrossPaise),
        rupeesCell(r.firstPartySubtotalPaise),
        rupeesCell(r.firstPartyRefundedExGstPaise),
        rupeesCell(r.sellerShareNetPaise),
        rupeesCell(r.grossCommissionPaise),
        rupeesCell(r.refundedCommissionPaise),
        rupeesCell(r.netCommissionPaise),
        rupeesCell(r.membershipRevenuePaise),
        rupeesCell(r.netPlatformRevenuePaise),
        rupeesCell(r.sellerPayoutsSentPaise),
        rupeesCell(r.referralEarnedPaise),
        rupeesCell(r.referralPaidOutPaise),
      ]),
    );
  }

  const t = sheet.totals;
  lines.push(
    rowLine([
      textCell('TOTAL'),
      textCell(`${sheet.from} to ${sheet.to}`),
      textCell(sheet.from),
      textCell(sheet.to),
      intCell(t.paidOrders),
      intCell(t.refundCount),
      rupeesCell(t.subtotalPaise),
      rupeesCell(t.gstCollectedPaise),
      rupeesCell(t.deliveryCollectedPaise),
      rupeesCell(t.grossCollectedPaise),
      rupeesCell(t.refundedPaise),
      rupeesCell(t.netCollectedPaise),
      rupeesCell(t.firstPartyGrossPaise),
      rupeesCell(t.firstPartySubtotalPaise),
      rupeesCell(t.firstPartyRefundedExGstPaise),
      rupeesCell(t.sellerShareNetPaise),
      rupeesCell(t.grossCommissionPaise),
      rupeesCell(t.refundedCommissionPaise),
      rupeesCell(t.netCommissionPaise),
      rupeesCell(t.membershipRevenuePaise),
      rupeesCell(t.netPlatformRevenuePaise),
      rupeesCell(t.sellerPayoutsSentPaise),
      rupeesCell(t.referralEarnedPaise),
      rupeesCell(t.referralPaidOutPaise),
    ]),
  );

  return UTF8_BOM + lines.join('\r\n') + '\r\n';
}

export function renderOrderGstRegisterCsv(rows: OrderGstRegisterRow[]): string {
  const headers = [
    'Order Code',
    'Paid Date (IST)',
    'Seller Name',
    'Seller GSTIN',
    'Delivery Pincode',
    'Taxable Subtotal (INR)',
    'GST 0% (INR)',
    'GST 5% (INR)',
    'GST 12% (INR)',
    'GST 18% (INR)',
    'GST 28% (INR)',
    'GST Other (INR)',
    'Total GST (INR)',
    'Delivery Fee (INR)',
    'Invoice Total (INR)',
    'Refunded Amount (INR)',
    'Platform Commission (INR)',
    'Net Seller Payable (INR)',
    'Cashfree Payment ID',
    'Payout Status',
  ];

  const lines: string[] = [rowLine(headers.map(textCell))];

  for (const r of rows) {
    lines.push(
      rowLine([
        textCell(r.orderCode),
        textCell(r.paidDateIst),
        textCell(r.sellerName),
        textCell(r.sellerGstin),
        textCell(r.deliveryPincode),
        rupeesCell(r.subtotalPaise),
        rupeesCell(r.gst0Paise),
        rupeesCell(r.gst5Paise),
        rupeesCell(r.gst12Paise),
        rupeesCell(r.gst18Paise),
        rupeesCell(r.gst28Paise),
        rupeesCell(r.gstOtherPaise),
        rupeesCell(r.totalGstPaise),
        rupeesCell(r.deliveryPaise),
        rupeesCell(r.totalPaise),
        rupeesCell(r.refundedPaise),
        rupeesCell(r.commissionPaise),
        rupeesCell(r.netSellerPayablePaise),
        textCell(r.gatewayPaymentId),
        textCell(r.payoutStatus),
      ]),
    );
  }

  return UTF8_BOM + lines.join('\r\n') + '\r\n';
}
