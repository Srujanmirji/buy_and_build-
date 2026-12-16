import { useEffect, useMemo, useState } from 'react';
import type {
  FiscalMode,
  RevenueGranularity,
  RevenueSheetResponse,
} from '@buybuild/contracts/types';
import { fetchRevenueSheet, revenueSheetCsvUrl } from '../admin.api';
import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';

function istTodayYmd(): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' }).format(new Date());
}

function addDaysYmd(ymd: string, deltaDays: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y!, m! - 1, d! + deltaDays));
  return dt.toISOString().slice(0, 10);
}

function currentIndianFyBounds(todayYmd: string): { from: string; to: string } {
  const [y, m] = todayYmd.split('-').map(Number);
  const fyStart = m! >= 4 ? y! : y! - 1;
  return { from: `${fyStart}-04-01`, to: `${fyStart + 1}-03-31` };
}

function lastIndianFyBounds(todayYmd: string): { from: string; to: string } {
  const [y, m] = todayYmd.split('-').map(Number);
  const fyStart = (m! >= 4 ? y! : y! - 1) - 1;
  return { from: `${fyStart}-04-01`, to: `${fyStart + 1}-03-31` };
}

function formatInr(paise: number): string {
  const sign = paise < 0 ? '-' : '';
  const absRupees = Math.abs(paise) / 100;
  return `${sign}₹${absRupees.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function defaultRangeFor(granularity: RevenueGranularity, today: string): { from: string; to: string } {
  if (granularity === 'daily') return { from: addDaysYmd(today, -29), to: today };
  if (granularity === 'weekly') return { from: addDaysYmd(today, -83), to: today };
  if (granularity === 'monthly') return currentIndianFyBounds(today);
  const fyStart = Number(currentIndianFyBounds(today).from.slice(0, 4)) - 2;
  return { from: `${fyStart}-04-01`, to: currentIndianFyBounds(today).to };
}

const GRANULARITY_TABS: { id: RevenueGranularity; label: string }[] = [
  { id: 'daily', label: 'Daily' },
  { id: 'weekly', label: 'Weekly' },
  { id: 'monthly', label: 'Monthly' },
  { id: 'yearly', label: 'Yearly' },
];

export function RevenueSheetsView() {
  const today = useMemo(() => istTodayYmd(), []);
  const [granularity, setGranularity] = useState<RevenueGranularity>('monthly');
  const [fiscalMode, setFiscalMode] = useState<FiscalMode>('indian_fy');
  const initialRange = useMemo(() => defaultRangeFor('monthly', today), [today]);
  const [from, setFrom] = useState(initialRange.from);
  const [to, setTo] = useState(initialRange.to);
  const [showGstSlabs, setShowGstSlabs] = useState(true);

  const [sheet, setSheet] = useState<RevenueSheetResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    fetchRevenueSheet({ granularity, fiscalMode, from, to })
      .then((data) => {
        if (active) setSheet(data);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Could not load revenue sheet.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [granularity, fiscalMode, from, to, reloadNonce]);

  const handleGranularityChange = (next: RevenueGranularity) => {
    setGranularity(next);
    const range = defaultRangeFor(next, today);
    setFrom(range.from);
    setTo(range.to);
  };

  const applyPreset = (preset: '30d' | 'month' | 'this_fy' | 'last_fy') => {
    if (preset === '30d') {
      setGranularity('daily');
      setFrom(addDaysYmd(today, -29));
      setTo(today);
    } else if (preset === 'month') {
      setGranularity('daily');
      setFrom(`${today.slice(0, 7)}-01`);
      setTo(today);
    } else if (preset === 'this_fy') {
      const b = currentIndianFyBounds(today);
      setGranularity('monthly');
      setFiscalMode('indian_fy');
      setFrom(b.from);
      setTo(b.to);
    } else {
      const b = lastIndianFyBounds(today);
      setGranularity('monthly');
      setFiscalMode('indian_fy');
      setFrom(b.from);
      setTo(b.to);
    }
  };

  const summaryCsvHref = revenueSheetCsvUrl({
    kind: 'summary',
    granularity,
    fiscalMode,
    from,
    to,
  });

  const orderRegisterCsvHref = revenueSheetCsvUrl({
    kind: 'orders',
    granularity,
    fiscalMode,
    from,
    to,
  });

  return (
    <div className="space-y-6" data-testid="revenue-sheets-view">
      {/* Header & Exports */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="font-heading font-black text-2xl text-brand-ink">Revenue Sheets</h2>
          <p className="text-xs font-medium text-slate-500 mt-1">
            IST (Asia/Kolkata) reconciled financials — Gross GMV, GST slabs, settled refunds, net
            platform revenue, seller payouts &amp; referrals.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={summaryCsvHref}
            download
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand-ink text-white text-xs font-bold hover:opacity-90 transition no-underline"
          >
            <MarketplaceIcon name="file" className="h-3.5 w-3.5" />
            <span>Export Period Summary CSV</span>
          </a>
          <a
            href={orderRegisterCsvHref}
            download
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-brand-ink text-xs font-bold hover:bg-slate-50 transition no-underline"
          >
            <MarketplaceIcon name="file" className="h-3.5 w-3.5" />
            <span>Export Order &amp; GST Register CSV</span>
          </a>
        </div>
      </div>

      {/* Controls Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Revenue sheet granularity"
            className="inline-flex rounded-xl bg-slate-100 p-1 gap-1"
          >
            {GRANULARITY_TABS.map((tab) => {
              const active = granularity === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => handleGranularityChange(tab.id)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer border-none ${
                    active
                      ? 'bg-brand-ink text-white shadow-sm'
                      : 'bg-transparent text-slate-600 hover:text-brand-ink'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Year Mode:
            </span>
            <div className="inline-flex rounded-xl bg-slate-100 p-1 gap-1">
              <button
                type="button"
                onClick={() => setFiscalMode('indian_fy')}
                className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer border-none ${
                  fiscalMode === 'indian_fy'
                    ? 'bg-white text-brand-ink shadow-sm'
                    : 'bg-transparent text-slate-600'
                }`}
              >
                Indian FY (Apr–Mar)
              </button>
              <button
                type="button"
                onClick={() => setFiscalMode('calendar')}
                className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer border-none ${
                  fiscalMode === 'calendar'
                    ? 'bg-white text-brand-ink shadow-sm'
                    : 'bg-transparent text-slate-600'
                }`}
              >
                Calendar Year
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 text-xs font-bold text-slate-600">
              <span>From</span>
              <input
                type="date"
                aria-label="From date"
                value={from}
                max={to}
                onChange={(e) => e.target.value && setFrom(e.target.value)}
                className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-800"
              />
            </label>
            <label className="flex items-center gap-1.5 text-xs font-bold text-slate-600">
              <span>To</span>
              <input
                type="date"
                aria-label="To date"
                value={to}
                min={from}
                onChange={(e) => e.target.value && setTo(e.target.value)}
                className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-800"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => applyPreset('30d')}
              className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-bold text-slate-700 cursor-pointer"
            >
              Last 30 days
            </button>
            <button
              type="button"
              onClick={() => applyPreset('month')}
              className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-bold text-slate-700 cursor-pointer"
            >
              This Month
            </button>
            <button
              type="button"
              onClick={() => applyPreset('this_fy')}
              className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-bold text-slate-700 cursor-pointer"
            >
              This FY
            </button>
            <button
              type="button"
              onClick={() => applyPreset('last_fy')}
              className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-bold text-slate-700 cursor-pointer"
            >
              Last FY
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="bg-rose-50 border border-rose-200 rounded-2xl p-4 flex items-center justify-between gap-3 text-sm text-rose-900"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setReloadNonce((n) => n + 1)}
            className="px-3 py-1.5 rounded-lg bg-rose-900 text-white text-xs font-bold cursor-pointer border-none"
          >
            Retry
          </button>
        </div>
      )}

      {loading && !sheet && (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm font-semibold text-slate-500">
          Loading IST revenue sheet…
        </div>
      )}

      {sheet && (
        <>
          {/* Unapplied Payments Warning Banner */}
          {sheet.unappliedHeldPaise > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3 flex items-center justify-between gap-3 text-xs text-amber-950">
              <div className="flex items-center gap-2 font-semibold">
                <MarketplaceIcon name="alert" className="h-4 w-4 text-amber-700 shrink-0" />
                <span>
                  Open unapplied Cashfree payments awaiting refund/resolution (excluded from
                  revenue):{' '}
                  <strong className="tabular-nums">{formatInr(sheet.unappliedHeldPaise)}</strong>
                </span>
              </div>
            </div>
          )}

          {/* 4 Summary KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Gross Collections (GMV)
              </p>
              <p className="text-2xl font-black text-brand-ink tabular-nums">
                {formatInr(sheet.totals.grossCollectedPaise)}
              </p>
              <p className="text-xs text-slate-500 tabular-nums">
                {sheet.totals.paidOrders} paid orders · GST{' '}
                {formatInr(sheet.totals.gstCollectedPaise)}
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Net Collections (After Refunds)
              </p>
              <p
                className={`text-2xl font-black tabular-nums ${
                  sheet.totals.netCollectedPaise < 0 ? 'text-rose-700' : 'text-emerald-800'
                }`}
              >
                {formatInr(sheet.totals.netCollectedPaise)}
              </p>
              <p className="text-xs text-slate-500 tabular-nums">
                Refunds ({sheet.totals.refundCount}): {formatInr(sheet.totals.refundedPaise)}
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Net Platform Revenue
              </p>
              <p className="text-2xl font-black text-brand-ink tabular-nums">
                {formatInr(sheet.totals.netPlatformRevenuePaise)}
              </p>
              <p className="text-xs text-slate-500 tabular-nums">
                Net Comm {formatInr(sheet.totals.netCommissionPaise)} · 1P Delivery{' '}
                {formatInr(sheet.totals.deliveryCollectedPaise)} · 1P{' '}
                {formatInr(sheet.totals.firstPartySubtotalPaise)}
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Seller Payouts &amp; Referrals
              </p>
              <p className="text-2xl font-black text-brand-ink tabular-nums">
                {formatInr(sheet.totals.sellerPayoutsSentPaise)}
              </p>
              <p className="text-xs text-slate-500 tabular-nums">
                3P Share Net {formatInr(sheet.totals.sellerShareNetPaise)} · Ref Paid{' '}
                {formatInr(sheet.totals.referralPaidOutPaise)}
              </p>
            </div>
          </div>

          {/* Collapsible GST Slab Summary Bar */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <button
              type="button"
              onClick={() => setShowGstSlabs((v) => !v)}
              className="w-full px-4 py-3 flex items-center justify-between text-left bg-slate-50/70 hover:bg-slate-50 cursor-pointer border-none"
            >
              <span className="text-xs font-black uppercase tracking-wider text-slate-600">
                GST Slab Breakdown ({sheet.from} to {sheet.to} IST)
              </span>
              <span className="text-xs font-bold text-slate-500">
                {showGstSlabs ? 'Hide' : 'Show'}
              </span>
            </button>
            {showGstSlabs && (
              <div className="p-4 border-t border-slate-100">
                {sheet.gstSlabs.length === 0 ? (
                  <p className="text-xs text-slate-500">No taxed order lines in this date range.</p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
                    {sheet.gstSlabs.map((slab) => (
                      <div
                        key={slab.gstRateBp}
                        className="rounded-xl border border-slate-200 bg-slate-50/50 p-3 space-y-0.5"
                      >
                        <p className="text-xs font-black text-brand-ink">
                          {(slab.gstRateBp / 100).toFixed(slab.gstRateBp % 100 === 0 ? 0 : 2)}% GST
                        </p>
                        <p className="text-[11px] text-slate-500 tabular-nums">
                          Taxable: {formatInr(slab.taxablePaise)}
                        </p>
                        <p className="text-xs font-extrabold text-emerald-800 tabular-nums">
                          Tax: {formatInr(slab.gstPaise)}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Main Revenue Sheet Table */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-black uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4 sticky left-0 bg-slate-50 z-10 whitespace-nowrap">
                      Period ({sheet.timezone})
                    </th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">Orders</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">Subtotal (Ex-GST)</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">GST</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">1P Delivery</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">Gross GMV</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">Refunds</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">Net Collected</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">1P Subtotal</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">3P Seller Share</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">Net Commission</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">Platform Revenue</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">Payouts Sent</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">Ref Earned</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">Ref Paid</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sheet.rows.length === 0 ? (
                    <tr>
                      <td colSpan={15} className="py-10 text-center text-slate-500 font-medium">
                        No settled orders, refunds, payouts, or referral entries in {sheet.from} to{' '}
                        {sheet.to}.
                      </td>
                    </tr>
                  ) : (
                    sheet.rows.map((row) => (
                      <tr key={row.periodKey} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 sticky left-0 bg-white font-bold text-brand-ink whitespace-nowrap">
                          <div>{row.periodLabel}</div>
                          <div className="text-[10px] font-medium text-slate-400">
                            {row.periodKey}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums text-slate-700">
                          {row.paidOrders}
                          {row.refundCount > 0 && (
                            <span className="block text-[10px] text-rose-600">
                              {row.refundCount} ref
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums text-slate-700">
                          {formatInr(row.subtotalPaise)}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums text-slate-700">
                          {formatInr(row.gstCollectedPaise)}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums text-slate-700">
                          {formatInr(row.deliveryCollectedPaise)}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums font-bold text-brand-ink">
                          {formatInr(row.grossCollectedPaise)}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums text-rose-700">
                          {row.refundedPaise > 0 ? formatInr(row.refundedPaise) : '—'}
                        </td>
                        <td
                          className={`py-3 px-3 text-right tabular-nums font-bold ${
                            row.netCollectedPaise < 0 ? 'text-rose-700' : 'text-emerald-800'
                          }`}
                        >
                          {formatInr(row.netCollectedPaise)}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums text-slate-700">
                          {formatInr(row.firstPartySubtotalPaise)}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums text-slate-700">
                          {formatInr(row.sellerShareNetPaise)}
                        </td>
                        <td
                          className={`py-3 px-3 text-right tabular-nums font-semibold ${
                            row.netCommissionPaise < 0 ? 'text-rose-700' : 'text-slate-800'
                          }`}
                        >
                          {formatInr(row.netCommissionPaise)}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums font-black text-brand-ink">
                          {formatInr(row.netPlatformRevenuePaise)}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums text-slate-700">
                          {formatInr(row.sellerPayoutsSentPaise)}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums text-slate-700">
                          {formatInr(row.referralEarnedPaise)}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums text-slate-700">
                          {formatInr(row.referralPaidOutPaise)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-100/90 border-t-2 border-slate-300 font-black text-brand-ink">
                    <td className="py-3 px-4 sticky left-0 bg-slate-100 whitespace-nowrap">
                      TOTAL ({sheet.rows.length} {sheet.rows.length === 1 ? 'period' : 'periods'})
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums">{sheet.totals.paidOrders}</td>
                    <td className="py-3 px-3 text-right tabular-nums">
                      {formatInr(sheet.totals.subtotalPaise)}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums">
                      {formatInr(sheet.totals.gstCollectedPaise)}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums">
                      {formatInr(sheet.totals.deliveryCollectedPaise)}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums">
                      {formatInr(sheet.totals.grossCollectedPaise)}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums text-rose-700">
                      {formatInr(sheet.totals.refundedPaise)}
                    </td>
                    <td
                      className={`py-3 px-3 text-right tabular-nums ${
                        sheet.totals.netCollectedPaise < 0 ? 'text-rose-700' : 'text-emerald-800'
                      }`}
                    >
                      {formatInr(sheet.totals.netCollectedPaise)}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums">
                      {formatInr(sheet.totals.firstPartySubtotalPaise)}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums">
                      {formatInr(sheet.totals.sellerShareNetPaise)}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums">
                      {formatInr(sheet.totals.netCommissionPaise)}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums">
                      {formatInr(sheet.totals.netPlatformRevenuePaise)}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums">
                      {formatInr(sheet.totals.sellerPayoutsSentPaise)}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums">
                      {formatInr(sheet.totals.referralEarnedPaise)}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums">
                      {formatInr(sheet.totals.referralPaidOutPaise)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
