/**
 * Rebuilds the preview curves in both manifests from the per-workout detail
 * files, instead of simplifying already-lossy previews. Vertical step edges are
 * protected during downsampling so ramps and intervals keep their exact shape.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { downsampleCurve } from './lib/workout-summary.mjs';

const SOURCES = [
  ['public/workouts/manifest.json', '', 'mywhoosh'],
  ['public/workouts/onelap/manifest.json', 'onelap/', 'onelap']
];

function curveFromSteps(steps, clamp) {
  const points = [];
  let t = 0;
  for (const step of steps) {
    const duration = Math.max(0, Number(step.Time) || 0);
    const ramp = Number(step.EndPower) > 0 && Number(step.EndPower) !== Number(step.StartPower);
    const startPower = ramp ? Number(step.StartPower) || 0 : Number(step.Power) || 0;
    const endPower = ramp ? Number(step.EndPower) || 0 : startPower;
    const pct = (p) => {
      const value = Math.round(p * 100);
      return clamp ? Math.max(0, Math.min(250, value)) : Math.max(0, value);
    };
    points.push([Math.round(t), pct(startPower)]);
    t += duration;
    points.push([Math.round(t), pct(endPower)]);
  }
  return points;
}

for (const [file, prefix, source] of SOURCES) {
  const manifest = JSON.parse(readFileSync(file, 'utf8'));
  let count = 0;
  for (const category of manifest.categories) {
    for (const workout of category.workouts) {
      const detail = JSON.parse(readFileSync(`public/workouts/${prefix}data/${workout.categoryId}/${workout.id}.json`, 'utf8'));
      const full = curveFromSteps(detail.WorkoutStepsArray ?? [], source === 'mywhoosh');
      workout.powerCurve = downsampleCurve(full, 60);
      count += 1;
    }
  }
  writeFileSync(file, JSON.stringify(manifest));
  console.log(file, 'previews rebuilt for', count, 'workouts');
}
