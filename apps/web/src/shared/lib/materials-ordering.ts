/**
 * Whether buyers can order materials online.
 *
 * Off for now: delivery is not ready, so buyers send sellers an enquiry and
 * see price ranges instead of a cart (DECISIONS.md, 14 Dec 2026). The cart and
 * checkout code stays, hidden behind this, so delivery can come back with a
 * build flag rather than a rewrite.
 *
 * Components ask `useMaterialsOrdering()`, which also lets admins through
 * before launch for the first real payment.
 */
export const MATERIALS_ORDERING = import.meta.env.VITE_MATERIALS_ORDERING === 'true';
