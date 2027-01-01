/**
 * Opens materials ordering in a build made for local work or tests.
 *
 * On the live site it stays unset, and the head admin's switch decides
 * (Admin → Online ordering). While that is closed, buyers see no cart and no
 * delivery: they send enquiries to the sellers.
 *
 * Components ask `useIsOrderingOpen()` or `useMaterialsOrdering()`, never this.
 */
export const MATERIALS_ORDERING = import.meta.env.VITE_MATERIALS_ORDERING === 'true';
