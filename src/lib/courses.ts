import { useSyncExternalStore } from 'react';
import { withBase } from './paths';
import { isZh } from './i18n';
export interface TtsMessage {
  atSec: number;
  text: string;
}

export interface WorkoutSchedule {
  week: number;
  phase?: number;
  day?: number;
  optional?: boolean;
  skippable?: boolean;
}

export interface WorkoutSummary {
  schedule?: WorkoutSchedule;
  source?: string;
  id: number;
  categoryId: number;
  categoryName: string;
  name: string;
  description: string;
  author: string;
  durationSec: number;
  tss: number;
  intensityFactor: number;
  kj: number;
  stepCount: number;
  /** Losslessly simplified preview curve; the training page rebuilds the exact curve. */
  powerCurve: [number, number][];
  detailUrl: string;
}

export interface CourseCategory {
  id: number;
  name: string;
  tagline: string;
  description: string;
  color: string;
  workouts: WorkoutSummary[];
}

export interface CourseManifest {
  source: string;
  extractedAt: string;
  categories: CourseCategory[];
}

export interface WorkoutStep {
  ID: number;
  StepType: string;
  Power: number;
  StartPower: number;
  EndPower: number;
  Time: number;
  Rpm: number;
  WorkoutMessage: { ID: number; Time: number; Message: string }[];
}

export interface TimelineStep {
  id: number;
  index: number;
  startSec: number;
  endSec: number;
  durationSec: number;
  stepType: string;
  startPower: number;
  endPower: number;
  messages: TtsMessage[];
}

export interface WorkoutDetail {
  ID: number;
  Name: string;
  Description: string;
  Time: number;
  TSS: number;
  IF: number;
  KJ: number;
  FTPMode: string;
  WorkoutStepsArray: WorkoutStep[];
}

const FAVORITES_STORAGE_KEY = 'mileage:favorites:v1';
const PLAN_FAVORITES_STORAGE_KEY = 'mileage:plan-favorites:v1';

export function workoutKey(workout: Pick<WorkoutSummary, 'source' | 'categoryId' | 'id'>): string {
  return `${workout.source ?? 'mywhoosh'}:${workout.categoryId}:${workout.id}`;
}

export function loadFavorites(): Set<string> {
  try {
    const raw = localStorage.getItem(FAVORITES_STORAGE_KEY);
    const values = raw ? JSON.parse(raw) : [];
    // v1 stored "categoryId:workoutId"; those all belong to MyWhoosh.
    return new Set(
      Array.isArray(values)
        ? values
            .filter((v): v is string => typeof v === 'string')
            .map((v) => (v.split(':').length === 2 ? `mywhoosh:${v}` : v))
        : []
    );
  } catch {
    return new Set();
  }
}

export function saveFavorites(favorites: Set<string>): void {
  try {
    localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify([...favorites]));
  } catch {
    // Storage may be disabled; favorites still work for this session.
  }
}

// Shared favorites store so the course list and the training page stay in sync:
// favoriting a workout while riding is immediately reflected in the library.
let favoritesSnapshot: Set<string> | null = null;
const favoriteListeners = new Set<() => void>();

export function getFavorites(): Set<string> {
  if (!favoritesSnapshot) favoritesSnapshot = loadFavorites();
  return favoritesSnapshot;
}

function subscribeFavorites(listener: () => void): () => void {
  favoriteListeners.add(listener);
  return () => {
    favoriteListeners.delete(listener);
  };
}

/** Re-renders the calling component whenever the favorites set changes. */
export function useFavorites(): Set<string> {
  return useSyncExternalStore(subscribeFavorites, getFavorites, getFavorites);
}

export function setFavorite(key: string, favorite: boolean): void {
  const current = getFavorites();
  if (current.has(key) === favorite) return;
  const next = new Set(current);
  if (favorite) next.add(key);
  else next.delete(key);
  favoritesSnapshot = next;
  saveFavorites(next);
  for (const listener of favoriteListeners) listener();
}

export function toggleFavoriteKey(key: string): void {
  setFavorite(key, !getFavorites().has(key));
}

export interface CourseSourceInfo {
  id: string;
  name: string;
  manifestUrl: string;
}

