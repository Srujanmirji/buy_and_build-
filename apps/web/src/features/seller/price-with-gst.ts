const BASIS_POINTS = 10_000;

/** A price before GST, in paise, with GST at `gstRateBp` added, rounded to the paisa. */
export function priceWithGstPaise(pricePaise: number, gstRateBp: number): number {
  return Math.round((pricePaise * (BASIS_POINTS + gstRateBp)) / BASIS_POINTS);
}
