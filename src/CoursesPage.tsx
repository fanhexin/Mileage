import { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  ChevronDown,
  LayoutGrid,
  Loader2,
  Menu,
  Minus,
  Plus,
  ChevronRight,
  ListTree,
  Search,
  Star,
  X
} from 'lucide-react';
import PowerChart from '@/components/PowerChart';
import TrainerConnectDialog from '@/components/TrainerConnectDialog';
import { cn } from 'cn';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle
} from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger
} from '@/components/ui/sheet';
import {
  buildTimeline,
  COURSE_SOURCES,
  formatClock,
  formatDuration,
  loadCourseIndex,
  loadCoursePlans,
  loadCourseSelection,
  loadPlanFavorites,
  loadSourceManifest,
  planFavoriteKey,
  planLabel,
  saveCourseSelection,
  savePlanFavorites,
  loadWorkoutDetail,
  stepTypeLabel,
  toggleFavoriteKey,
  useFavorites,
  workoutKey
} from './lib/courses';
import type { CourseIndex, CourseManifest, CoursePlans, WorkoutDetail, WorkoutSummary, WorkoutSchedule } from './lib/courses';
import type { DeviceSnapshot } from './lib/types';
import { groupWeeks, scheduledWorkouts, type WorkoutWeekGroup } from './lib/schedule';
import { isZh, tr, useLang } from './lib/i18n';
import { zoneColor } from './lib/zones';

type SortKey = 'name' | 'durationSec' | 'tss' | 'intensityFactor' | 'kj' | 'stepCount' | 'author';
type SortDirection = 'asc' | 'desc';
type ActiveCategory = number | 'all' | 'favorites';

/** Sidebar selection: a source plus one of its categories (or all / global favourites). */
interface ActiveSelection {
  sourceId: string;
  category: ActiveCategory;
  /** When set, list the workouts of this training plan instead of a category. */
  planId?: number;
}

/** Cards rendered per batch; the rest load as the rider scrolls. */
const PAGE_SIZE = 24;

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: 'name', label: '名称' },
  { value: 'tss', label: 'TSS' },
  { value: 'durationSec', label: '训练时长' },
  { value: 'intensityFactor', label: 'IF 强度' },
  { value: 'kj', label: '消耗 kJ' },
  { value: 'stepCount', label: '阶段数' },
  { value: 'author', label: '教练' }
];

function weekLabel(slot?: WorkoutSchedule) {
  if (!slot) return tr('未分周课程');
  if (slot.week === 0) return tr('准备阶段');
  return slot.phase
    ? tr('阶段 {phase} · 第 {week} 周', { phase: slot.phase, week: slot.week })
    : tr('第 {week} 周', { week: slot.week });
}

function scheduledTitle(workout: WorkoutSummary) {
  const day = workout.schedule?.day;
  if (!day) return workout.name;
  return workout.name.replace(/^(?:Day \d+|第[一二三四五六七\s\d]+天)(?: - (?:可选|Optional))?/i, tr('第 {day} 天', { day }));
}

function WorkoutWeek({ group, initiallyOpen, children }: {
  group: WorkoutWeekGroup;
  initiallyOpen: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(initiallyOpen);
  return (
    <section className="space-y-3">
      <h2>
        <Button variant="secondary" aria-expanded={open} onClick={() => setOpen(!open)}
          className="h-auto min-h-14 w-full justify-between gap-2 px-3 py-2 text-left">
          <span className="flex flex-col gap-1">
            <span>{weekLabel(group.schedule)}</span>
            <span className="text-xs font-normal text-muted-foreground">
              {group.workouts.length} {tr('节')} · {formatDuration(group.seconds)} · TSS {Math.round(group.tss)}
            </span>
          </span>
          {open ? <ChevronDown /> : <ChevronRight />}
        </Button>
      </h2>
      {open && (
        <>
          {group.schedule?.skippable && <p className="px-1 text-xs text-muted-foreground">{tr('已有训练基础可跳过本周')}</p>}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{children}</div>
        </>
      )}
    </section>
  );
}

const WorkoutCard = memo(function WorkoutCard({
  workout,
  isFavorite,
  onOpen,
  onToggleFavorite
}: {
  workout: WorkoutSummary;
  isFavorite: boolean;
  onOpen: (w: WorkoutSummary) => void;
  onToggleFavorite: (w: WorkoutSummary) => void;
}) {
  // Memoized card: subscribe so localized labels refresh when the language changes.
  useLang();
  return (
    <Card
      size="sm"
      className="cursor-pointer gap-2 p-3 transition-colors hover:bg-accent/60"
      role="button"
      tabIndex={0}
      onClick={() => onOpen(workout)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen(workout);
        }
      }}
    >
      <CardHeader className="flex flex-row items-start justify-between gap-2 p-0">
        <div className="min-w-0">
          <CardTitle className="line-clamp-2 text-sm leading-snug">{scheduledTitle(workout)}</CardTitle>
          <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
            {workout.description || tr('暂无课程描述')}
          </p>
        </div>
        <Button
          size="icon-sm"
          variant="ghost"
          className="-mt-1 -mr-1 shrink-0"
          aria-label={isFavorite ? tr('取消收藏 {name}', { name: workout.name }) : tr('收藏 {name}', { name: workout.name })}
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite(workout);
          }}
        >
          <Star className={isFavorite ? 'fill-current text-yellow-400' : ''} />
        </Button>
      </CardHeader>
      <CardContent className="space-y-2 p-0">
        <PowerChart points={workout.powerCurve} height={56} strokeWidth={1.5} />
        <div className="flex flex-wrap gap-1.5 text-[11px]">
          {workout.schedule?.day && !/^(Day \d+|第.+天)/i.test(workout.name) && (
            <Badge variant="outline">{tr('第 {day} 天', { day: workout.schedule.day })}</Badge>
          )}
          {workout.schedule?.optional && <Badge>{tr('可选')}</Badge>}
          <Badge variant="secondary">{formatDuration(workout.durationSec)}</Badge>
          <Badge variant="outline">TSS {Math.round(workout.tss)}</Badge>
          <Badge variant="outline">IF {workout.intensityFactor.toFixed(2)}</Badge>
        </div>
        <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
          <span className="truncate">{workout.author || 'MyWhoosh'}</span>
          <span className="shrink-0">{tr('{count} 阶段', { count: workout.stepCount })}</span>
        </div>
      </CardContent>
    </Card>
  );
});

