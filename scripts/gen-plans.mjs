/**
 * Builds public/workouts/plans.json: the "training plan" grouping shown as an
 * extra level in the course sidebar.
 *
 * - OneLap: every class ("课程包") with 2+ workouts is a plan; the API already
 *   returns weeks/days, so membership is authoritative.
 * - MyWhoosh: TrainingplanIds.json in the app cache lists plan phases, weeks and
 *   workout ids. Some plan workouts have their own ids and duplicate a library
 *   workout with another id, so they are matched by id first and by name second.
 */
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';

const WHOOSH_CACHE = `${process.env.LOCALAPPDATA ?? ''}/Packages/MyWhooshTechnologyService.644173E064ED2_eps1123pz0kt0/LocalCache/Local/MyWhoosh/Saved/PersistentDownloadDir/DefaultCache/Cycling/Trainingplans`;

function loadManifest(file) {
  const manifest = JSON.parse(readFileSync(file, 'utf8'));
  const byId = new Map();
  const byName = new Map();
  for (const category of manifest.categories) {
    for (const workout of category.workouts) {
      byId.set(workout.id, workout);
      if (!byName.has(workout.name)) byName.set(workout.name, workout);
    }
  }
  return { manifest, byId, byName };
}

function cleanIntro(text) {
  return String(text || '')
    .split(/\r?\n/)
    .filter((line) => !/^\s*(课程价格|价格|售价)[:：]/.test(line))
    .join('\n')
    .trim();
}

function onelapPlans() {
  const { byId } = loadManifest('public/workouts/onelap/manifest.json');
  const dir = 'scripts/.onelap/classes';
  const plans = [];
  for (const file of readdirSync(dir)) {
    const entry = JSON.parse(readFileSync(`${dir}/${file}`, 'utf8'));
    const classId = entry.class.classid;
    const name = entry.detail.classname || entry.class.classname;
    const category = entry.category.name;
    const workouts = [];
    const seen = new Set();
    for (const week of entry.detail.content ?? []) {
      for (const workout of week.workouts ?? []) {
        const library = byId.get(workout.wid);
        const key = JSON.stringify([week.name, workout.th_day, workout.wid]);
        if (!library || seen.has(key)) continue;
        seen.add(key);
        workouts.push({
          categoryId: library.categoryId,
          id: workout.wid,
          week: week.name,
          day: workout.th_day ?? null
        });
      }
    }
    if (workouts.length < 2) continue;
    plans.push({ id: classId, name, category, description: cleanIntro(entry.detail.intro), workouts });
  }
  plans.sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans-CN'));
  return plans;
}

function mywhooshPlans() {
  const { byId, byName } = loadManifest('public/workouts/manifest.json');
  if (!existsSync(`${WHOOSH_CACHE}/TrainingplanIds.json`)) {
    console.warn('MyWhoosh training plan cache not found, skipping');
    return [];
  }
  const records = JSON.parse(readFileSync(`${WHOOSH_CACHE}/TrainingplanIds.json`, 'utf8')).TrainingplansIdsArray ?? [];
  // Plan-specific workout files let us match duplicates by name.
  const planWorkoutNames = new Map();
  for (const file of readdirSync(`${WHOOSH_CACHE}/Workouts`)) {
    const id = Number(file.split('_')[0]);
    if (!Number.isFinite(id)) continue;
    try {
      const detail = JSON.parse(readFileSync(`${WHOOSH_CACHE}/Workouts/${file}`, 'utf8'));
      planWorkoutNames.set(id, detail.Name);
    } catch {
      // Ignore unreadable cache entries.
    }
  }

  const grouped = new Map();
  for (const record of records) {
    const plan = grouped.get(record.Id) ?? { id: record.Id, name: record.TrainingPlanName, phases: [], workouts: [], seen: new Set() };
    record.TrainingPlanWeeksArray.forEach((week, weekIndex) => {
      for (const detail of week.TrainingPlanWorkoutDetailsArray ?? []) {
        const library = byId.get(detail.WorkoutId) ?? byName.get(planWorkoutNames.get(detail.WorkoutId));
        if (!library) continue;
        const key = JSON.stringify([record.PhaseId, weekIndex, detail.DayNumber, library.categoryId, library.id]);
        if (plan.seen.has(key)) continue;
        plan.seen.add(key);
        plan.workouts.push({
          categoryId: library.categoryId,
          id: library.id,
          week: `Phase ${record.PhaseId} · Week ${weekIndex + 1}`,
          day: detail.DayNumber ?? null
        });
      }
    });
    grouped.set(record.Id, plan);
  }
  return [...grouped.values()]
    .map(({ seen, phases, ...plan }) => ({ ...plan, category: 'Training plans', description: '' }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

function zwiftPlans() {
  const file = 'public/workouts/zwift/plans.json';
  if (!existsSync(file)) {
    console.warn('Zwift plans not found, skipping (run extract:zwift first)');
    return [];
  }
  const { byId } = loadManifest('public/workouts/zwift/manifest.json');
  return JSON.parse(readFileSync(file, 'utf8')).plans
    .map((plan) => ({
      ...plan,
      workouts: plan.workouts.filter((workout) => byId.has(workout.id))
    }))
    .filter((plan) => plan.workouts.length >= 2);
}

const out = { sources: { mywhoosh: mywhooshPlans(), onelap: onelapPlans(), zwift: zwiftPlans() } };
writeFileSync('public/workouts/plans.json', JSON.stringify(out));
console.log('plans.json', readFileSync('public/workouts/plans.json').length, 'bytes');
console.log('mywhoosh', out.sources.mywhoosh.length, 'plans;', 'onelap', out.sources.onelap.length, 'plans;', 'zwift', out.sources.zwift.length, 'plans');
console.log('onelap largest', out.sources.onelap.slice(0, 5).map((p) => [p.name, p.workouts.length]));