/** Workout libraries bundled with the app, in sidebar order. */
export const COURSE_SOURCES: CourseSourceInfo[] = [
  { id: 'zwift', name: 'Zwift', manifestUrl: '/workouts/zwift/manifest.json' },
  { id: 'mywhoosh', name: 'MyWhoosh', manifestUrl: '/workouts/manifest.json' },
  { id: 'onelap', name: '顽鹿竞技', manifestUrl: '/workouts/onelap/manifest.json' }
];

const ACTIVE_SELECTION_STORAGE_KEY = 'mileage:active-selection:v1';

export interface CourseSelection {
  sourceId: string;
  category: number | 'all' | 'favorites';
  planId?: number;
}

function isCourseSelection(value: unknown): value is CourseSelection {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  if (typeof candidate.sourceId !== 'string' || !COURSE_SOURCES.some((source) => source.id === candidate.sourceId)) {
    return false;
  }
  const { category, planId } = candidate;
  const validCategory = category === 'all'
    || category === 'favorites'
    || (typeof category === 'number' && Number.isInteger(category));
  if (!validCategory) return false;
  if (planId !== undefined && (typeof planId !== 'number' || !Number.isInteger(planId))) return false;
  return true;
}

/** Last sidebar selection (source / category / plan), restored on the next visit. */
export function loadCourseSelection(): CourseSelection | null {
  try {
    const raw = localStorage.getItem(ACTIVE_SELECTION_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isCourseSelection(parsed)) return null;
    return {
      sourceId: parsed.sourceId,
      category: parsed.category,
      ...(parsed.planId !== undefined ? { planId: parsed.planId } : {})
    };
  } catch {
    return null;
  }
}

