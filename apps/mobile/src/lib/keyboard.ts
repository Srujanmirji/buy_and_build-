/**
 * How much of the bottom of the window the Android keyboard covers. React
 * Native reports its height above the navigation bar, and an edge-to-edge
 * window runs under both.
 */
export function keyboardOverlap(reportedHeight: number, navigationBar: number): number {
  return reportedHeight > 0 ? reportedHeight + navigationBar : 0;
}
