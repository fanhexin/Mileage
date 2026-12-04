export interface RideSample {
  /** Seconds since the ride started. */
  t: number;
  power: number;
  heartRate: number | null;
  cadence: number | null;
  /** Instantaneous distance in km at this sample (cumulative). */
  distanceKm: number;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** ISO 8601 without milliseconds, the format Strava/Garmin expect. */
function isoTime(date: Date): string {
  return date.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

/**
 * Build a TCX activity from recorded samples so the ride can be uploaded to Strava.
 * Mirrors the data MyWhoosh sends (power / heart rate / cadence / distance).
 */
export function buildTcx({
  startTime,
  samples,
  totalSec,
  distanceKm,
  calories,
  avgHeartRate,
  maxHeartRate,
  name
}: {
  startTime: Date;
  samples: RideSample[];
  totalSec: number;
  distanceKm: number;
  calories: number;
  avgHeartRate: number | null;
  maxHeartRate: number | null;
  name: string;
}): string {
  const points = samples
    .filter((s) => Number.isFinite(s.t))
    .map((sample) => {
      const time = new Date(startTime.getTime() + sample.t * 1000);
      const parts = [
        `        <Time>${isoTime(time)}</Time>`,
        `        <DistanceMeters>${Math.max(0, sample.distanceKm * 1000).toFixed(1)}</DistanceMeters>`
      ];
      if (sample.heartRate !== null) {
        parts.push(`        <HeartRateBpm><Value>${Math.round(sample.heartRate)}</Value></HeartRateBpm>`);
      }
      if (sample.cadence !== null) {
        parts.push(`        <Cadence>${Math.round(sample.cadence)}</Cadence>`);
      }
      parts.push(
        `        <Extensions><ns3:TPX><ns3:Watts>${Math.max(0, Math.round(sample.power))}</ns3:Watts></ns3:TPX></Extensions>`
      );
      return `      <Trackpoint>\n${parts.join('\n')}\n      </Trackpoint>`;
    })
    .join('\n');

  const heartRateBlock = avgHeartRate
    ? `\n        <AverageHeartRateBpm><Value>${Math.round(avgHeartRate)}</Value></AverageHeartRateBpm>` +
      (maxHeartRate ? `\n        <MaximumHeartRateBpm><Value>${Math.round(maxHeartRate)}</Value></MaximumHeartRateBpm>` : '')
    : '';

  return `<?xml version="1.0" encoding="UTF-8"?>
<TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2" xmlns:ns3="http://www.garmin.com/xmlschemas/ActivityExtension/v2">
  <Activities>
    <Activity Sport="Biking">
      <Id>${isoTime(startTime)}</Id>
      <Lap StartTime="${isoTime(startTime)}">
        <TotalTimeSeconds>${Math.max(0, Math.round(totalSec))}</TotalTimeSeconds>
        <DistanceMeters>${Math.max(0, distanceKm * 1000).toFixed(1)}</DistanceMeters>
        <Calories>${Math.max(0, Math.round(calories))}</Calories>${heartRateBlock}
        <Intensity>Active</Intensity>
        <Cadence>0</Cadence>
        <TriggerMethod>Manual</TriggerMethod>
        <Track>
${points}
        </Track>
      </Lap>
      <Notes>${escapeXml(name)}</Notes>
    </Activity>
  </Activities>
</TrainingCenterDatabase>
`;
}
