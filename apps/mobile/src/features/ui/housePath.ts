/**
 * The house outline every shape in the app is cut from: a peak, two shoulders, straight walls and a
 * flat floor. Corners are fixed sizes, never scaled, so any width or height keeps them true.
 *
 * `roof` is the height from the peak down to the shoulders. `radius` rounds the peak and shoulders
 * (0 is sharp). The drawings turn a shoulder 1 further along the roof than down the wall.
 */
export function housePath(width: number, height: number, roof: number, radius: number): string {
  const top = Math.max(0, Math.min(roof, height));
  const half = width / 2;
  const r = Math.max(0, Math.min(radius, height - top, half / 2 - 1));
  const run = r > 0 ? r + 1 : 0;
  // How far the roof line climbs over `distance` across.
  const rise = (distance: number) => (half > 0 ? (distance * top) / half : 0);
  const n = (value: number) => String(Math.round(value * 10) / 10);
  const to = (command: 'M' | 'L', x: number, y: number) => `${command}${n(x)} ${n(y)}`;
  const curve = (cx: number, cy: number, x: number, y: number) => `Q${n(cx)} ${n(cy)} ${n(x)} ${n(y)}`;
  const corners =
    r > 0
      ? [
          to('L', 0, top + r),
          curve(0, top, run, top - rise(run)),
          to('L', half - r, rise(r)),
          curve(half, 0, half + r, rise(r)),
          to('L', width - run, top - rise(run)),
          curve(width, top, width, top + r),
        ]
      : [to('L', 0, top), to('L', half, 0), to('L', width, top)];
  return [to('M', 0, height), ...corners, to('L', width, height), 'Z'].join(' ');
}
