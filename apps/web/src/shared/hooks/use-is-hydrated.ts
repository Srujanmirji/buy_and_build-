import { useEffect, useState } from 'react';

/**
 * False on the server and on the first client render, true afterwards.
 *
 * Anything that reads localStorage — the session, the cart, the chosen place —
 * cannot be known while rendering on the server. A guard that asked anyway
 * would redirect every signed-in visitor to /auth, and a component that
 * rendered the browser's answer straight away would mismatch what the server
 * sent. Both wait for this.
 */
export function useIsHydrated(): boolean {
  const [isHydrated, setIsHydrated] = useState(false);

  useEffect(() => {
    setIsHydrated(true);
  }, []);

  return isHydrated;
}
