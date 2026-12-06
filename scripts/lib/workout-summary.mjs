/**
 * Shared helpers for the workout manifests that ship with the PWA.
 *
 * The course list only needs a compact preview per workout: a downsampled power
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
    powerCurve: downsampleCurve(workout.powerCurve ?? [], 36),
    detailUrl: workout.detailUrl
  };
  void source;
  return out;
}

function pointSegmentDistance(p, a, b) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  if (dx === 0 && dy === 0) return Math.hypot(p[0] - a[0], p[1] - a[1]);
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

/**
 * Points that must survive simplification: both ends of every vertical jump.
 * Dropping them turns a step (or the start of a ramp) into a false diagonal
 * spike, which is exactly what made some preview curves look spiky.
 */
function protectedIndices(points) {
  const keep = new Uint8Array(points.length);
  for (let i = 1; i < points.length; i += 1) {
    if (points[i][0] === points[i - 1][0] && points[i][1] !== points[i - 1][1]) {
      keep[i - 1] = 1;
      keep[i] = 1;
    }
  }
  return keep;
}

/** Ramer–Douglas–Peucker on the curve, normalised so time and watts weigh equally. */
function simplify(points, epsilon) {
  if (points.length <= 2) return points;
  const maxTime = Math.max(1, points[points.length - 1][0]);
  const maxPower = Math.max(1, ...points.map((p) => p[1]));
  const norm = points.map(([t, p]) => [t / maxTime, p / maxPower]);
  const keep = new Uint8Array(points.length);
  keep[0] = 1;
  keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [first, last] = stack.pop();
    let index = -1;
    let distance = epsilon;
    for (let i = first + 1; i < last; i += 1) {
      const d = pointSegmentDistance(norm[i], norm[first], norm[last]);
      if (d > distance) {
        distance = d;
        index = i;
      }
    }
    if (index >= 0) {
      keep[index] = 1;
      stack.push([first, index], [index, last]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

/** At most ~36 points per preview curve; flat endurance blocks collapse to a few points. */
export function downsampleCurve(curve, maxPoints = 60) {
  const points = (curve ?? []).filter((p) => Array.isArray(p) && p.length === 2 && Number.isFinite(Number(p[0])) && Number.isFinite(Number(p[1])));
  if (points.length <= maxPoints) return points;
  let epsilon = 0.01;
  let result = simplify(points, epsilon);
  while (result.length > maxPoints && epsilon < 0.1) {
    epsilon *= 1.6;
    result = simplify(points, epsilon);
  }
  return result;
}