export function saveCourseSelection(selection: CourseSelection): void {
  try {
    const payload: CourseSelection = {
      sourceId: selection.sourceId,
      category: selection.category,
      ...(selection.planId !== undefined ? { planId: selection.planId } : {})
    };
    localStorage.setItem(ACTIVE_SELECTION_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Storage may be disabled; the selection still works for this session.
  }
}

export interface ZwiftZhOverlay {
  categories?: Record<string, { name?: string }>;
  workouts?: Record<string, { name?: string; description?: string }>;
  plans?: Record<string, { name?: string; description?: string }>;
}

let zwiftZhPromise: Promise<ZwiftZhOverlay | null> | null = null;

/** Lazy Simplified-Chinese overlay for the Zwift library (generated offline). */
async function loadZwiftZh(): Promise<ZwiftZhOverlay | null> {
  if (!isZh()) return null;
  if (!zwiftZhPromise) {
    zwiftZhPromise = (async () => {
      try {
        const response = await fetch(withBase('/workouts/i18n/zwift.json'));
        if (!response.ok) return null;
        return (await response.json()) as ZwiftZhOverlay;
      } catch {
        return null;
      }
    })();
  }
  return zwiftZhPromise;
}

export interface CourseIndexCategory {
  id: number;
  name: string;
  nameZh?: string;
  count: number;
}

export interface PlanSummary {
  id: number;
  name: string;
  nameZh?: string;
  count: number;
}

export interface CourseIndexSource extends CourseSourceInfo {
  plans?: PlanSummary[];
  categories: CourseIndexCategory[];
}

export interface PlanWorkoutRef {
  categoryId: number;
  id: number;
  week?: string;
  weekNumber?: number;
  day?: number | null;
}

export interface CoursePlan {
  id: number;
  name: string;
  category?: string;
  /** Free-text plan intro (OneLap provides one; MyWhoosh cache has none). */
  description?: string;
  workouts: PlanWorkoutRef[];
}

export interface CoursePlans {
  sources: Record<string, CoursePlan[]>;
}

/**
 * MyWhoosh ships plan names in English; keep a small zh mapping so the sidebar
 * and page title stay Chinese. OneLap plan names are already Chinese.
 */
const PLAN_NAME_ZH: Record<string, string> = {
  Criterium: '绕圈赛',
  'Gran Fondo': '格兰芬多长距离',
  'Road Racing': '公路赛',
  'Time Trial': '计时赛',
  Climbing: '爬坡',
  'Olympic Triathlon': '奥运铁人三项',
  Sprinting: '冲刺',
  'Introduction to Training Plans': '训练计划入门',
  'Advanced FTP Development': '高级 FTP 提升',
  'Beginner FTP Builder': '新手 FTP 构建',
  'Little Pebble - Beginner Gravel Plan': '小石子 · 新手砾石计划',
  'SRC Beginner': 'SRC 新手计划',
  'Supertri Beginner': 'Supertri 新手计划'
};

export function planLabel(name: string): string {
  return isZh() ? PLAN_NAME_ZH[name] ?? name : name;
}

/** Plan -> workout mapping; fetched the first time a plan is opened. */
export async function loadCoursePlans(): Promise<CoursePlans> {
  const response = await fetch(withBase('/workouts/plans.json'));
  if (!response.ok) throw new Error(`Failed to load training plans: HTTP ${response.status}`);
  const plans = (await response.json()) as CoursePlans;
  const zh = await loadZwiftZh();
  if (!zh?.plans) return plans;
  return {
    sources: Object.fromEntries(
      Object.entries(plans.sources).map(([sourceId, sourcePlans]) => [
        sourceId,
        sourceId !== 'zwift'
          ? sourcePlans
          : sourcePlans.map((plan) => {
              const local = zh.plans?.[String(plan.id)];
              return local
                ? { ...plan, name: local.name ?? plan.name, description: local.description ?? plan.description }
                : plan;
            })
      ])
    )
  };
}

export interface CourseIndex {
  sources: CourseIndexSource[];
}

/** Tiny sidebar payload (categories + counts), ~2 KB. */
export async function loadCourseIndex(): Promise<CourseIndex> {
  const response = await fetch(withBase('/workouts/index.json'));
  if (!response.ok) throw new Error(`Failed to load course index: HTTP ${response.status}`);
  return (await response.json()) as CourseIndex;
}

/** Loads one source and tags every workout with its source id. */
export async function loadSourceManifest(sourceId: string): Promise<CourseManifest> {
  const source = COURSE_SOURCES.find((item) => item.id === sourceId);
  if (!source) throw new Error(`Unknown workout source: ${sourceId}`);
  if (sourceId !== 'mywhoosh') {
    const response = await fetch(withBase(source.manifestUrl));
    if (!response.ok) throw new Error(`Failed to load workout manifest: HTTP ${response.status}`);
    const manifest = (await response.json()) as CourseManifest;
    return tagSource(await localizeZwift(manifest), sourceId);
  }
  return tagSource(await loadCourseManifest(), sourceId);
}

async function localizeZwift(manifest: CourseManifest): Promise<CourseManifest> {
  const zh = await loadZwiftZh();
  if (!zh) return manifest;
  return {
    ...manifest,
    categories: manifest.categories.map((category) => {
      const localCategory = zh.categories?.[String(category.id)];
      return {
        ...category,
        name: localCategory?.name ?? category.name,
        workouts: category.workouts.map((workout) => {
          const local = zh.workouts?.[`${workout.categoryId}:${workout.id}`];
          return {
            ...workout,
            name: local?.name ?? workout.name,
            description: local?.description ?? workout.description,
            categoryName: localCategory?.name ?? workout.categoryName
          };
        })
      };
    })
  };
}

function tagSource(manifest: CourseManifest, sourceId: string): CourseManifest {
  return {
    ...manifest,
    categories: manifest.categories.map((category) => ({
      ...category,
      workouts: category.workouts.map((workout) => ({
        ...workout,
        source: sourceId,
        categoryName: workout.categoryName ?? category.name
      }))
    }))
  };
}

export function planFavoriteKey(sourceId: string, planId: number): string {
  return `${sourceId}:${planId}`;
}

export function loadPlanFavorites(): Set<string> {
  try {
    const raw = localStorage.getItem(PLAN_FAVORITES_STORAGE_KEY);
    const values = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(values) ? values.filter((v): v is string => typeof v === 'string') : []);
  } catch {
    return new Set();
  }
}

export function savePlanFavorites(favorites: Set<string>): void {
  try {
    localStorage.setItem(PLAN_FAVORITES_STORAGE_KEY, JSON.stringify([...favorites]));
  } catch {
    // Storage may be disabled; favourites still work for this session.
  }
}

