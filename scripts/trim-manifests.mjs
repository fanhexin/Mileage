/**
 * Rewrites public/workouts/manifest.json and public/workouts/onelap/manifest.json
 * into the slim list format: no TTS payload, no unused flags, rounded numbers and
 * losslessly simplified preview curves.
 *
 * Safe to re-run; the detail files are untouched.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { slimWorkoutSummary } from './lib/workout-summary.mjs';

const FILES = [
  ['public/workouts/manifest.json', 'mywhoosh'],
  ['public/workouts/onelap/manifest.json', 'onelap']
];

for (const [file, source] of FILES) {
  const manifest = JSON.parse(readFileSync(file, 'utf8'));
  const before = readFileSync(file).length;
  const out = {
    source: manifest.source,
    extractedAt: manifest.extractedAt,
    categories: manifest.categories.map((category) => ({
      id: category.id,
      name: category.name,
      tagline: category.tagline ?? '',
      description: category.description ?? '',
      color: category.color ?? '#71717a',
      workouts: category.workouts.map((workout) => slimWorkoutSummary(workout, workout.source ?? source))
    }))
  };
  writeFileSync(file, JSON.stringify(out));
  const workouts = out.categories.reduce((n, c) => n + c.workouts.length, 0);
  console.log(file, `${(before / 1024).toFixed(0)} KB -> ${(JSON.stringify(out).length / 1024).toFixed(0)} KB, ${workouts} workouts`);
}
