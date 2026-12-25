/** Where the floating tab bar sits. Plain numbers, apart from React, so they can be tested. */
export const BAR_HEIGHT = 66;

/** From the edge of the screen, and between the bar and the last thing scrolled above it. */
const MARGIN = 16;
/** Keeps the bar off Android's own buttons, which are drawn right at the inset. */
const ANDROID_CLEARANCE = 8;

export function tabBarBottom(bottomInset: number, os: string | undefined): number {
  return Math.max(os === 'android' ? bottomInset + ANDROID_CLEARANCE : bottomInset, MARGIN);
}

export function tabBarSpace(bottomInset: number, os: string | undefined): number {
  const space = tabBarBottom(bottomInset, os) + BAR_HEIGHT + MARGIN;
  // iPhone's tab screens all scroll with `contentInsetAdjustmentBehavior="automatic"`, which adds the inset itself.
  return os === 'ios' ? space - bottomInset : space;
}
