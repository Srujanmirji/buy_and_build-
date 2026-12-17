import type {
  FiscalMode,
  GstSlabTotal,
  RevenueGranularity,
  RevenueSheetResponse,
  RevenueSheetRow,
} from '@buybuild/contracts/types';
import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

const IST_TZ = 'Asia/Kolkata';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

export interface RevenueSheetQuery {
  granularity: RevenueGranularity;
  fiscalMode: FiscalMode;
  from: string; // YYYY-MM-DD in IST
  to: string; // YYYY-MM-DD in IST (inclusive)
}

export interface OrderGstRegisterRow {
  orderCode: string;
  paidDateIst: string;
  sellerName: string;
  sellerGstin: string;
  deliveryPincode: string;
  subtotalPaise: number;
  gst0Paise: number;
  gst5Paise: number;
  gst12Paise: number;
  gst18Paise: number;
  gst28Paise: number;
  gstOtherPaise: number;
  totalGstPaise: number;
  deliveryPaise: number;
  totalPaise: number;
  refundedPaise: number;
  commissionPaise: number;
  netSellerPayablePaise: number;
  gatewayPaymentId: string;
  payoutStatus: string;
}

type Metrics = Omit<RevenueSheetRow, 'periodKey' | 'periodLabel' | 'startDate' | 'endDate'>;

function emptyMetrics(): Metrics {
  return {
    paidOrders: 0,
    refundCount: 0,
    subtotalPaise: 0,
    gstCollectedPaise: 0,
    deliveryCollectedPaise: 0,
    grossCollectedPaise: 0,
    refundedPaise: 0,
    netCollectedPaise: 0,
    firstPartyGrossPaise: 0,
    firstPartySubtotalPaise: 0,
    firstPartyRefundedExGstPaise: 0,
    sellerShareNetPaise: 0,
    grossCommissionPaise: 0,
    refundedCommissionPaise: 0,
    netCommissionPaise: 0,
    membershipRevenuePaise: 0,
    netPlatformRevenuePaise: 0,
    sellerPayoutsSentPaise: 0,
    referralEarnedPaise: 0,
    referralPaidOutPaise: 0,
  };
}

function addMetrics(target: Metrics, delta: Partial<Metrics>) {
  target.paidOrders += delta.paidOrders ?? 0;
  target.refundCount += delta.refundCount ?? 0;
  target.subtotalPaise += delta.subtotalPaise ?? 0;
  target.gstCollectedPaise += delta.gstCollectedPaise ?? 0;
  target.deliveryCollectedPaise += delta.deliveryCollectedPaise ?? 0;
  target.grossCollectedPaise += delta.grossCollectedPaise ?? 0;
  target.refundedPaise += delta.refundedPaise ?? 0;
  target.firstPartyGrossPaise += delta.firstPartyGrossPaise ?? 0;
  target.firstPartySubtotalPaise += delta.firstPartySubtotalPaise ?? 0;
  target.firstPartyRefundedExGstPaise += delta.firstPartyRefundedExGstPaise ?? 0;
  target.sellerShareNetPaise += delta.sellerShareNetPaise ?? 0;
  target.grossCommissionPaise += delta.grossCommissionPaise ?? 0;
  target.refundedCommissionPaise += delta.refundedCommissionPaise ?? 0;
  target.membershipRevenuePaise += delta.membershipRevenuePaise ?? 0;
  target.sellerPayoutsSentPaise += delta.sellerPayoutsSentPaise ?? 0;
  target.referralEarnedPaise += delta.referralEarnedPaise ?? 0;
  target.referralPaidOutPaise += delta.referralPaidOutPaise ?? 0;
}

function finalizeDerived(m: Metrics): Metrics {
  m.netCollectedPaise = m.grossCollectedPaise - m.refundedPaise;
  m.netCommissionPaise = m.grossCommissionPaise - m.refundedCommissionPaise;
  m.netPlatformRevenuePaise =
    m.netCommissionPaise +
    m.deliveryCollectedPaise +
    m.firstPartySubtotalPaise -
    m.firstPartyRefundedExGstPaise +
    m.membershipRevenuePaise;
  return m;
}

