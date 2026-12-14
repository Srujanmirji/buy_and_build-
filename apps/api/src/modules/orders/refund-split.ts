/**
 * How much of what has been refunded on an order comes out of the seller's share.
 *
 * Pro rata: refunding a tenth of an order takes a tenth of the share, and the
 * platform gives back the rest of the refund from its commission. Rounded down,
 * so rounding goes the seller's way until a full refund takes the whole share.
 *
 * Worked over everything refunded so far, never one refund alone, so partial
 * refunds add up exactly. The payout ledger writes the change this makes with
 * each refund; the seller's order list shows the total. Both use this, so they
 * can't disagree.
 */
export function sellerPartOfRefund(
  sharePaise: bigint,
  grossPaise: bigint,
  refundedPaise: bigint,
): bigint {
  // An order of nothing has nothing to refund.
  if (grossPaise === 0n) return 0n;
  // bigint division rounds toward zero, which for these non-negative amounts is floor.
  return (sharePaise * refundedPaise) / grossPaise;
}