export async function loadCourseManifest(): Promise<CourseManifest> {
  const response = await fetch(withBase('/workouts/manifest.json'));
  if (!response.ok) throw new Error(`Failed to load workout manifest: HTTP ${response.status}`);
  const manifest = (await response.json()) as CourseManifest;
  if (!isZh()) return manifest;
  // Chinese course names/descriptions are generated by scripts/translate-workouts.mjs.
  try {
    const zhResponse = await fetch(withBase('/workouts/i18n/zh.json'));
    if (!zhResponse.ok) return manifest;
    const zh = (await zhResponse.json()) as {
      categories?: Record<string, { name?: string; tagline?: string }>;
      workouts?: Record<string, { name?: string; description?: string }>;
    };
    return {
      ...manifest,
      categories: manifest.categories.map((category) => {
        const localCategory = zh.categories?.[String(category.id)];
        return {
          ...category,
          name: localCategory?.name ?? category.name,
          tagline: localCategory?.tagline ?? category.tagline,
          workouts: category.workouts.map((workout) => {
            const local = zh.workouts?.[`${workout.categoryId}:${workout.id}`];
            return {
              ...workout,
              name: local?.name ?? workout.name,
              description: local?.description ?? workout.description,
              categoryName: localCategory?.name ?? workout.categoryName
            };
          })
        };
      })
    };
  } catch {
    return manifest;
  }
}

export async function loadWorkoutDetail(url: string): Promise<WorkoutDetail> {
  const response = await fetch(withBase(url));
  if (!response.ok) throw new Error(`Failed to load workout file: HTTP ${response.status}`);
  const detail = (await response.json()) as WorkoutDetail;
  const match = /\/workouts\/zwift\/data\/(\d+)\/(\d+)\.json/.exec(url);
  if (!match) return detail;
  const zh = await loadZwiftZh();
  const local = zh?.workouts?.[`${match[1]}:${match[2]}`];
  if (!local) return detail;
  return {
    ...detail,
    Name: local.name ?? detail.Name,
    Description: local.description ?? detail.Description
  };
}

/** Convert MyWhoosh workout steps into an absolute-time timeline. */
export function buildTimeline(detail: WorkoutDetail): TimelineStep[] {
  let cursor = 0;
  return (detail.WorkoutStepsArray ?? []).map((step, index) => {
    const durationSec = Math.max(0, Number(step.Time) || 0);
    const ramp = Number(step.EndPower) > 0 && Number(step.EndPower) !== Number(step.StartPower);
    const startPower = ramp ? Number(step.StartPower) || 0 : Number(step.Power) || 0;
    const endPower = ramp ? Number(step.EndPower) || 0 : startPower;
    const messages = (step.WorkoutMessage ?? []).map((m) => ({
      atSec: cursor + (Number(m.Time) || 0),
      text: m.Message ?? ''
    }));
    const result: TimelineStep = {
      id: Number(step.ID) || index + 1,
      index,
      startSec: cursor,
      endSec: cursor + durationSec,
      durationSec,
      stepType: step.StepType,
      startPower,
      endPower,
      messages
    };
    cursor += durationSec;
    return result;
  });
}

export function formatDuration(seconds: number): string {
  const mins = Math.round(seconds / 60);
  if (isZh()) {
    if (mins < 60) return `${mins} 分钟`;
    return `${Math.floor(mins / 60)} 小时 ${mins % 60} 分`;
  }
  if (mins < 60) return `${mins} min`;
  const hours = Math.floor(mins / 60);
  return mins % 60 === 0 ? `${hours} h` : `${hours} h ${mins % 60} min`;
}

export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = h ? String(m).padStart(2, '0') : String(m);
  return `${h ? `${h}:` : ''}${mm}:${String(sec).padStart(2, '0')}`;
}

export function stepTypeLabel(type: string): string {
  const zh: Record<string, string> = {
    E_WarmUp: '热身',
    E_Cooldown: '放松',
    E_Recovery: '恢复',
    E_Interval: '间歇',
    E_Normal: '训练',
    E_FreeRide: '自由骑行'
  };
  const en: Record<string, string> = {
    E_WarmUp: 'Warm-up',
    E_Cooldown: 'Cool-down',
    E_Recovery: 'Recovery',
    E_Interval: 'Intervals',
    E_Normal: 'Steady',
    E_FreeRide: 'Free ride'
  };
  return (isZh() ? zh[type] : en[type]) ?? type.replace(/^E_/, '');
}
