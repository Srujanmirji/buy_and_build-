import { Fragment, type ReactNode } from 'react';
import { useWindowDimensions } from 'react-native';

/**
 * Draws `children` afresh when the phone's text size changes while the app is
 * open. React Native 0.86 then resizes the letters but keeps each box as it
 * was, so words stayed cut until the app was restarted.
 *
 * It also clears what was typed on that page: better than a form nobody can read.
 *
 * shortcut: Android says the new size only as the app is next resumed, so a change
 * made over the open app (a quick settings tile) waits until it is left and opened again.
 */
export function FreshOnTextSize({ children }: { children: ReactNode }) {
  const { fontScale } = useWindowDimensions();
  return <Fragment key={fontScale}>{children}</Fragment>;
}
