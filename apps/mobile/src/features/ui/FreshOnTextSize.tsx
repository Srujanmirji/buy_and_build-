import { Fragment, type ReactNode } from 'react';
import { useWindowDimensions } from 'react-native';

/**
 * Draws `children` afresh when the phone's text size changes while the app is
 * open. On iPhone, React Native 0.86 then resizes the letters but keeps each
 * box as it was, so a page stayed broken until the app was restarted.
 *
 * It also clears what was typed on that page: better than a form nobody can read.
 */
export function FreshOnTextSize({ children }: { children: ReactNode }) {
  const { fontScale } = useWindowDimensions();
  return <Fragment key={process.env.EXPO_OS === 'ios' ? fontScale : undefined}>{children}</Fragment>;
}