function parseYmd(ymd: string): { y: number; m: number; d: number } {
  const [y, m, d] = ymd.split('-').map(Number);
  return { y: y!, m: m!, d: d! };
}

function formatYmd(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatShortDate(ymd: string): string {
  const { y, m, d } = parseYmd(ymd);
  return `${String(d).padStart(2, '0')} ${MONTHS[m - 1]} ${y}`;
}

/** A bucket cut short by the requested range shows the days it really covers, and says so. */
function clampBucket(
  bucket: ReturnType<typeof bucketForDay>,
  granularity: RevenueGranularity,
  from: string,
  to: string,
) {
  if (bucket.startDate >= from && bucket.endDate <= to) return bucket;
  const startDate = bucket.startDate < from ? from : bucket.startDate;
  const endDate = bucket.endDate > to ? to : bucket.endDate;
  const label =
    granularity === 'weekly'
      ? `${formatShortDate(startDate)} – ${formatShortDate(endDate)}`
      : bucket.periodLabel;
  return { ...bucket, periodLabel: `${label} (partial)`, startDate, endDate };
}

function bucketForDay(
  dayYmd: string,
  granularity: RevenueGranularity,
  fiscalMode: FiscalMode,
): { periodKey: string; periodLabel: string; startDate: string; endDate: string } {
  const { y, m, d } = parseYmd(dayYmd);

  if (granularity === 'daily') {
    return {
      periodKey: dayYmd,
      periodLabel: formatShortDate(dayYmd),
      startDate: dayYmd,
      endDate: dayYmd,
    };
  }

  if (granularity === 'weekly') {
    const dt = new Date(Date.UTC(y, m - 1, d));
    const dow = (dt.getUTCDay() + 6) % 7; // Monday = 0, Sunday = 6
    const monday = new Date(dt);
    monday.setUTCDate(dt.getUTCDate() - dow);
    const sunday = new Date(monday);
    sunday.setUTCDate(monday.getUTCDate() + 6);
    const startDate = formatYmd(monday);
    const endDate = formatYmd(sunday);
    return {
      periodKey: startDate,
      periodLabel: `${formatShortDate(startDate)} – ${formatShortDate(endDate)}`,
      startDate,
      endDate,
    };
  }

  if (granularity === 'monthly') {
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const mm = String(m).padStart(2, '0');
    return {
      periodKey: `${y}-${mm}`,
      periodLabel: `${MONTHS[m - 1]} ${y}`,
      startDate: `${y}-${mm}-01`,
      endDate: `${y}-${mm}-${String(lastDay).padStart(2, '0')}`,
    };
  }

  // yearly
  if (fiscalMode === 'indian_fy') {
    const fyStartYear = m >= 4 ? y : y - 1;
    const fyEndShort = String((fyStartYear + 1) % 100).padStart(2, '0');
    return {
      periodKey: `FY${fyStartYear}-${fyEndShort}`,
      periodLabel: `FY ${fyStartYear}–${fyEndShort} (Apr–Mar)`,
      startDate: `${fyStartYear}-04-01`,
      endDate: `${fyStartYear + 1}-03-31`,
    };
  }

  return {
    periodKey: String(y),
    periodLabel: `CY ${y}`,
    startDate: `${y}-01-01`,
    endDate: `${y}-12-31`,
  };
}

/**
 * IST-accurate financial aggregation for Daily, Weekly, Monthly and Yearly
 * revenue sheets and CA/Tally-ready Order & GST registers.
 *
 * Uses parameterized SQL directly so admin stays within module boundaries
 * without importing schemas from payouts, catalogue or referral.
 */
export class RevenueSheetsRepository {
  constructor(private readonly database: NodePgDatabase) {}

  async getSheet(query: RevenueSheetQuery): Promise<RevenueSheetResponse> {
    const { granularity, fiscalMode, from, to } = query;

    // Inclusive IST calendar bounds [from 00:00 IST, (to + 1 day) 00:00 IST)
    const startBound = sql`(${from}::date::timestamp at time zone ${IST_TZ})`;
    const endBound = sql`((${to}::date + 1)::timestamp at time zone ${IST_TZ})`;

    const [
      ordersRes,
      refundsRes,
      firstPartyRefundsRes,
      payoutLedgerRes,
      payoutsSentRes,
      referralEarnRes,
      referralPaidRes,
      gstSlabsRes,
      unappliedRes,
    ] = await Promise.all([
      this.database.execute(sql`
        select
          to_char((o.paid_at at time zone ${IST_TZ})::date, 'YYYY-MM-DD') as day,
          count(*)::int as paid_orders,
          coalesce(sum(o.subtotal_paise), 0)::bigint as subtotal_paise,
          coalesce(sum(o.gst_paise), 0)::bigint as gst_paise,
          coalesce(sum(o.delivery_paise) filter (where o.seller_id is null), 0)::bigint as delivery_paise,
          coalesce(sum(o.total_paise), 0)::bigint as total_paise,
          coalesce(sum(o.total_paise) filter (where o.seller_id is null), 0)::bigint as first_party_gross_paise,
          coalesce(sum(o.subtotal_paise) filter (where o.seller_id is null), 0)::bigint as first_party_subtotal_paise
        from orders.orders o
        where o.payment_status in ('paid', 'refunded')
          and o.paid_at >= ${startBound}
          and o.paid_at < ${endBound}
        group by 1
      `),
      this.database.execute(sql`
        select
          to_char((r.settled_at at time zone ${IST_TZ})::date, 'YYYY-MM-DD') as day,
          count(*)::int as refund_count,
          coalesce(sum(r.amount_paise), 0)::bigint as refunded_paise
        from orders.refunds r
        where r.status = 'succeeded'
          and r.settled_at >= ${startBound}
          and r.settled_at < ${endBound}
        group by 1
      `),
      // Ex-GST part (subtotal + delivery) of refunds on the platform's own orders. As in
      // takeSellerShare, worked over everything refunded so far and only the change taken,
      // so partial refunds add up exactly; the window runs before the date filter.
      this.database.execute(sql`
        select
          to_char((t.settled_at at time zone ${IST_TZ})::date, 'YYYY-MM-DD') as day,
          sum(
            div(t.ex_gst_paise * t.running_paise, t.total_paise)
            - div(t.ex_gst_paise * (t.running_paise - t.amount_paise), t.total_paise)
          )::bigint as ex_gst_refunded_paise
        from (
          select
            r.settled_at,
            r.amount_paise::numeric as amount_paise,
            sum(r.amount_paise) over (partition by r.order_id order by r.settled_at, r.id) as running_paise,
            (o.subtotal_paise + o.delivery_paise)::numeric as ex_gst_paise,
            o.total_paise::numeric as total_paise
          from orders.refunds r
          inner join orders.orders o on o.id = r.order_id
          where r.status = 'succeeded'
            and o.seller_id is null
            and o.total_paise > 0
        ) t
        where t.settled_at >= ${startBound}
          and t.settled_at < ${endBound}
        group by 1
      `),
      this.database.execute(sql`
        select
          to_char((
            coalesce(
              case
                when le.entry_type = 'sale' then o.paid_at
                when le.entry_type::text = 'refund' then r.settled_at
                else le.created_at
              end,
              le.created_at
            ) at time zone ${IST_TZ}
          )::date, 'YYYY-MM-DD') as day,
          coalesce(sum(le.amount_paise), 0)::bigint as seller_share_net_paise,
          coalesce(sum(le.commission_paise) filter (where le.entry_type = 'sale'), 0)::bigint as gross_commission_paise,
          coalesce(sum(le.commission_paise) filter (where le.entry_type::text = 'refund'), 0)::bigint as refunded_commission_paise
        from payouts.ledger_entries le
        left join orders.orders o on o.id = le.order_id
        left join orders.refunds r on r.id = le.refund_id
        where le.entry_type::text in ('sale', 'refund')
          and coalesce(
            case
              when le.entry_type = 'sale' then o.paid_at
              when le.entry_type::text = 'refund' then r.settled_at
              else le.created_at
            end,
            le.created_at
          ) >= ${startBound}
          and coalesce(
            case
              when le.entry_type = 'sale' then o.paid_at
              when le.entry_type::text = 'refund' then r.settled_at
              else le.created_at
            end,
            le.created_at
          ) < ${endBound}
        group by 1
      `),
      this.database.execute(sql`
        select
          to_char((le.created_at at time zone ${IST_TZ})::date, 'YYYY-MM-DD') as day,
          coalesce(-sum(le.amount_paise), 0)::bigint as seller_payouts_sent_paise
        from payouts.ledger_entries le
        where le.payout_batch_id is not null
          and le.created_at >= ${startBound}
          and le.created_at < ${endBound}
        group by 1
      `),
      this.database.execute(sql`
        select
          to_char((le.created_at at time zone ${IST_TZ})::date, 'YYYY-MM-DD') as day,
          (coalesce(sum(le.points), 0) * 100)::bigint as referral_earned_paise
        from referral.ledger_entries le
        where le.entry_type in ('earn', 'reversal')
          and le.created_at >= ${startBound}
          and le.created_at < ${endBound}
        group by 1
      `),
      this.database.execute(sql`
        select
          to_char((w.settled_at at time zone ${IST_TZ})::date, 'YYYY-MM-DD') as day,
          (coalesce(sum(w.points), 0) * 100)::bigint as referral_paid_out_paise
        from referral.withdrawals w
        where w.status = 'paid'
          and w.settled_at >= ${startBound}
          and w.settled_at < ${endBound}
        group by 1
      `),
      this.database.execute(sql`
        select
          oi.gst_rate_bp::int as gst_rate_bp,
          coalesce(sum(oi.line_subtotal_paise), 0)::bigint as taxable_paise,
          coalesce(sum(oi.line_gst_paise), 0)::bigint as gst_paise
        from orders.order_items oi
        inner join orders.orders o on o.id = oi.order_id
        where o.payment_status in ('paid', 'refunded')
          and o.paid_at >= ${startBound}
          and o.paid_at < ${endBound}
        group by oi.gst_rate_bp
        order by oi.gst_rate_bp asc
      `),
      this.database.execute(sql`
        select coalesce(sum(amount_paise), 0)::bigint as unapplied_held_paise
        from orders.unapplied_payments
        where status in ('open', 'refunding')
      `),
    ]);

    const buckets = new Map<string, RevenueSheetRow>();

    const touchBucket = (dayYmd: string): RevenueSheetRow => {
      const meta = clampBucket(bucketForDay(dayYmd, granularity, fiscalMode), granularity, from, to);
      let row = buckets.get(meta.periodKey);
      if (!row) {
        row = { ...meta, ...emptyMetrics() };
        buckets.set(meta.periodKey, row);
      }
      return row;
    };

    for (const r of ordersRes.rows as Record<string, unknown>[]) {
      const row = touchBucket(String(r.day));
      addMetrics(row, {
        paidOrders: Number(r.paid_orders ?? 0),
        subtotalPaise: Number(r.subtotal_paise ?? 0),
        gstCollectedPaise: Number(r.gst_paise ?? 0),
        deliveryCollectedPaise: Number(r.delivery_paise ?? 0),
        grossCollectedPaise: Number(r.total_paise ?? 0),
        firstPartyGrossPaise: Number(r.first_party_gross_paise ?? 0),
        firstPartySubtotalPaise: Number(r.first_party_subtotal_paise ?? 0),
      });
    }

    for (const r of refundsRes.rows as Record<string, unknown>[]) {
      const row = touchBucket(String(r.day));
      addMetrics(row, {
        refundCount: Number(r.refund_count ?? 0),
        refundedPaise: Number(r.refunded_paise ?? 0),
      });
    }

    for (const r of firstPartyRefundsRes.rows as Record<string, unknown>[]) {
      addMetrics(touchBucket(String(r.day)), {
        firstPartyRefundedExGstPaise: Number(r.ex_gst_refunded_paise ?? 0),
      });
    }

    for (const r of payoutLedgerRes.rows as Record<string, unknown>[]) {
      const row = touchBucket(String(r.day));
      addMetrics(row, {
        sellerShareNetPaise: Number(r.seller_share_net_paise ?? 0),
        grossCommissionPaise: Number(r.gross_commission_paise ?? 0),
        refundedCommissionPaise: Number(r.refunded_commission_paise ?? 0),
      });
    }

    for (const r of payoutsSentRes.rows as Record<string, unknown>[]) {
      const row = touchBucket(String(r.day));
      addMetrics(row, {
        sellerPayoutsSentPaise: Number(r.seller_payouts_sent_paise ?? 0),
      });
    }

    for (const r of referralEarnRes.rows as Record<string, unknown>[]) {
      const row = touchBucket(String(r.day));
      addMetrics(row, {
        referralEarnedPaise: Number(r.referral_earned_paise ?? 0),
      });
    }

    for (const r of referralPaidRes.rows as Record<string, unknown>[]) {
      const row = touchBucket(String(r.day));
      addMetrics(row, {
        referralPaidOutPaise: Number(r.referral_paid_out_paise ?? 0),
      });
    }

    const rows = [...buckets.values()]
      .sort((a, b) => a.startDate.localeCompare(b.startDate))
      .map((row) => {
        finalizeDerived(row);
        return row;
      });

    const totals = emptyMetrics();
    for (const row of rows) {
      addMetrics(totals, row);
    }
    finalizeDerived(totals);

    const gstSlabs: GstSlabTotal[] = (gstSlabsRes.rows as Record<string, unknown>[]).map((r) => ({
      gstRateBp: Number(r.gst_rate_bp ?? 0),
      taxablePaise: Number(r.taxable_paise ?? 0),
      gstPaise: Number(r.gst_paise ?? 0),
    }));

    const unappliedHeldPaise = Number(
      ((unappliedRes.rows[0] ?? {}) as Record<string, unknown>).unapplied_held_paise ?? 0,
    );

    return {
      granularity,
      fiscalMode,
      timezone: IST_TZ,
      from,
      to,
      unappliedHeldPaise,
      totals,
      gstSlabs,
      rows,
    };
  }

  async getOrderGstRegister(range: { from: string; to: string }): Promise<OrderGstRegisterRow[]> {
    const startBound = sql`(${range.from}::date::timestamp at time zone ${IST_TZ})`;
    const endBound = sql`((${range.to}::date + 1)::timestamp at time zone ${IST_TZ})`;

    const result = await this.database.execute(sql`
      select
        o.order_code,
        to_char(o.paid_at at time zone ${IST_TZ}, 'YYYY-MM-DD HH24:MI') as paid_date_ist,
        coalesce(s.business_name, 'Buy N Build (1P)') as seller_name,
        coalesce(s.gstin, '') as seller_gstin,
        o.delivery_pincode,
        o.subtotal_paise::bigint as subtotal_paise,
        coalesce(slabs.gst_0, 0)::bigint as gst_0,
        coalesce(slabs.gst_5, 0)::bigint as gst_5,
        coalesce(slabs.gst_12, 0)::bigint as gst_12,
        coalesce(slabs.gst_18, 0)::bigint as gst_18,
        coalesce(slabs.gst_28, 0)::bigint as gst_28,
        coalesce(slabs.gst_other, 0)::bigint as gst_other,
        o.gst_paise::bigint as total_gst_paise,
        o.delivery_paise::bigint as delivery_paise,
        o.total_paise::bigint as total_paise,
        coalesce(ref.refunded_paise, 0)::bigint as refunded_paise,
        coalesce(pl.net_commission_paise, 0)::bigint as commission_paise,
        coalesce(pl.net_seller_payable_paise, 0)::bigint as net_seller_payable_paise,
        coalesce(o.gateway_payment_id, '') as gateway_payment_id,
        case
          when o.seller_id is null then '1P (Platform Stock)'
          when coalesce(pl.paid_out_rows, 0) > 0 then 'Paid Out'
          when o.payout_release_at is not null and o.payout_release_at <= now() then 'Releasable'
          when o.delivered_at is not null then 'In Hold Window'
          else 'Awaiting Delivery'
        end as payout_status
      from orders.orders o
      left join identity.sellers s on s.id = o.seller_id
      left join lateral (
        select
          sum(oi.line_gst_paise) filter (where oi.gst_rate_bp = 0) as gst_0,
          sum(oi.line_gst_paise) filter (where oi.gst_rate_bp = 500) as gst_5,
          sum(oi.line_gst_paise) filter (where oi.gst_rate_bp = 1200) as gst_12,
          sum(oi.line_gst_paise) filter (where oi.gst_rate_bp = 1800) as gst_18,
          sum(oi.line_gst_paise) filter (where oi.gst_rate_bp = 2800) as gst_28,
          sum(oi.line_gst_paise) filter (where oi.gst_rate_bp not in (0, 500, 1200, 1800, 2800)) as gst_other
        from orders.order_items oi
        where oi.order_id = o.id
      ) slabs on true
      left join lateral (
        select sum(r.amount_paise) as refunded_paise
        from orders.refunds r
        where r.order_id = o.id and r.status = 'succeeded'
      ) ref on true
      left join lateral (
        select
          sum(
            case
              when le.entry_type = 'sale' then coalesce(le.commission_paise, 0)
              when le.entry_type::text = 'refund' then -coalesce(le.commission_paise, 0)
              else 0
            end
          ) as net_commission_paise,
          sum(le.amount_paise) filter (where le.entry_type::text in ('sale', 'refund')) as net_seller_payable_paise,
          count(*) filter (where le.entry_type = 'payout') as paid_out_rows
        from payouts.ledger_entries le
        where le.order_id = o.id
      ) pl on true
      where o.payment_status in ('paid', 'refunded')
        and o.paid_at >= ${startBound}
        and o.paid_at < ${endBound}
      order by o.paid_at asc, o.order_code asc
    `);

    return (result.rows as Record<string, unknown>[]).map((r) => ({
      orderCode: String(r.order_code),
      paidDateIst: String(r.paid_date_ist),
      sellerName: String(r.seller_name),
      sellerGstin: String(r.seller_gstin),
      deliveryPincode: String(r.delivery_pincode),
      subtotalPaise: Number(r.subtotal_paise ?? 0),
      gst0Paise: Number(r.gst_0 ?? 0),
      gst5Paise: Number(r.gst_5 ?? 0),
      gst12Paise: Number(r.gst_12 ?? 0),
      gst18Paise: Number(r.gst_18 ?? 0),
      gst28Paise: Number(r.gst_28 ?? 0),
      gstOtherPaise: Number(r.gst_other ?? 0),
      totalGstPaise: Number(r.total_gst_paise ?? 0),
      deliveryPaise: Number(r.delivery_paise ?? 0),
      totalPaise: Number(r.total_paise ?? 0),
      refundedPaise: Number(r.refunded_paise ?? 0),
      commissionPaise: Number(r.commission_paise ?? 0),
      netSellerPayablePaise: Number(r.net_seller_payable_paise ?? 0),
      gatewayPaymentId: String(r.gateway_payment_id),
      payoutStatus: String(r.payout_status),
    }));
  }
}