export default function CoursesPage({
  ftp,
  profileAction,
  onFtpChange,
  trainer,
  trainerBusy,
  heartRate,
  heartRateBusy,
  onConnectTrainer,
  onDisconnectTrainer,
  onConnectHeartRate,
  onDisconnectHeartRate,
  onStartTraining
}: {
  ftp: number;
  profileAction: ReactNode;
  onFtpChange: (ftp: number) => void;
  trainer: DeviceSnapshot | null;
  trainerBusy: boolean;
  heartRate: DeviceSnapshot | null;
  heartRateBusy: boolean;
  onConnectTrainer: () => void;
  onDisconnectTrainer: () => void;
  onConnectHeartRate: () => void;
  onDisconnectHeartRate: () => void;
  onStartTraining: (workout: WorkoutSummary, detail: WorkoutDetail) => void;
}) {
  const [initialSelection] = useState<ActiveSelection>(
    () => loadCourseSelection() ?? { sourceId: 'zwift', category: 'all' }
  );
  const [courseIndex, setCourseIndex] = useState<CourseIndex | null>(null);
  const [manifests, setManifests] = useState<Record<string, CourseManifest | null>>({});
  const [plans, setPlans] = useState<CoursePlans | null>(null);
  const [plansLoading, setPlansLoading] = useState(false);
  const [expandedPlans, setExpandedPlans] = useState<Record<string, boolean>>({});
  const [loadingSources, setLoadingSources] = useState<Record<string, boolean>>(
    () => ({ [initialSelection.sourceId]: true })
  );
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [active, setActive] = useState<ActiveSelection>(initialSelection);
  const [sortKey, setSortKey] = useState<SortKey>('name');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');
  const favorites = useFavorites();
  const [planFavorites, setPlanFavorites] = useState<Set<string>>(() => loadPlanFavorites());
  const [planDescriptionOpen, setPlanDescriptionOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  // Open the restored source in the sidebar; other sources start collapsed.
  const [expandedSources, setExpandedSources] = useState<Record<string, boolean>>(
    () => ({ [initialSelection.sourceId]: true })
  );
  const [sortSheetOpen, setSortSheetOpen] = useState(false);
  const lang = useLang();
  const [pageSize, setPageSize] = useState(PAGE_SIZE);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const categoryListRef = useRef<HTMLDivElement | null>(null);
  const activeCategoryItemRef = useRef<HTMLButtonElement | null>(null);
  const [trainerDialogOpen, setTrainerDialogOpen] = useState(false);
  const [selected, setSelected] = useState<WorkoutSummary | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detail, setDetail] = useState<WorkoutDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [descriptionOpen, setDescriptionOpen] = useState(false);
  const [ftpDraft, setFtpDraft] = useState<string | null>(null);
  const stageScrollRef = useRef<HTMLDivElement | null>(null);
  const stageTrackRef = useRef<HTMLDivElement | null>(null);
  const stageThumbRef = useRef<HTMLDivElement | null>(null);
  const isFavorite = !!selected && favorites.has(workoutKey(selected));
  const description = detail?.Description || selected?.description || '';
  const descriptionLong = description.length > 140;
  const metaItems = selected
    ? [
        selected.schedule ? weekLabel(selected.schedule) : null,
        selected.categoryName ? tr(selected.categoryName) : null,
        selected.author || null
      ].filter((item): item is string => !!item)
    : [];
  useEffect(() => {
    const scroll = stageScrollRef.current;
    const track = stageTrackRef.current;
    const thumb = stageThumbRef.current;
    if (!scroll || !track || !thumb) return;

    let frame = 0;
    const update = () => {
      const { scrollTop, scrollHeight, clientHeight } = scroll;
      const scrollable = scrollHeight > clientHeight + 1;
      track.style.opacity = scrollable ? '1' : '0';
      if (!scrollable) return;
      const thumbHeight = Math.max(20, Math.round(clientHeight * (clientHeight / scrollHeight)));
      const maxScroll = scrollHeight - clientHeight;
      const top = maxScroll > 0 ? Math.round((scrollTop / maxScroll) * (clientHeight - thumbHeight)) : 0;
      thumb.style.height = `${thumbHeight}px`;
      thumb.style.transform = `translateY(${top}px)`;
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    };

    update();
    scroll.addEventListener('scroll', schedule, { passive: true });
    const observer = new ResizeObserver(schedule);
    observer.observe(scroll);
    window.addEventListener('resize', schedule);
    return () => {
      cancelAnimationFrame(frame);
      scroll.removeEventListener('scroll', schedule);
      observer.disconnect();
      window.removeEventListener('resize', schedule);
    };
  }, [detail, descriptionOpen, lang]);

  const detailCurve = useMemo(() => {
    if (!detail) return [];
    const points: [number, number][] = [];
    for (const step of buildTimeline(detail)) {
      points.push([step.startSec, step.startPower * 100]);
      points.push([step.endSec, step.endPower * 100]);
    }
    return points;
  }, [detail]);

  const loadSource = useCallback(async (sourceId: string) => {
    setLoadingSources((prev) => ({ ...prev, [sourceId]: true }));
    try {
      const data = await loadSourceManifest(sourceId);
      setManifests((prev) => ({ ...prev, [sourceId]: data }));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoadingSources((prev) => ({ ...prev, [sourceId]: false }));
    }
  }, []);

  const ensurePlans = useCallback(async () => {
    if (plans || plansLoading) return;
    setPlansLoading(true);
    try {
      setPlans(await loadCoursePlans());
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setPlansLoading(false);
    }
  }, [plans, plansLoading]);

  useEffect(() => {
    if (active.planId !== undefined) void ensurePlans();
  }, [active.planId, ensurePlans]);

  useEffect(() => {
    loadCourseIndex()
      .then(setCourseIndex)
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
    void loadSource(initialSelection.sourceId);
  }, [loadSource, initialSelection.sourceId]);

  useEffect(() => {
    saveCourseSelection(active);
  }, [active]);

  // Drop a restored plan/category that no longer exists in the course index.
  const validatedSelectionRef = useRef(false);
  useEffect(() => {
    if (!courseIndex || validatedSelectionRef.current) return;
    validatedSelectionRef.current = true;
    const source = courseIndex.sources.find((item) => item.id === active.sourceId);
    if (!source) {
      setActive({ sourceId: 'zwift', category: 'all' });
      return;
    }
    if (active.planId !== undefined) {
      if (!source.plans?.some((plan) => plan.id === active.planId)) {
        setActive({ sourceId: active.sourceId, category: 'all' });
      }
      return;
    }
    if (
      active.category !== 'all'
      && active.category !== 'favorites'
      && !source.categories.some((category) => category.id === active.category)
    ) {
      setActive({ sourceId: active.sourceId, category: 'all' });
    }
  }, [courseIndex, active]);

  // Drop a restored plan that disappeared from the plans payload.
  useEffect(() => {
    if (active.planId === undefined || !plans) return;
    if (!plans.sources[active.sourceId]?.some((plan) => plan.id === active.planId)) {
      setActive({ sourceId: active.sourceId, category: 'all' });
    }
  }, [active.planId, active.sourceId, plans]);

  // Keep the active plan's group expanded so its highlight can be located.
  useEffect(() => {
    if (!sidebarOpen || active.planId === undefined) return;
    setExpandedPlans((prev) => (prev[active.sourceId] ? prev : { ...prev, [active.sourceId]: true }));
  }, [sidebarOpen, active.planId, active.sourceId]);

  // Only auto-scroll once per sheet opening; later re-renders caused by the
  // rider expanding/collapsing plan groups must not yank the list back.
  const pendingCategoryScrollRef = useRef(false);
  useEffect(() => {
    pendingCategoryScrollRef.current = sidebarOpen;
  }, [sidebarOpen]);

  // When the category sheet opens, center the current selection when possible
  // (scrollTop is clamped at both ends, so edge items still stay visible).
  useEffect(() => {
    if (!sidebarOpen || !pendingCategoryScrollRef.current) return;
    const frame = requestAnimationFrame(() => {
      const container = categoryListRef.current;
      const item = activeCategoryItemRef.current;
      if (!container || !item) return;
      const containerRect = container.getBoundingClientRect();
      const itemRect = item.getBoundingClientRect();
      const itemCenter = itemRect.top - containerRect.top + itemRect.height / 2 + container.scrollTop;
      const target = itemCenter - container.clientHeight / 2;
      const maxScroll = Math.max(0, container.scrollHeight - container.clientHeight);
      container.scrollTop = Math.min(Math.max(target, 0), maxScroll);
      pendingCategoryScrollRef.current = false;
    });
    return () => cancelAnimationFrame(frame);
  }, [
    sidebarOpen,
    active.sourceId,
    active.category,
    active.planId,
    courseIndex,
    expandedPlans,
    expandedSources
  ]);

  // Libraries other than Zwift load the first time they are opened.
  useEffect(() => {
    const needed = active.category === 'favorites' ? COURSE_SOURCES.map((source) => source.id) : [active.sourceId];
    for (const sourceId of needed) {
      if (!manifests[sourceId] && !loadingSources[sourceId]) void loadSource(sourceId);
    }
  }, [active, manifests, loadingSources, loadSource]);

  useEffect(() => { savePlanFavorites(planFavorites); }, [planFavorites]);
  useEffect(() => { setPlanDescriptionOpen(false); }, [active.planId]);

  const activeManifest = manifests[active.sourceId] ?? null;
  const loadedManifests = useMemo(
    () => COURSE_SOURCES.map((source) => manifests[source.id]).filter((m): m is CourseManifest => !!m),
    [manifests]
  );

  const sourceName = COURSE_SOURCES.find((source) => source.id === active.sourceId)?.name ?? active.sourceId;

  const activePlan = active.planId === undefined ? null : plans?.sources[active.sourceId]?.find((plan) => plan.id === active.planId) ?? null;
  const activePlanSummary = active.planId === undefined
    ? null
    : courseIndex?.sources.find((source) => source.id === active.sourceId)?.plans?.find((plan) => plan.id === active.planId) ?? null;

  const favoriteWorkouts = useMemo(
    () => loadedManifests.flatMap((m) => m.categories.flatMap((c) => c.workouts)).filter((w) => favorites.has(workoutKey(w))),
    [loadedManifests, favorites]
  );

  // Lowercased search text per workout, computed once per manifest load.
  const searchIndex = useMemo(() => {
    const index = new Map<string, string>();
    for (const manifest of loadedManifests) {
      for (const category of manifest.categories) {
        for (const workout of category.workouts) {
          index.set(
            workoutKey(workout),
            [workout.name, workout.description, workout.author, workout.categoryName].join(' ').toLowerCase()
          );
        }
      }
    }
    return index;
  }, [loadedManifests]);

  const scheduled = useMemo(() => activeManifest
    ? scheduledWorkouts(activeManifest, typeof active.category === 'number' ? active.category : undefined, activePlan)
    : null, [activeManifest, active.category, activePlan]);
  const weekly = scheduled?.some((w) => w.schedule) ?? false;

  const filteredWorkouts = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    const factor = sortDirection === 'asc' ? 1 : -1;
    const nameCompare = (a: WorkoutSummary, b: WorkoutSummary) =>
      a.name.localeCompare(b.name, 'en', { numeric: true, sensitivity: 'base' });

    const matches = (workout: WorkoutSummary) => {
      if (active.category === 'favorites' && !favorites.has(workoutKey(workout))) return false;
      if (!q) return true;
      return (searchIndex.get(workoutKey(workout)) ?? '').includes(q);
    };

    if (scheduled) {
      const weekQuery = q.match(/^(?:week\s*(\d+)|第\s*(\d+)\s*周)$/);
      if (weekQuery) return scheduled.filter((w) => w.schedule?.week === Number(weekQuery[1] ?? weekQuery[2]));
      return scheduled.filter((w) => matches(w) || (w.schedule && [
        weekLabel(w.schedule), `Week ${w.schedule.week}`, `第${w.schedule.week}周`,
        w.schedule.day ? `Day ${w.schedule.day} 第${w.schedule.day}天 第 ${w.schedule.day} 天` : '',
        w.schedule.optional ? '可选 Optional' : ''
      ].join(' ').toLowerCase().includes(q)));
    }
    if (active.planId !== undefined) return [];
    const list: WorkoutSummary[] = [];
    if (active.category === 'favorites') {
      for (const manifest of loadedManifests) {
        for (const category of manifest.categories) {
          for (const workout of category.workouts) if (matches(workout)) list.push(workout);
        }
      }
    } else if (activeManifest) {
      for (const category of activeManifest.categories) {
        if (active.category !== 'all' && category.id !== active.category) continue;
        for (const workout of category.workouts) {
          if (matches(workout)) list.push(workout);
        }
      }
    }

    return list.sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'name' || sortKey === 'author') {
        const av = sortKey === 'name' ? a.name : a.author ?? '';
        const bv = sortKey === 'name' ? b.name : b.author ?? '';
        cmp = av.localeCompare(bv, 'en', { numeric: true, sensitivity: 'base' });
      } else {
        cmp = a[sortKey] - b[sortKey];
      }
      return (cmp || nameCompare(a, b)) * factor;
    });
  }, [activeManifest, loadedManifests, active, scheduled, deferredQuery, favorites, sortKey, sortDirection, searchIndex]);

  const activeLoading = (!!loadingSources[active.sourceId] && !activeManifest)
    || (active.planId !== undefined && !activePlan);
  const filteredCount = filteredWorkouts.length;
  const visibleWorkouts = filteredWorkouts.slice(0, pageSize);
  const hasMore = !weekly && pageSize < filteredCount;
  const weeks = useMemo(() => weekly ? groupWeeks(filteredWorkouts) : [], [weekly, filteredWorkouts]);

  // Reset paging whenever the result set changes.
  useEffect(() => {
    setPageSize(PAGE_SIZE);
  }, [active, deferredQuery, sortKey, sortDirection]);

  // Load the next batch when the sentinel approaches the viewport.
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasMore) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setPageSize((size) => Math.min(size + PAGE_SIZE, filteredCount));
        }
      },
      { rootMargin: '600px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, filteredCount]);


  const togglePlanFavorite = useCallback((sourceId: string, planId: number) => {
    setPlanFavorites((prev) => {
      const next = new Set(prev);
      const key = planFavoriteKey(sourceId, planId);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  const favoritePlans = useMemo(() => {
    if (!courseIndex) return [];
    const out: { sourceId: string; id: number; name: string; nameZh?: string; count: number }[] = [];
    for (const source of courseIndex.sources) {
      for (const plan of source.plans ?? []) {
        if (planFavorites.has(planFavoriteKey(source.id, plan.id))) {
          out.push({ sourceId: source.id, id: plan.id, name: plan.name, nameZh: plan.nameZh, count: plan.count });
        }
      }
    }
    return out;
  }, [courseIndex, planFavorites]);

  const toggleFavorite = useCallback((workout: WorkoutSummary) => {
    toggleFavoriteKey(workoutKey(workout));
  }, []);

  const openWorkout = useCallback(async (workout: WorkoutSummary) => {
    setSelected(workout);
    setDetailOpen(true);
    setDescriptionOpen(false);
    setDetail(null);
    setDetailLoading(true);
    try {
      setDetail(await loadWorkoutDetail(workout.detailUrl));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setDetailLoading(false);
    }
  }, []);

  const prevLangRef = useRef(lang);

  // Localized names live in the manifests, plans and workout files, so refetch
  // them whenever the UI language is switched.
  useEffect(() => {
    if (prevLangRef.current === lang) return;
    prevLangRef.current = lang;
    setManifests({});
    const wantsPlans = active.planId !== undefined || Object.values(expandedPlans).some(Boolean);
    setPlans(null);
    if (wantsPlans) {
      setPlansLoading(true);
      loadCoursePlans()
        .then(setPlans)
        .catch((e) => setError(e instanceof Error ? e.message : String(e)))
        .finally(() => setPlansLoading(false));
    }
    if (selected && detailOpen) void openWorkout(selected);
  }, [lang, active.planId, expandedPlans, selected, detailOpen, openWorkout]);

  const clampFtp = (value: number) => Math.max(50, Math.min(600, Math.round(value)));
  const adjustFtp = (delta: number) => {
    setFtpDraft(null);
    onFtpChange(clampFtp(ftp + delta));
  };
  const commitFtpDraft = () => {
    if (ftpDraft === null) return;
    const parsed = Number(ftpDraft);
    if (ftpDraft.trim() !== '' && Number.isFinite(parsed)) onFtpChange(clampFtp(parsed));
    setFtpDraft(null);
  };

  const selectCategory = (sourceId: string, category: ActiveCategory) => {
    setActive({ sourceId, category });
    setExpandedSources((prev) => ({ ...prev, [sourceId]: true }));
    setSidebarOpen(false);
  };

  const selectPlan = (sourceId: string, planId: number) => {
    setActive({ sourceId, category: 'all', planId });
    setExpandedSources((prev) => ({ ...prev, [sourceId]: true }));
    setExpandedPlans((prev) => ({ ...prev, [sourceId]: true }));
    setSidebarOpen(false);
    void ensurePlans();
  };

  const toggleSource = (sourceId: string) => {
    setExpandedSources((prev) => ({ ...prev, [sourceId]: !prev[sourceId] }));
  };

  // Sidebar labels come from the tiny index; zh names are pre-baked, en uses tr().
  const categoryLabel = (category: { name: string; nameZh?: string }) =>
    isZh() ? (category.nameZh || tr(category.name)) : tr(category.name);

  const planDisplayName = (plan: { name: string; nameZh?: string }) =>
    isZh() ? (plan.nameZh || planLabel(plan.name)) : plan.name;

  const sourceCategoryCount = (sourceId: string) => {
    const fromManifest = manifests[sourceId]?.categories.reduce((n, c) => n + c.workouts.length, 0);
    if (fromManifest !== undefined) return fromManifest;
    const fromIndex = courseIndex?.sources.find((source) => source.id === sourceId)?.categories.reduce((n, c) => n + c.count, 0);
    return fromIndex;
  };

  const currentCategoryLabel =
    activePlanSummary ? `${tr(sourceName)} · ${planDisplayName(activePlanSummary)}`
    : active.category === 'favorites' ? tr('收藏夹 · {count}', { count: favoriteWorkouts.length + favoritePlans.length })
      : active.category === 'all' ? `${tr(sourceName)} · ${tr('全部课程')}`
        : `${tr(sourceName)} · ${tr(activeManifest?.categories.find((c) => c.id === active.category)?.name ?? '分类')}`;

  const renderWorkout = (workout: WorkoutSummary, index: number) => (
    <WorkoutCard
      key={`${workoutKey(workout)}:${index}`}
      workout={workout}
      isFavorite={favorites.has(workoutKey(workout))}
      onOpen={openWorkout}
      onToggleFavorite={toggleFavorite}
    />
  );

  const sortLabel = tr(SORT_OPTIONS.find((o) => o.value === sortKey)?.label ?? '名称');
  const weekCount = weeks.filter((group) => group.schedule?.week).length;
  const resultSummary = !weekly
    ? active.planId !== undefined
      ? tr('{count} 节 · 计划顺序', { count: filteredCount })
      : tr('{count} 节 · {sort}', { count: filteredCount, sort: sortLabel })
    : deferredQuery.trim()
      ? tr('匹配 {count} 节', { count: filteredCount })
      : tr(weekCount === 1 ? '1 周 · {count} 节 · {time}' : '{weeks} 周 · {count} 节 · {time}', {
          weeks: weekCount,
          count: filteredCount,
          time: formatDuration(weeks.reduce((sum, group) => sum + group.seconds, 0))
        });
  const canStartWorkout = !!detail && !trainerBusy;
  const startWorkout = () => {
    if (!selected || !detail || trainerBusy) return;
    if (!trainer?.connected) {
      setTrainerDialogOpen(true);
      return;
    }
    setTrainerDialogOpen(false);
    onStartTraining(selected, detail);
  };

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-3 py-4 sm:px-6 sm:py-6">
      <header className="flex items-center justify-between gap-2">
        <h1 className="min-w-0 truncate text-2xl font-semibold tracking-tight sm:text-3xl">{currentCategoryLabel}</h1>
        <div className="flex shrink-0 items-center gap-2">
          {active.planId !== undefined && activePlanSummary && (
            <Button
              size="icon-sm"
              variant="ghost"
              aria-pressed={planFavorites.has(planFavoriteKey(active.sourceId, activePlanSummary.id))}
              aria-label={planFavorites.has(planFavoriteKey(active.sourceId, activePlanSummary.id)) ? tr('取消收藏') : tr('收藏')}
              onClick={() => togglePlanFavorite(active.sourceId, activePlanSummary.id)}
            >
              <Star className={planFavorites.has(planFavoriteKey(active.sourceId, activePlanSummary.id)) ? 'fill-current text-yellow-400' : ''} />
            </Button>
          )}
          {profileAction}
        </div>
      </header>

      {activePlan?.description && (
        <Card className="gap-2 p-3">
          <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{tr('计划说明')}</p>
          <p className={`whitespace-pre-line text-xs leading-relaxed text-muted-foreground ${planDescriptionOpen ? '' : 'line-clamp-4'}`}>
            {activePlan.description}
          </p>
          {activePlan.description.length > 140 && (
            <Button size="xs" variant="ghost" className="self-start px-0 text-muted-foreground" onClick={() => setPlanDescriptionOpen((open) => !open)}>
              {planDescriptionOpen ? tr('收起') : tr('展开')}
            </Button>
          )}
        </Card>
      )}

      <div className="sticky top-0 z-20 -mx-3 space-y-2 bg-background px-3 py-2 sm:-mx-6 sm:px-6">
        <div className="flex gap-2">
          <Sheet open={sidebarOpen} onOpenChange={setSidebarOpen}>
            <SheetTrigger asChild>
              <Button variant="outline" className="shrink-0 gap-1.5 px-2.5 sm:px-3" aria-label={tr('打开分类侧边栏')}>
                <Menu />
                <span className="hidden text-xs sm:inline sm:text-sm">{tr('分类')}</span>
                <ChevronDown className="hidden size-3.5 shrink-0 text-muted-foreground sm:block" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-[86%] p-0 sm:max-w-xs">
              <SheetHeader className="border-b p-4 pr-12">
                <SheetTitle>{tr('课程分类')}</SheetTitle>
              </SheetHeader>
              <div ref={categoryListRef} className="flex-1 overflow-y-auto p-3">
                <Button
                  ref={active.category === 'favorites' ? activeCategoryItemRef : undefined}
                  variant="ghost"
                  className={cn(
                    'h-9 w-full justify-start gap-2 px-2 text-sm font-medium',
                    active.category === 'favorites' ? 'bg-muted text-foreground' : 'text-foreground/90'
                  )}
                  onClick={() => selectCategory(active.sourceId, 'favorites')}
                >
                  <Star className="size-4 text-muted-foreground" />
                  {tr('收藏夹')}
                  <span className="ml-auto text-[11px] tabular-nums text-muted-foreground">
                    {favoriteWorkouts.length + favoritePlans.length}
                  </span>
                </Button>

                <div className="mt-3 space-y-1">
                  {(courseIndex?.sources ?? COURSE_SOURCES.map((source) => ({ ...source, categories: [] }))).map((source) => {
                    const indexSource = courseIndex?.sources.find((item) => item.id === source.id);
                    const isActiveSource = active.sourceId === source.id;
                    const sourceOpen = !!expandedSources[source.id];
                    const total = sourceCategoryCount(source.id);
                    return (
                      <div key={source.id}>
                        <button
                          type="button"
                          onClick={() => toggleSource(source.id)}
                          aria-expanded={sourceOpen}
                          className={cn(
                            'flex w-full items-center gap-2 rounded-lg px-2 py-2 text-sm font-semibold transition-colors',
                            isActiveSource ? 'bg-muted text-foreground' : 'text-foreground/90 hover:bg-muted/50'
                          )}
                        >
                          <ChevronRight
                            className={cn(
                              'size-4 shrink-0 text-muted-foreground transition-transform',
                              sourceOpen && 'rotate-90'
                            )}
                          />
                          <span className="truncate">{tr(source.name)}</span>
                          {loadingSources[source.id] && <Loader2 className="size-3.5 shrink-0 animate-spin text-muted-foreground" />}
                          <span className="ml-auto shrink-0 text-[11px] font-normal tabular-nums text-muted-foreground">
                            {total ?? '—'}
                          </span>
                        </button>

                        {sourceOpen && (
                          <div className="mt-0.5 ml-4 space-y-0.5 border-l border-border pl-1.5">
                            {(indexSource?.plans?.length ?? 0) > 0 && (
                              <>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className={cn(
                                    'h-9 w-full justify-start gap-2 px-2 text-[13px] font-medium',
                                    expandedPlans[source.id] ? 'text-foreground' : 'text-muted-foreground'
                                  )}
                                  aria-expanded={!!expandedPlans[source.id]}
                                  onClick={() => {
                                    setExpandedPlans((prev) => ({ ...prev, [source.id]: !prev[source.id] }));
                                    if (!plans) void ensurePlans();
                                  }}
                                >
                                  <ListTree className="size-3.5" />{tr('训练计划')}
                                  <span className="ml-auto text-[11px] font-normal tabular-nums text-muted-foreground">
                                    {indexSource?.plans?.length ?? 0}
                                  </span>
                                  <ChevronRight
                                    className={cn('size-3.5 shrink-0 transition-transform', expandedPlans[source.id] && 'rotate-90')}
                                  />
                                </Button>
                                {expandedPlans[source.id] && indexSource?.plans?.map((plan) => {
                                  const favorited = planFavorites.has(planFavoriteKey(source.id, plan.id));
                                  const planActive = active.sourceId === source.id && active.planId === plan.id;
                                  return (
                                    <div key={plan.id} className="flex items-center gap-1">
                                      <Button
                                        ref={planActive ? activeCategoryItemRef : undefined}
                                        variant="ghost"
                                        size="sm"
                                        className={cn(
                                          'h-9 min-w-0 flex-1 justify-start pl-5 text-[13px] font-normal',
                                          planActive ? 'bg-muted font-medium text-foreground' : 'text-muted-foreground'
                                        )}
                                        onClick={() => selectPlan(source.id, plan.id)}
                                      >
                                        <span className="truncate">{planDisplayName(plan)}</span>
                                        <span className="ml-auto shrink-0 text-[11px] tabular-nums text-muted-foreground">{plan.count}</span>
                                      </Button>
                                      <Button
                                        size="icon-sm"
                                        variant="ghost"
                                        className="h-9 w-8 shrink-0"
                                        aria-pressed={favorited}
                                        aria-label={favorited ? tr('取消收藏') : tr('收藏')}
                                        onClick={() => togglePlanFavorite(source.id, plan.id)}
                                      >
                                        <Star className={favorited ? 'size-3.5 fill-current text-yellow-400' : 'size-3.5 text-muted-foreground'} />
                                      </Button>
                                    </div>
                                  );
                                })}
                              </>
                            )}

                            <Button
                              ref={isActiveSource && active.planId === undefined && active.category === 'all' ? activeCategoryItemRef : undefined}
                              variant="ghost"
                              size="sm"
                              className={cn(
                                'h-9 w-full justify-start gap-2 px-2 text-[13px]',
                                isActiveSource && active.planId === undefined && active.category === 'all'
                                  ? 'bg-muted font-medium text-foreground'
                                  : 'font-normal text-muted-foreground'
                              )}
                              onClick={() => selectCategory(source.id, 'all')}
                            >
                              <LayoutGrid className="size-3.5" />{tr('全部课程')}
                              <span className="ml-auto text-[11px] tabular-nums text-muted-foreground">{total ?? '—'}</span>
                            </Button>

                            {indexSource?.categories.map((category) => {
                              const categoryActive = isActiveSource && active.planId === undefined && active.category === category.id;
                              return (
                                <Button
                                  key={category.id}
                                  ref={categoryActive ? activeCategoryItemRef : undefined}
                                  variant="ghost"
                                  size="sm"
                                  className={cn(
                                    'h-9 w-full justify-start px-2 text-[13px]',
                                    categoryActive ? 'bg-muted font-medium text-foreground' : 'font-normal text-muted-foreground'
                                  )}
                                  onClick={() => selectCategory(source.id, category.id)}
                                >
                                  <span className="truncate">{categoryLabel(category)}</span>
                                  <span className="ml-auto shrink-0 text-[11px] tabular-nums text-muted-foreground">{category.count}</span>
                                </Button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </SheetContent>
          </Sheet>

          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={tr('搜索课程…')}
              className="pl-9 pr-8"
              aria-label={tr('搜索课程')}
            />
            {query && (
              <Button
                size="icon-xs"
                variant="ghost"
                className="absolute right-1 top-1/2 -translate-y-1/2"
                onClick={() => setQuery('')}
                aria-label={tr('清除搜索')}
              >
                <X />
              </Button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {active.planId === undefined && !weekly && (
          <>
          <Sheet open={sortSheetOpen} onOpenChange={setSortSheetOpen}>
            <SheetTrigger asChild>
              <Button variant="outline" size="sm" className="min-w-0 flex-1 justify-between sm:w-40 sm:flex-none">
                <span className="truncate">{sortLabel}</span>
                <ArrowUpDown className="size-3.5 text-muted-foreground" />
              </Button>
            </SheetTrigger>
            <SheetContent side="bottom" className="gap-0 rounded-t-xl p-0">
              <SheetHeader className="border-b p-4 pr-12">
                <SheetTitle>{tr('排序字段')}</SheetTitle>
                <SheetDescription>{tr('选择用于课程排序的字段。')}</SheetDescription>
              </SheetHeader>
              <div className="max-h-[60vh] space-y-1 overflow-y-auto p-3">
                {SORT_OPTIONS.map((option) => (
                  <Button
                    key={option.value}
                    variant={sortKey === option.value ? 'secondary' : 'ghost'}
                    className="w-full justify-start"
                    onClick={() => { setSortKey(option.value); setSortSheetOpen(false); }}
                  >
                    {tr(option.label)}
                    {sortKey === option.value && <Check className="ml-auto size-4" />}
                  </Button>
                ))}
              </div>
            </SheetContent>
          </Sheet>
          <Button
            size="icon-sm"
            variant="outline"
            className="shrink-0"
            onClick={() => setSortDirection((direction) => (direction === 'asc' ? 'desc' : 'asc'))}
            aria-label={sortDirection === 'asc' ? tr('升序') : tr('倒序')}
            title={sortDirection === 'asc' ? tr('升序') : tr('倒序')}
          >
            {sortDirection === 'asc' ? <ArrowUp /> : <ArrowDown />}
          </Button>
          </>
          )}
          <span className="ml-auto whitespace-nowrap text-[11px] text-muted-foreground">
            {resultSummary}
          </span>
        </div>
      </div>

      {activeLoading && (
        <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
          <Loader2 className="animate-spin" />{tr('正在加载课程清单…')}
        </div>
      )}
      {error && <p className="text-sm text-destructive">{error}</p>}

      {!activeLoading && !error && (
        <>
          {active.category === 'favorites' && favoritePlans.length > 0 && (
            <Card className="gap-2 p-3">
              <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{tr('收藏的训练计划')}</p>
              {favoritePlans.map((plan) => (
                <div key={`${plan.sourceId}:${plan.id}`} className="flex items-center gap-1 rounded-md pr-1 transition-colors hover:bg-muted/50">
                  <button
                    type="button"
                    className="group flex min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-left"
                    onClick={() => selectPlan(plan.sourceId, plan.id)}
                  >
                    <ListTree className="size-4 shrink-0 text-muted-foreground" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium group-hover:text-foreground">{planDisplayName(plan)}</span>
                      <span className="block text-[11px] text-muted-foreground">
                        {tr(COURSE_SOURCES.find((source) => source.id === plan.sourceId)?.name ?? plan.sourceId)} · {plan.count} {tr('节')}
                      </span>
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
                  </button>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-pressed
                    aria-label={tr('取消收藏')}
                    onClick={() => togglePlanFavorite(plan.sourceId, plan.id)}
                  >
                    <Star className="fill-current text-yellow-400" />
                  </Button>
                </div>
              ))}
            </Card>
          )}
          {active.category === 'favorites' && favoriteWorkouts.length === 0 && favoritePlans.length === 0 && (
            <Card className="p-8 text-center">
              <Star className="mx-auto size-8 text-muted-foreground" />
              <h2 className="mt-3 text-base font-medium">{tr('收藏夹还是空的')}</h2>
              <p className="mt-1 text-xs text-muted-foreground">{tr('点击课程卡片或训练计划右侧的星标即可收藏。')}</p>
            </Card>
          )}
          {active.category !== 'favorites' && filteredCount === 0 && (
            <Card className="p-8 text-center text-sm text-muted-foreground">{tr('没有匹配的课程，换个关键词试试。')}</Card>
          )}

          {weekly ? weeks.map((group, index) => (
            <WorkoutWeek
              key={`${active.sourceId}:${active.planId ?? active.category}:${group.key}:${deferredQuery}`}
              group={group}
              initiallyOpen={!!deferredQuery.trim() || index === 0}
            >
              {group.workouts.map(renderWorkout)}
            </WorkoutWeek>
          )) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {visibleWorkouts.map(renderWorkout)}
            </div>
          )}

          {hasMore && (
            <div ref={sentinelRef} className="flex justify-center py-4">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPageSize((size) => Math.min(size + PAGE_SIZE, filteredCount))}
              >
                {tr('显示更多（{shown} / {total}）', { shown: visibleWorkouts.length, total: filteredCount })}
              </Button>
            </div>
          )}
        </>
      )}

      <Dialog
        open={detailOpen && !trainerDialogOpen}
        onOpenChange={(open) => { if (!open && !trainerDialogOpen) setDetailOpen(false); }}
      >
        <DialogContent closeClassName="size-9 sm:size-8" className="flex h-[min(80vh,42rem)] flex-col gap-3 overflow-hidden sm:max-w-2xl">
          <DialogHeader className="gap-1.5 px-2">
            {metaItems.length > 0 && (
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 pr-6 text-[11px] text-muted-foreground">
                {metaItems.map((item, index) => (
                  <span key={`${index}:${item}`} className="inline-flex items-center gap-2">
                    {index > 0 && <span aria-hidden="true">·</span>}
                    {item}
                  </span>
                ))}
              </div>
            )}
            <div className="flex items-start gap-2 pt-1 pr-10">
              <DialogTitle className="wrap-break-word text-xl leading-snug font-semibold tracking-tight sm:text-2xl">
                {selected && scheduledTitle(selected)}
              </DialogTitle>
              <Button
                size="icon-sm"
                variant="ghost"
                className="-mt-1 size-9 shrink-0 sm:size-8"
                aria-pressed={isFavorite}
                aria-label={isFavorite ? tr('取消收藏') : tr('收藏')}
                title={isFavorite ? tr('取消收藏') : tr('收藏')}
                onClick={() => selected && toggleFavorite(selected)}
                disabled={!selected}
              >
                <Star className={isFavorite ? 'fill-current text-yellow-400' : ''} />
              </Button>
            </div>
          </DialogHeader>

          {selected && (
            <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden px-2">
              {description && (
                <div className="min-h-0 shrink space-y-1 overflow-y-auto">
                  <p
                    className={cn(
                      'whitespace-pre-line text-sm leading-relaxed text-muted-foreground',
                      !descriptionOpen && descriptionLong && 'line-clamp-2 sm:line-clamp-3'
                    )}
                  >
                    {description}
                  </p>
                  {descriptionLong && (
                    <Button
                      size="xs"
                      variant="ghost"
                      className="h-auto px-0 py-0 text-muted-foreground"
                      onClick={() => setDescriptionOpen((open) => !open)}
                    >
                      {descriptionOpen ? tr('收起') : tr('展开')}
                      <ChevronDown className={cn('size-3 transition-transform', descriptionOpen && 'rotate-180')} />
                    </Button>
                  )}
                </div>
              )}

              {detailLoading && (
                <>
                  <div className="space-y-4" aria-hidden="true">
                    <div className="flex flex-wrap gap-1.5">
                      <div className="h-5 w-20 animate-pulse rounded-full bg-muted" />
                      <div className="h-5 w-16 animate-pulse rounded-full bg-muted" />
                      <div className="h-5 w-16 animate-pulse rounded-full bg-muted" />
                    </div>
                    <div className="space-y-2">
                      <div className="h-3 w-16 animate-pulse rounded bg-muted" />
                      <div className="h-14 animate-pulse rounded-md bg-muted/40 sm:h-28" />
                    </div>
                    <div className="h-20 animate-pulse rounded-lg bg-muted/30" />
                    <div className="space-y-2">
                      <div className="h-3 w-20 animate-pulse rounded bg-muted" />
                      {[0, 1, 2].map((index) => (
                        <div key={index} className="h-8 animate-pulse rounded bg-muted/20" />
                      ))}
                    </div>
                  </div>
                  <span className="sr-only" role="status">{tr('正在加载完整训练文件…')}</span>
                </>
              )}

              {detail && (
                <>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="secondary">{formatDuration(detail.Time)}</Badge>
                    <Badge variant="outline">TSS {Math.round(detail.TSS)}</Badge>
                    <Badge variant="outline">IF {detail.IF.toFixed(2)}</Badge>
                  </div>

                  <PowerChart points={detailCurve} height={56} heightClassName="h-14 sm:h-28" strokeWidth={1.5} />

                  <div className="flex items-center justify-between gap-3">
                      <p className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 text-[11px] font-normal text-muted-foreground">
                        <span>{tr('本次训练 FTP')}</span>
                        <span>{tr('按此功率计算每阶段目标')}</span>
                      </p>
                      <div className="flex h-10 w-32 shrink-0 items-stretch overflow-hidden rounded-lg bg-background/60 focus-within:ring-3 focus-within:ring-ring/50 sm:h-8 sm:w-36">
                        <Button
                          variant="ghost"
                          className="h-full w-9 shrink-0 rounded-none px-0 text-muted-foreground hover:bg-muted sm:w-8"
                          onClick={() => adjustFtp(-5)}
                          aria-label={tr('FTP 减少 5 W')}
                        >
                          <Minus />
                        </Button>
                        <div className="relative min-w-0 flex-1">
                          <Input
                            type="text"
                            inputMode="numeric"
                            pattern="[0-9]*"
                            enterKeyHint="done"
                            maxLength={4}
                            value={ftpDraft ?? String(ftp)}
                            onChange={(e) => setFtpDraft(e.target.value.replace(/[^0-9]/g, '').slice(0, 4))}
                            onFocus={(e) => {
                              setFtpDraft(String(ftp));
                              e.currentTarget.select();
                            }}
                            onBlur={commitFtpDraft}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                commitFtpDraft();
                                e.currentTarget.blur();
                              }
                            }}
                            className="h-full w-full rounded-none border-0 bg-transparent px-0 pr-5 text-center text-base font-medium tabular-nums focus-visible:ring-0 sm:pr-6 sm:text-sm"
                            aria-label={tr('训练 FTP')}
                          />
                          <span className="pointer-events-none absolute top-1/2 right-1.5 -translate-y-1/2 text-[10px] text-muted-foreground sm:right-2 sm:text-xs">
                            W
                          </span>
                        </div>
                        <Button
                          variant="ghost"
                          className="h-full w-9 shrink-0 rounded-none px-0 text-muted-foreground hover:bg-muted sm:w-8"
                          onClick={() => adjustFtp(5)}
                          aria-label={tr('FTP 增加 5 W')}
                        >
                          <Plus />
                        </Button>
                      </div>
                  </div>

                  <section className="flex min-h-0 flex-1 flex-col gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{tr('训练阶段')}</p>
                      <span className="text-[11px] text-muted-foreground">
                        {tr('{count} 阶段', { count: detail.WorkoutStepsArray?.length ?? 0 })}
                      </span>
                    </div>
                    <div className="relative min-h-0 flex-1">
                      <div ref={stageScrollRef} className="stage-scrollbar h-full overflow-y-auto pr-3 text-xs">
                        <div
                          data-steps-header
                          className="sticky top-0 z-10 grid grid-cols-3 gap-2 bg-popover pb-1.5 text-[10px] uppercase tracking-wide text-muted-foreground"
                        >
                          <span>{tr('阶段')}</span>
                          <span>{tr('目标功率')}</span>
                          <span className="text-right">{tr('时长')}</span>
                        </div>
                        <div className="divide-y divide-foreground/10">
                          {(detail.WorkoutStepsArray ?? []).map((step) => {
                            const startFraction = step.StartPower || step.Power || 0;
                            const startWatts = Math.round(startFraction * ftp);
                            const endWatts = Math.round((step.EndPower || 0) * ftp);
                            const isRamp = endWatts > 0 && endWatts !== startWatts;
                            return (
                              <div key={step.ID} className="grid grid-cols-3 gap-2 px-0 py-2">
                                <span className="flex min-w-0 items-center gap-2">
                                  <span
                                    className="size-2 shrink-0 rounded-full"
                                    style={{ backgroundColor: zoneColor(startFraction * 100) }}
                                    aria-hidden="true"
                                  />
                                  <span className="truncate">{stepTypeLabel(step.StepType)}</span>
                                </span>
                                <span className="font-medium tabular-nums">
                                  {isRamp ? `${startWatts}–${endWatts} W` : `${startWatts} W`}
                                </span>
                                <span className="text-right tabular-nums text-muted-foreground">{formatClock(step.Time)}</span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                      <div
                        ref={stageTrackRef}
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-y-0 right-0 w-1.5 rounded-full bg-muted/40 opacity-0"
                      >
                        <div
                          ref={stageThumbRef}
                          className="absolute inset-x-0 top-0 rounded-full bg-muted-foreground/60"
                        />
                      </div>
                    </div>
                  </section>
                </>
              )}
            </div>
          )}

          <DialogFooter className="mx-0 mb-0 flex-row items-center gap-2 rounded-none border-t-0 bg-transparent p-0 sm:justify-end">
            <Button className="flex-1 sm:flex-none sm:min-w-32" disabled={!canStartWorkout} onClick={startWorkout}>
              {tr('开始训练')}
            </Button>
          </DialogFooter>
        </DialogContent>

      </Dialog>

      <TrainerConnectDialog
        open={trainerDialogOpen}
        onOpenChange={(open) => {
          setTrainerDialogOpen(open);
          // The trainer dialog replaces the course detail dialog; closing it returns to the list.
          if (!open) {
            setDetailOpen(false);
            setSelected(null);
          }
        }}
        trainer={trainer}
        trainerBusy={trainerBusy}
        heartRate={heartRate}
        heartRateBusy={heartRateBusy}
        canStart={!!trainer?.connected && canStartWorkout}
        onConnectTrainer={onConnectTrainer}
        onDisconnectTrainer={onDisconnectTrainer}
        onConnectHeartRate={onConnectHeartRate}
        onDisconnectHeartRate={onDisconnectHeartRate}
        onStart={startWorkout}
      />
    </main>
  );
}
