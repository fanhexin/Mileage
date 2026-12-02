/**
 * Extract MyWhoosh workout cache into the PWA's public/workouts folder.
 *
 * Source (default):
 *   %LOCALAPPDATA%\Packages\MyWhooshTechnologyService.*\LocalCache\Local\MyWhoosh\
 *   Saved\PersistentDownloadDir\DefaultCache\Cycling\Workouts
 *
 * Usage:
 *   WHOOSH_WORKOUTS="C:\path\to\Cycling\Workouts" node scripts/extract-workouts.mjs
 */
import fs from 'node:fs';
import path from 'node:path';

const DEFAULT_SOURCE = path.join(
  process.env.LOCALAPPDATA ?? '',
  'Packages',
  'MyWhooshTechnologyService.644173E064ED2_eps1123pz0kt0',
  'LocalCache',
  'Local',
  'MyWhoosh',
  'Saved',
  'PersistentDownloadDir',
  'DefaultCache',
  'Cycling',
  'Workouts'
);

const source = process.env.WHOOSH_WORKOUTS ?? DEFAULT_SOURCE;
const categoriesDir = path.join(source, 'Categories');
const target = path.resolve('public/workouts');

if (!fs.existsSync(source)) {
  console.error(`Workout cache not found: ${source}`);
  process.exit(1);
}

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const categoriesMeta = readJson(path.join(source, 'WorkoutCategory.json')).WorkoutsCategoryArray ?? [];

/** Build a compact time/power series from MyWhoosh's step list. */
function buildPowerCurve(steps) {
  const points = [];
  let t = 0;
  for (const step of steps) {
    const duration = Math.max(0, Number(step.Time) || 0);
    const ramp = Number(step.EndPower) > 0 && Number(step.EndPower) !== Number(step.StartPower);
    const startPower = ramp ? Number(step.StartPower) || 0 : Number(step.Power) || 0;
    const endPower = ramp ? Number(step.EndPower) || 0 : startPower;
    const pct = (p) => Math.max(0, Math.min(250, Math.round(p * 100)));

    points.push([Math.round(t), pct(startPower)]);
    if (ramp) points.push([Math.round(t + duration), pct(endPower)]);
    t += duration;
    if (!ramp) points.push([Math.round(t), pct(startPower)]);
  }
  if (!points.length) return [];

  // Downsample to at most 160 points, always keeping the first and last sample.
  const MAX = 160;
  if (points.length <= MAX) return points;
  const out = [];
  for (let i = 0; i < MAX; i++) {
    const idx = Math.round((i * (points.length - 1)) / (MAX - 1));
    if (out[out.length - 1] !== points[idx]) out.push(points[idx]);
  }
  if (out[out.length - 1] !== points[points.length - 1]) out.push(points[points.length - 1]);
  return out;
}

function collectTts(steps) {
  const messages = [];
  let stepStart = 0;
  for (const step of steps) {
    for (const msg of step.WorkoutMessage ?? []) {
      const at = stepStart + (Number(msg.Time) || 0);
      const text = String(msg.Message ?? '').trim();
      if (text) messages.push({ atSec: at, text });
    }
    stepStart += Math.max(0, Number(step.Time) || 0);
  }
  return messages;
}

function hexColor(bg) {
  if (!bg) return '#22d3ee';
  const to = (n) => Math.max(0, Math.min(255, Number(n) || 0)).toString(16).padStart(2, '0');
  return `#${to(bg.R)}${to(bg.G)}${to(bg.B)}`;
}

fs.mkdirSync(path.join(target, 'data'), { recursive: true });

const manifest = {
  source: 'MyWhoosh DefaultCache / Cycling/Workouts (v6.3.0)',
  extractedAt: new Date().toISOString(),
  categories: []
};

let totalWorkouts = 0;
const usedPaths = new Set();

for (const meta of categoriesMeta) {
  const dirName = fs
    .readdirSync(categoriesDir, { withFileTypes: true })
    .find((e) => e.isDirectory() && new RegExp(`_Category_${meta.iD}$`).test(e.name))?.name;

  if (!dirName) continue; // e.g. category 1 "Custom Workout" has no cached files

  const dir = path.join(categoriesDir, dirName);
  const files = fs.readdirSync(dir).filter((f) => f.toLowerCase().endsWith('.json'));
  const workouts = [];

  for (const file of files) {
    let workout;
    try {
      workout = readJson(path.join(dir, file));
    } catch {
      console.warn('skip unreadable workout:', file);
      continue;
    }
    const steps = workout.WorkoutStepsArray ?? [];
    const id = Number(workout.ID) || 0;
    let relPath = `data/${meta.iD}/${id}.json`;
    if (usedPaths.has(relPath)) relPath = `data/${meta.iD}/${id}-${workouts.length}.json`;
    usedPaths.add(relPath);

    fs.mkdirSync(path.dirname(path.join(target, relPath)), { recursive: true });
    fs.copyFileSync(path.join(dir, file), path.join(target, relPath));

    workouts.push({
      id,
      categoryId: meta.iD,
      categoryName: meta.categoryname ?? dirName,
      name: workout.Name ?? file.replace(/\.json$/i, ''),
      description: workout.Description ?? '',
      author: workout.AuthorName ?? '',
      durationSec: Number(workout.Time) || steps.reduce((n, s) => n + (Number(s.Time) || 0), 0),
      tss: Number(workout.TSS) || 0,
      intensityFactor: Number(workout.IF) || 0,
      kj: Number(workout.KJ) || 0,
      stressPoint: Number(workout.StressPoint) || 0,
      mode: workout.Mode ?? '',
      environment: workout.Environment ?? '',
      ergMode: workout.ERGMode ?? '',
      displayType: workout.DisplayType ?? '',
      stepCount: Number(workout.StepCount) || steps.length,
      tts: collectTts(steps),
      powerCurve: buildPowerCurve(steps),
      detailUrl: `/workouts/${relPath}`
    });
    totalWorkouts += 1;
  }

  workouts.sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true, sensitivity: 'base' }));
  manifest.categories.push({
    id: meta.iD,
    name: meta.categoryname ?? dirName,
    tagline: meta.description2 ?? meta.description ?? '',
    description: meta.description ?? '',
    color: hexColor(meta.bgColor),
    workouts
  });
}

fs.writeFileSync(path.join(target, 'manifest.json'), JSON.stringify(manifest));
console.log(`Extracted ${totalWorkouts} workouts in ${manifest.categories.length} categories -> ${target}`);
