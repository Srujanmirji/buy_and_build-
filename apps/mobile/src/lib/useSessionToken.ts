import { useEffect, useState } from 'react';
import { readSessionToken } from './session';

/** The session, for drawing photos only their owner may see; null until it has been read. */
export function useSessionToken(): string | null {
  const [token, setToken] = useState<string | null>(null);
  useEffect(() => {
    let isCurrent = true;
    readSessionToken()
      .then((value) => {
        if (isCurrent) setToken(value);
      })
      // Without it a photo from the server stays blank; everything else still works.
      .catch(() => undefined);
    return () => {
      isCurrent = false;
    };
  }, []);
  return token;
}
