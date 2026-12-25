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

/** How far down an iPhone screen a swipe may start and still go back: to just above the bar. */
export function swipeBackLimit(windowHeight: number, bottomInset: number): number {
  return windowHeight - tabBarBottom(bottomInset, 'ios') - BAR_HEIGHT - MARGIN;
}

/** Where the sliding pill's left edge goes to sit under a finger, never past the first or the last place. */
export function slideLeft(finger: number, cell: number, count: number): number {
  return Math.min(Math.max(finger - cell / 2, 0), cell * (count - 1));
}

/** The place a finger is over: the nearest end when it has slid off the bar. */
export function slideIndex(finger: number, cell: number, count: number): number {
  return Math.round(slideLeft(finger, cell, count) / cell);
}
