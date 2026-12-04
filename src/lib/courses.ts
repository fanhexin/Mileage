import { withBase } from './paths';
export interface TtsMessage {
  atSec: number;
  text: string;
}

export interface WorkoutSummary {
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
  stressPoint: number;
  mode: string;
  environment: string;
  ergMode: string;
  displayType: string;
  stepCount: number;
  tts: TtsMessage[];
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

export function workoutKey(workout: Pick<WorkoutSummary, 'categoryId' | 'id'>): string {
  return `${workout.categoryId}:${workout.id}`;
}

export function loadFavorites(): Set<string> {
  try {
    const raw = localStorage.getItem(FAVORITES_STORAGE_KEY);
    const values = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(values) ? values.filter((v): v is string => typeof v === 'string') : []);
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

export async function loadCourseManifest(): Promise<CourseManifest> {
  const response = await fetch(withBase('/workouts/manifest.json'));
  if (!response.ok) throw new Error(`课程清单加载失败：HTTP ${response.status}`);
  return (await response.json()) as CourseManifest;
}

export async function loadWorkoutDetail(url: string): Promise<WorkoutDetail> {
  const response = await fetch(withBase(url));
  if (!response.ok) throw new Error(`课程 JSON 加载失败：HTTP ${response.status}`);
  return (await response.json()) as WorkoutDetail;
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
  if (mins < 60) return `${mins} 分钟`;
  return `${Math.floor(mins / 60)} 小时 ${mins % 60} 分`;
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
  const map: Record<string, string> = {
    E_WarmUp: '热身',
    E_Cooldown: '放松',
    E_Recovery: '恢复',
    E_Interval: '间歇',
    E_Normal: '训练',
    E_FreeRide: '自由骑行'
  };
  return map[type] ?? type.replace(/^E_/, '');
}
