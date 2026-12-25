import { createContext } from 'react';

/** True inside a `Sheet`: iPhone lets a sheet opened from inside another up at once, where any other waits its turn. */
export const InsideSheet = createContext(false);
