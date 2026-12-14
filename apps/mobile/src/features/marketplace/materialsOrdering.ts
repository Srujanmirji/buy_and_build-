/**
 * Whether materials can be ordered in the app, or only enquired about.
 *
 * Off for now: delivery isn't ready, so buyers send nearby sellers an enquiry
 * and see price ranges, never one seller's exact price (DECISIONS.md, 14 Dec
 * 2026). The cart, checkout and their code are kept behind this, to come back
 * by setting EXPO_PUBLIC_MATERIALS_ORDERING=true. It is fixed when the app is
 * built, so a tab never comes and goes while somebody is using it.
 */
export const MATERIALS_ORDERING = process.env.EXPO_PUBLIC_MATERIALS_ORDERING === 'true';
