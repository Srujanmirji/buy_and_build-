import { createContext } from 'react';

/**
 * True inside a `Sheet`. A sheet is `surface`, so a control whose own fill is
 * `surface` would vanish on it; fields, chips and disabled buttons read this
 * and use the design's sheet fill instead.
 */
export const InsideSheet = createContext(false);
