export const ZONE_BOUNDS = [0, 56, 76, 91, 106, 121, Infinity] as const;

/** MyWhoosh-like power zone palette: recovery → endurance → tempo → threshold → VO2max → anaerobic. */
export const ZONE_COLORS = ['#64748b', '#38bdf8', '#22c55e', '#eab308', '#f97316', '#ef4444', '#a855f7'];

/** Colour for a power value expressed as %FTP. */
export function zoneColor(pct: number): string {
  for (let i = 0; i < ZONE_BOUNDS.length - 1; i += 1) {
    if (pct < ZONE_BOUNDS[i + 1]) return ZONE_COLORS[i];
  }
  return ZONE_COLORS[ZONE_COLORS.length - 1];
}
