import zwiftWeeks from './zwift-weeks.json' with { type: 'json' };
import type { CoursePlan, CourseManifest, WorkoutSummary, PlanWorkoutRef, WorkoutSchedule } from './courses';

interface CategorySchedule {
  weeks: Record<string, { id: number; day?: number; optional?: boolean }[]>;
  skippableWeeks?: number[];
}

const categories: Record<number, CategorySchedule> = zwiftWeeks;

// Days in a guided plan belong to the occurrence, not the underlying workout.
function planSlot(ref: PlanWorkoutRef): WorkoutSchedule | undefined {
  const label = ref.week ?? '';
  const phase = label.match(/^Phase (\d+) · Week (\d+)$/i);
  const numbered = label.match(/^Week[ _](\d+)$/i);
  const chinese = label.match(/^第(\d+)周(?: 第(\d+)天)?$/);
  const week = ref.weekNumber ?? Number(phase?.[2] ?? numbered?.[1] ?? chinese?.[1]);
  if (!Number.isInteger(week)) return;
  return {
    week,
    phase: phase ? Number(phase[1]) : undefined,
    day: Number(chinese?.[2] ?? ref.day) || undefined
  };
}

export function scheduledWorkouts(manifest: CourseManifest, categoryId: number | undefined, plan: CoursePlan | null) {
  if (plan) {
    const byKey = new Map<string, WorkoutSummary>();
    for (const category of manifest.categories) {
      for (const workout of category.workouts) byKey.set(`${category.id}:${workout.id}`, workout);
    }
    return plan.workouts.flatMap((ref) => {
      const workout = byKey.get(`${ref.categoryId}:${ref.id}`);
      if (!workout) return [];
      const schedule = planSlot(ref);
      if (schedule && manifest.source === 'zwift') {
        const slot = categories[ref.categoryId]?.weeks[schedule.week]?.find((s) => s.id === ref.id);
        schedule.optional = slot?.optional;
        schedule.day ??= slot?.day;
      }
      return [{ ...workout, schedule }];
    });
  }

  if (manifest.source !== 'zwift' || categoryId === undefined) return null;
  const category = manifest.categories.find((c) => c.id === categoryId);
  const schedule = categories[categoryId];
  if (!category || !schedule) return null;
  const remaining = new Map(category.workouts.map((w) => [w.id, w]));
  const ordered: WorkoutSummary[] = [];
  for (const [key, slots] of Object.entries(schedule.weeks)) {
    const week = Number(key);
    for (const { id, day, optional } of slots) {
      const workout = remaining.get(id);
      if (!workout) continue;
      ordered.push({ ...workout, schedule: { week, day, optional, skippable: schedule.skippableWeeks?.includes(week) } });
      remaining.delete(id);
    }
  }
  // Keep any new or unverified IDs accessible without assigning a guessed week.
  return ordered.length ? ordered.concat([...remaining.values()]) : null;
}

export interface WorkoutWeekGroup {
  key: string;
  schedule?: WorkoutSchedule;
  workouts: WorkoutSummary[];
  seconds: number;
  tss: number;
}

export function groupWeeks(workouts: WorkoutSummary[]) {
  const groups = new Map<string, WorkoutWeekGroup>();
  for (const workout of workouts) {
    const schedule = workout.schedule;
    const key = schedule ? `${schedule.phase ?? ''}:${schedule.week}` : 'other';
    let group = groups.get(key);
    if (!group) {
      group = { key, schedule, workouts: [], seconds: 0, tss: 0 };
      groups.set(key, group);
    }
    group.workouts.push(workout);
    group.seconds += workout.durationSec;
    group.tss += workout.tss;
  }
  // Some OneLap packages list days out of order. Keep the source order for
  // same-day sessions and weeks without a complete day-by-day timetable.
  for (const group of groups.values()) {
    if (group.workouts.every((w) => w.schedule?.day)) {
      group.workouts.sort((a, b) => (a.schedule?.day ?? 0) - (b.schedule?.day ?? 0));
    }
  }
  return [...groups.values()];
}
