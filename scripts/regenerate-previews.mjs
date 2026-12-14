/** Rebuild previews from detail files so previously discarded points are restored. */
import { readFileSync, writeFileSync } from 'node:fs';
import { buildPowerCurve, simplifyCurve } from './lib/workout-summary.mjs';

for (const source of ['', 'onelap/', 'zwift/']) {
  const file = `public/workouts/${source}manifest.json`;
  const manifest = JSON.parse(readFileSync(file, 'utf8'));
  let count = 0;
  for (const category of manifest.categories) {
    for (const workout of category.workouts) {
      const detail = JSON.parse(readFileSync(`public${workout.detailUrl}`, 'utf8'));
      workout.powerCurve = simplifyCurve(buildPowerCurve(detail.WorkoutStepsArray ?? []));
      count += 1;
    }
  }
  writeFileSync(file, JSON.stringify(manifest));
  console.log(file, 'previews rebuilt for', count, 'workouts');
}
