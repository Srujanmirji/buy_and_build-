import { useState } from 'react';
import { RefreshControl, type RefreshControlProps } from 'react-native';
import { refreshColors } from '@/lib/theme';

interface PullToRefreshProps extends Omit<RefreshControlProps, 'refreshing' | 'onRefresh'> {
  /** Settles when everything on the page has been asked again. */
  onRefresh: () => Promise<unknown>;
}

/**
 * Pull to refresh, for a scroll view's `refreshControl`. Only a pull spins: pages
 * also reload by themselves, and on iPhone a spinner started that way pushes the
 * page down and can stay. The other props are the scroll view's own (Android hands it the page as a child).
 */
export function PullToRefresh({ onRefresh, ...props }: PullToRefreshProps) {
  const [isPulled, setPulled] = useState(false);
  const refresh = () => {
    setPulled(true);
    // A failed reload is the page's to show, not the spinner's.
    void Promise.allSettled([onRefresh()]).then(() => setPulled(false));
  };
  return <RefreshControl {...refreshColors} {...props} refreshing={isPulled} onRefresh={refresh} />;
}
