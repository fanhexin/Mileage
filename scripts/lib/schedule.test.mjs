import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { groupWeeks, scheduledWorkouts } from '../../src/lib/schedule.ts';

const read = (file) => JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8'));
const zwift = read('../../public/workouts/zwift/manifest.json');
const schedules = read('../../src/lib/zwift-weeks.json');

test('FTP Builder keeps all 57 workouts, day gaps, warm-up weeks and optional sessions', () => {
  const workouts = scheduledWorkouts(zwift, 1645070213, null);
  const weeks = groupWeeks(workouts);
  assert.equal(weeks.length, 12);
  assert.equal(workouts.length, 57);
  assert.deepEqual(weeks[0].workouts.map((w) => w.durationSec / 60), [50, 58, 60, 75]);
  assert.equal(weeks[0].seconds, 243 * 60);
  assert.equal(weeks[0].tss, 186);
  assert.deepEqual(weeks.filter((g) => g.schedule.skippable).map((g) => g.schedule.week), [1, 2]);
  assert.deepEqual(workouts.filter((w) => w.schedule.optional).map((w) => w.schedule.week), [2, 5, 8]);
  assert.equal(weeks[11].workouts.at(-1).schedule.day, 5);
  const booster = groupWeeks(scheduledWorkouts(zwift, zwift.categories.find((c) => c.name === '4wk FTP Booster').id, null));
  assert.deepEqual(booster.at(-1).workouts.map((w) => w.schedule.day), [1, 2, 3, 4, 5, 7]);
});

test('every scheduled category keeps each library ID once, including unmatched workouts', () => {
  for (const [id, schedule] of Object.entries(schedules)) {
    const category = zwift.categories.find((c) => c.id === Number(id));
    const ordered = scheduledWorkouts(zwift, category.id, null);
    const refs = Object.values(schedule.weeks).flat().map((slot) => slot.id);
    assert.deepEqual(ordered.filter((w) => w.schedule).map((w) => w.id), refs, category.name);
    assert.deepEqual(ordered.map((w) => w.id).sort(), category.workouts.map((w) => w.id).sort());
    assert.deepEqual(ordered.filter((w) => !w.schedule).map((w) => w.id),
      category.name === '2018 PRL46 Prep' ? [1850161962] : []);
  }
  assert.equal(scheduledWorkouts(zwift, undefined, null), null);
  assert.equal(scheduledWorkouts(zwift, zwift.categories.find((c) => c.name === 'Endurance').id, null), null);
});

test('all plans keep their occurrences and phase boundaries, with explicit days in order', () => {
  const { sources } = read('../../public/workouts/plans.json');
  assert.deepEqual(sources.zwift, read('../../public/workouts/zwift/plans.json').plans);
  for (const [source, plans] of Object.entries(sources)) {
    const manifest = read(`../../public/workouts/${source === 'mywhoosh' ? '' : source + '/'}manifest.json`);
    for (const plan of plans) {
      const workouts = scheduledWorkouts(manifest, undefined, plan);
      const groups = groupWeeks(workouts);
      assert.equal(workouts.length, plan.workouts.length, plan.name);
      assert.ok(workouts.every((w) => w.schedule), plan.name);
      assert.equal(groups.length, new Set(plan.workouts.map((ref) => ref.weekNumber ?? ref.week.split(' 第')[0])).size);
      for (const { workouts: entries } of groups) {
        const days = entries.map((w) => w.schedule.day);
        if (days.every(Boolean)) assert.deepEqual(days, [...days].sort((a, b) => a - b));
      }
    }
  }
});
