import { useEffect, useState } from 'react';

export function useMarketplaceCollection<T>(load: () => Promise<T[]>) {
  const [items, setItems] = useState<T[]>([]);
  const [status, setStatus] = useState<'loading' | 'error' | 'ready'>('loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    setStatus('loading');
    setItems([]);
    void load().then(
      (found) => {
        if (!current) return;
        setItems(found);
        setStatus('ready');
      },
      () => {
        if (current) setStatus('error');
      },
    );
    return () => {
      current = false;
    };
  }, [load, attempt]);

  return { items, setItems, status, retry: () => setAttempt((value) => value + 1) };
}
