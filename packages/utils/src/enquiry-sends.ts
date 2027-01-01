/**
 * Enquiry rows as the sends they came in: one press of Send is one row per
 * product, all stamped with the same time. A shop's rows also carry the
 * buyer's number, since two buyers can press Send in the same instant.
 * Keeps the order the rows came in.
 */
export function bySend<Row extends { createdAt: string; buyerPhone?: string }>(
  rows: readonly Row[],
): [Row, ...Row[]][] {
  const sends = new Map<string, [Row, ...Row[]]>();
  for (const row of rows) {
    const key = `${row.createdAt} ${row.buyerPhone ?? ''}`;
    const send = sends.get(key);
    if (send) send.push(row);
    else sends.set(key, [row]);
  }
  return [...sends.values()];
}
