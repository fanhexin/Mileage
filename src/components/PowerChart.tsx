import { useId } from 'react';
import { ZONE_BOUNDS, ZONE_COLORS, zoneColor } from '@/lib/zones';

/**
 * Zone-coloured workout power curve. Pass `elapsed`/`totalSec` to render a playhead
 * and a marker at the current target power.
 */
export default function PowerChart({
  points,
  height = 56,
  elapsed,
  totalSec,
  targetPct,
  className = ''
}: {
  points: [number, number][];
  height?: number;
  elapsed?: number;
  totalSec?: number;
  targetPct?: number;
  className?: string;
}) {
  const gradientId = useId().replace(/:/g, '');

  if (points.length < 2) {
    return <div className={`rounded-md bg-muted/40 ${className}`} style={{ height }} aria-hidden="true" />;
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

  const playhead = elapsed === undefined ? null : x(elapsed);
  const marker = elapsed === undefined || targetPct === undefined ? null : { x: x(elapsed), y: y(targetPct) };

  return (
    <svg
      className={`w-full rounded-md bg-muted/20 ${className}`}
      style={{ height }}
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradientId} gradientUnits="userSpaceOnUse" x1="0" y1={height} x2="0" y2="0">
          {stops.map((stop, i) => (
            <stop key={i} offset={Math.max(0, Math.min(1, stop.offset))} stopColor={stop.color} stopOpacity="0.28" />
          ))}
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${gradientId})`} />
      {points.slice(1).map(([t, p], i) => {
        const [prevT, prevP] = points[i];
        return (
          <line
            key={i}
            x1={x(prevT)}
            y1={y(prevP)}
            x2={x(t)}
            y2={y(p)}
            stroke={zoneColor((prevP + p) / 2)}
            strokeWidth="2.5"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        );
      })}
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
      {marker && (
        <circle cx={marker.x} cy={marker.y} r="4" fill="#facc15" stroke="#09090b" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      )}
    </svg>
  );
}
