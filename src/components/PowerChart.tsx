import { memo, useId } from 'react';
import { ZONE_BOUNDS, ZONE_COLORS } from '@/lib/zones';

/**
 * Zone-coloured workout power curve. Pass `elapsed`/`totalSec` to render a playhead
 * and a marker at the current target power.
 *
 * Segments are grouped into one `<path>` per zone colour instead of one element per
 * point, which keeps long course lists cheap to render.
 */
function PowerChartBase({
  points,
  height = 56,
  strokeWidth = 2.5,
  heightClassName,
  elapsed,
  totalSec,
  targetPct,
  className = ''
}: {
  points: [number, number][];
  height?: number;
  strokeWidth?: number;
  /** Optional responsive height class; when set, overrides the inline pixel height. */
  heightClassName?: string;
  elapsed?: number;
  totalSec?: number;
  targetPct?: number;
  className?: string;
}) {
  const gradientId = useId().replace(/:/g, '');
  const fillGradientId = `fill-${gradientId}`;
  const strokeGradientId = `stroke-${gradientId}`;

  const rootStyle = heightClassName ? undefined : { height };

  if (points.length < 2) {
    return <div className={`rounded-md bg-muted/40 ${heightClassName ?? ''} ${className}`} style={rootStyle} aria-hidden="true" />;
  }

  const width = 240;
  const pad = height > 80 ? 8 : 3;
  const lastTime = points[points.length - 1][0];
  const maxTime = Math.max(1, lastTime, totalSec ?? 0);
  const maxPower = Math.max(140, ...points.map((p) => p[1]));
  const x = (t: number) => (Math.min(t, maxTime) / maxTime) * width;
  const y = (p: number) => height - (Math.min(p, maxPower) / maxPower) * (height - pad * 2) - pad;

  const area = `${points.map(([t, p], i) => `${i ? 'L' : 'M'}${x(t).toFixed(1)},${y(p).toFixed(1)}`).join(' ')} L${width},${height} L0,${height} Z`;

  const stops: { offset: number; color: string }[] = [];
  for (let i = 0; i < ZONE_COLORS.length; i += 1) {
    const lo = ZONE_BOUNDS[i];
    const hi = Math.min(ZONE_BOUNDS[i + 1], maxPower);
    if (lo >= maxPower) break;
    stops.push({ offset: 1 - y(lo) / height, color: ZONE_COLORS[i] });
    stops.push({ offset: 1 - y(hi) / height, color: ZONE_COLORS[i] });
  }

  const line = points.map(([t, p], i) => `${i ? 'L' : 'M'}${x(t).toFixed(1)},${y(p).toFixed(1)}`).join(' ');

  const playhead = elapsed === undefined ? null : x(elapsed);
  const marker = elapsed === undefined || targetPct === undefined ? null : { x: x(elapsed), y: y(targetPct) };

  return (
    <div className={`relative w-full ${heightClassName ?? ''} ${className}`} style={rootStyle}>
    <svg
      className="h-full w-full rounded-md bg-muted/20"
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={fillGradientId} gradientUnits="userSpaceOnUse" x1="0" y1={height} x2="0" y2="0">
          {stops.map((stop, i) => (
            <stop key={i} offset={Math.max(0, Math.min(1, stop.offset))} stopColor={stop.color} stopOpacity="0.28" />
          ))}
        </linearGradient>
        <linearGradient id={strokeGradientId} gradientUnits="userSpaceOnUse" x1="0" y1={height} x2="0" y2="0">
          {stops.map((stop, i) => (
            <stop key={i} offset={Math.max(0, Math.min(1, stop.offset))} stopColor={stop.color} />
          ))}
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${fillGradientId})`} />
      <path
        d={line}
        fill="none"
        stroke={`url(#${strokeGradientId})`}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
      {playhead !== null && (
        <>
          <rect x="0" y="0" width={playhead} height={height} fill="#ffffff" opacity="0.05" />
          <line
            x1={playhead}
            y1="0"
            x2={playhead}
            y2={height}
            stroke="#ffffff"
            strokeWidth="1.5"
            strokeDasharray="4 3"
            vectorEffect="non-scaling-stroke"
          />
        </>
      )}
    </svg>
    {marker && (
      <span
        className="pointer-events-none absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-background bg-yellow-400"
        style={{
          left: `${(marker.x / width) * 100}%`,
          top: `${(marker.y / height) * 100}%`
        }}
      />
    )}
    </div>
  );
}

const PowerChart = memo(PowerChartBase);
export default PowerChart;
