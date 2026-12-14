/**
 * Shared helpers for the workout manifests that ship with the PWA.
 *
 * The course list only needs a compact preview per workout: a losslessly simplified power
 * curve plus the metadata shown on the card. Everything else (TTS messages,
 * environment flags, full-resolution curves) lives in the per-workout detail
 * file, which is fetched only when a workout is opened.
 */

/**
 * Fields kept in the manifest, in output order. `categoryName` and `source` are
 * re-attached by the loader from the parent category, and long descriptions are
 * truncated because the card clamps them anyway (the detail dialog uses the
 * full text from the workout file).
 */
const DESCRIPTION_LIMIT = 200;

export function slimWorkoutSummary(workout, source) {
  const description = String(workout.description ?? '');
  const out = {
    id: workout.id,
    categoryId: workout.categoryId,
    name: workout.name,
    description: description.length > DESCRIPTION_LIMIT ? description.slice(0, DESCRIPTION_LIMIT) : description,
    author: workout.author ?? '',
    durationSec: Math.round(Number(workout.durationSec) || 0),
    tss: Math.round(Number(workout.tss) || 0),
    intensityFactor: Math.round((Number(workout.intensityFactor) || 0) * 1000) / 1000,
    kj: Math.round(Number(workout.kj) || 0),
    stepCount: Number(workout.stepCount) || 0,
    powerCurve: simplifyCurve(workout.powerCurve ?? []),
    detailUrl: workout.detailUrl
  };
  void source;
  return out;
}

/** Match buildTimeline and TrainingPage, including fractional seconds and FTP percentages. */
export function buildPowerCurve(steps) {
  const points = [];
  let time = 0;
  for (const step of steps) {
    const ramp = Number(step.EndPower) > 0 && Number(step.EndPower) !== Number(step.StartPower);
    const start = ramp ? Number(step.StartPower) || 0 : Number(step.Power) || 0;
    const end = ramp ? Number(step.EndPower) : start;
    points.push([time, start * 100]);
    time += Math.max(0, Number(step.Time) || 0);
    points.push([time, end * 100]);
  }
  return points;
}

/** Remove only duplicates and points on straight runs. Keep both sides of every jump. */
export function simplifyCurve(points) {
  const result = [];
  for (const point of points) {
    const [t, p] = point;
    const b = result.at(-1);
    if (b && b[0] === t && b[1] === p) continue;
    const a = result.at(-2);
    if (a && a[0] < b[0] && b[0] < t &&
        (b[1] - a[1]) * (t - b[0]) === (p - b[1]) * (b[0] - a[0])) {
      result.pop();
    }
    result.push(point);
  }
  return result;
}
