/**
 * How much of the bottom of the window the Android keyboard covers. React
 * Native reports its height above the navigation bar, and an edge-to-edge
 * window runs under both. `below` is what lies under a view that stops short
 * of the bottom of the window, such as the tab bar.
 */
export function keyboardOverlap(reportedHeight: number, navigationBar: number, below = 0): number {
  return reportedHeight > 0 ? Math.max(0, reportedHeight + navigationBar - below) : 0;
}

/** The same on iPhone, which says where on the screen the keyboard's top edge is. */
export function iosKeyboardOverlap(windowHeight: number, keyboardTop: number): number {
  return keyboardTop > 0 ? Math.max(0, windowHeight - keyboardTop) : 0;
}
