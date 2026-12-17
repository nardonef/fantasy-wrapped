/**
 * How far to shrink a card so its content fits the frame. The frame is a fixed
 * height with overflow hidden, so on a short phone (an iPhone SE in Safari is
 * about 550px tall) the finale's share button used to land below the bottom
 * edge, clipped and unreachable. Never grows a card, and never shrinks it past
 * `floor`: below that the type stops being readable, and clipping is the
 * lesser failure.
 */
export function fitScale(available: number, needed: number, floor = 0.6): number {
  if (needed <= 0 || needed <= available) return 1;
  return Math.max(floor, available / needed);
}
