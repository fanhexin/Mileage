import { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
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
  Search,
  Star,
  X
} from 'lucide-react';
import PowerChart from '@/components/PowerChart';
import TrainerConnectDialog from '@/components/TrainerConnectDialog';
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
  COURSE_SOURCES,
  formatDuration,
  loadCourseIndex,
  loadFavorites,
  loadSourceManifest,
  loadWorkoutDetail,
  saveFavorites,
  stepTypeLabel,
  workoutKey
} from './lib/courses';
import type { CourseIndex, CourseManifest, WorkoutDetail, WorkoutSummary } from './lib/courses';
import type { DeviceSnapshot } from './lib/types';
import { isZh, tr } from './lib/i18n';

type SortKey = 'name' | 'durationSec' | 'tss' | 'intensityFactor' | 'kj' | 'stepCount' | 'author';
type SortDirection = 'asc' | 'desc';
type ActiveCategory = number | 'all' | 'favorites';

/** Sidebar selection: a source plus one of its categories (or all / global favourites). */
interface ActiveSelection {
  sourceId: string;
  category: ActiveCategory;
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
          <CardTitle className="line-clamp-2 text-sm leading-snug">{workout.name}</CardTitle>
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
        <PowerChart points={workout.powerCurve} height={56} />
        <div className="flex flex-wrap gap-1.5 text-[11px]">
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
  onFtpChange,
  trainer,
  trainerBusy,
  heartRate,
  heartRateBusy,
  onConnectTrainer,
  onDisconnectTrainer,
  onConnectHeartRate,
  onStartTraining
}: {
  ftp: number;
  onFtpChange: (ftp: number) => void;
  trainer: DeviceSnapshot | null;
  trainerBusy: boolean;
  heartRate: DeviceSnapshot | null;
  heartRateBusy: boolean;
  onConnectTrainer: () => void;
  onDisconnectTrainer: () => void;
  onConnectHeartRate: () => void;
  onStartTraining: (workout: WorkoutSummary, detail: WorkoutDetail) => void;
}) {
  const [courseIndex, setCourseIndex] = useState<CourseIndex | null>(null);
  const [manifests, setManifests] = useState<Record<string, CourseManifest | null>>({});
  const [loadingSources, setLoadingSources] = useState<Record<string, boolean>>({ mywhoosh: true });
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [active, setActive] = useState<ActiveSelection>({ sourceId: 'mywhoosh', category: 'all' });
  const [sortKey, setSortKey] = useState<SortKey>('name');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');
  const [favorites, setFavorites] = useState<Set<string>>(() => loadFavorites());
  const [sidebarOpen, setSidebarOpen] = useState(false);
  // Source groups start collapsed except MyWhoosh, which is the default library.
  const [expandedSources, setExpandedSources] = useState<Record<string, boolean>>({ mywhoosh: true });
  const [sortSheetOpen, setSortSheetOpen] = useState(false);
  const [pageSize, setPageSize] = useState(PAGE_SIZE);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const [trainerDialogOpen, setTrainerDialogOpen] = useState(false);
  const [selected, setSelected] = useState<WorkoutSummary | null>(null);
  const [detail, setDetail] = useState<WorkoutDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [showAllSteps, setShowAllSteps] = useState(false);
  const [ftpDraft, setFtpDraft] = useState<string | null>(null);
  const isFavorite = !!selected && favorites.has(workoutKey(selected));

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

  useEffect(() => {
    loadCourseIndex()
      .then(setCourseIndex)
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
    void loadSource('mywhoosh');
  }, [loadSource]);

  // Libraries other than MyWhoosh load the first time they are opened.
  useEffect(() => {
    const needed = active.category === 'favorites' ? COURSE_SOURCES.map((source) => source.id) : [active.sourceId];
    for (const sourceId of needed) {
      if (!manifests[sourceId] && !loadingSources[sourceId]) void loadSource(sourceId);
    }
  }, [active, manifests, loadingSources, loadSource]);

  useEffect(() => { saveFavorites(favorites); }, [favorites]);

  const activeManifest = manifests[active.sourceId] ?? null;
  const loadedManifests = useMemo(
    () => COURSE_SOURCES.map((source) => manifests[source.id]).filter((m): m is CourseManifest => !!m),
    [manifests]
  );

  const sourceName = COURSE_SOURCES.find((source) => source.id === active.sourceId)?.name ?? active.sourceId;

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
  }, [activeManifest, loadedManifests, active, deferredQuery, favorites, sortKey, sortDirection, searchIndex]);

  const activeLoading = !!loadingSources[active.sourceId] && !activeManifest;
  const filteredCount = filteredWorkouts.length;
  const visibleWorkouts = filteredWorkouts.slice(0, pageSize);
  const hasMore = pageSize < filteredCount;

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


  const toggleFavorite = useCallback((workout: WorkoutSummary) => {
    setFavorites((prev) => {
      const next = new Set(prev);
      const key = workoutKey(workout);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  const openWorkout = useCallback(async (workout: WorkoutSummary) => {
    setSelected(workout);
    setShowAllSteps(false);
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

  const toggleSource = (sourceId: string) => {
    setExpandedSources((prev) => ({ ...prev, [sourceId]: !prev[sourceId] }));
  };

  // Sidebar labels come from the tiny index; zh names are pre-baked, en uses tr().
  const categoryLabel = (category: { name: string; nameZh?: string }) =>
    isZh ? (category.nameZh || tr(category.name)) : tr(category.name);

  const sourceCategoryCount = (sourceId: string) => {
    const fromManifest = manifests[sourceId]?.categories.reduce((n, c) => n + c.workouts.length, 0);
    if (fromManifest !== undefined) return fromManifest;
    const fromIndex = courseIndex?.sources.find((source) => source.id === sourceId)?.categories.reduce((n, c) => n + c.count, 0);
    return fromIndex;
  };

  const currentCategoryLabel =
    active.category === 'favorites' ? tr('收藏夹 · {count}', { count: favoriteWorkouts.length })
      : active.category === 'all' ? `${tr(sourceName)} · ${tr('全部课程')}`
        : `${tr(sourceName)} · ${tr(activeManifest?.categories.find((c) => c.id === active.category)?.name ?? '分类')}`;

  const sortLabel = tr(SORT_OPTIONS.find((o) => o.value === sortKey)?.label ?? '名称');

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-3 py-4 sm:px-6 sm:py-6">
      <header className="space-y-1">
        <h1 className="truncate text-2xl font-semibold tracking-tight sm:text-3xl">{currentCategoryLabel}</h1>
      </header>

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
                <SheetDescription>{tr('选择课程类别、收藏夹或全部课程。')}</SheetDescription>
              </SheetHeader>
              <div className="flex-1 space-y-1 overflow-y-auto p-3">
                <Button
                  variant={active.category === 'favorites' ? 'secondary' : 'ghost'}
                  className="w-full justify-start"
                  onClick={() => selectCategory(active.sourceId, 'favorites')}
                >
                  <Star />{tr('收藏夹')}
                  <Badge variant="outline" className="ml-auto">{favoriteWorkouts.length}</Badge>
                </Button>

                {(courseIndex?.sources ?? COURSE_SOURCES.map((source) => ({ ...source, categories: [] }))).map((source) => {
                  const indexSource = courseIndex?.sources.find((item) => item.id === source.id);
                  const isActiveSource = active.sourceId === source.id && active.category !== 'favorites';
                  const total = sourceCategoryCount(source.id);
                  return (
                    <div key={source.id} className="space-y-1 pt-3">
                      <button
                        type="button"
                        onClick={() => toggleSource(source.id)}
                        aria-expanded={!!expandedSources[source.id]}
                        className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground transition-colors hover:bg-muted/50 hover:text-foreground"
                      >
                        <span className="flex min-w-0 items-center gap-1.5">
                          <ChevronRight
                            className={`size-3.5 shrink-0 transition-transform ${expandedSources[source.id] ? 'rotate-90' : ''}`}
                          />
                          <span className="truncate">{tr(source.name)}</span>
                          {loadingSources[source.id] && <Loader2 className="size-3 animate-spin" />}
                        </span>
                        <span className="shrink-0 tabular-nums">
                          {total ?? '—'}
                        </span>
                      </button>
                      {expandedSources[source.id] && (
                        <>
                      <Button
                        variant={isActiveSource && active.category === 'all' ? 'secondary' : 'ghost'}
                        className="w-full justify-start"
                        onClick={() => selectCategory(source.id, 'all')}
                      >
                        <LayoutGrid />{tr('全部课程')}
                        <Badge variant="outline" className="ml-auto">{total ?? '—'}</Badge>
                      </Button>
                      {indexSource?.categories.map((category) => (
                        <Button
                          key={category.id}
                          variant={isActiveSource && active.category === category.id ? 'secondary' : 'ghost'}
                          className="w-full justify-start pl-6"
                          onClick={() => selectCategory(source.id, category.id)}
                        >
                          <span className="truncate">{categoryLabel(category)}</span>
                          <Badge variant="outline" className="ml-auto shrink-0">{category.count}</Badge>
                        </Button>
                      ))}
                        </>
                      )}
                    </div>
                  );
                })}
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
          <div className="flex gap-1 rounded-md border p-0.5">
            <Button
              size="icon-xs"
              variant={sortDirection === 'asc' ? 'secondary' : 'ghost'}
              onClick={() => setSortDirection('asc')}
              aria-label={tr('升序')}
            >
              <ArrowUp />
            </Button>
            <Button
              size="icon-xs"
              variant={sortDirection === 'desc' ? 'secondary' : 'ghost'}
              onClick={() => setSortDirection('desc')}
              aria-label={tr('倒序')}
            >
              <ArrowDown />
            </Button>
          </div>
          <span className="ml-auto whitespace-nowrap text-[11px] text-muted-foreground">
            {tr('{count} 节 · {sort}', { count: filteredCount, sort: sortLabel })}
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
          {active.category === 'favorites' && favoriteWorkouts.length === 0 && (
            <Card className="p-8 text-center">
              <Star className="mx-auto size-8 text-muted-foreground" />
              <h2 className="mt-3 text-base font-medium">{tr('收藏夹还是空的')}</h2>
              <p className="mt-1 text-xs text-muted-foreground">{tr('点击课程卡片右上角的星标即可收藏。')}</p>
            </Card>
          )}
          {active.category !== 'favorites' && filteredCount === 0 && (
            <Card className="p-8 text-center text-sm text-muted-foreground">{tr('没有匹配的课程，换个关键词试试。')}</Card>
          )}

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {visibleWorkouts.map((workout) => (
              <WorkoutCard
                key={workoutKey(workout)}
                workout={workout}
                isFavorite={favorites.has(workoutKey(workout))}
                onOpen={openWorkout}
                onToggleFavorite={toggleFavorite}
              />
            ))}
          </div>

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
        open={!!selected && !trainerDialogOpen}
        onOpenChange={(open) => { if (!open && !trainerDialogOpen) setSelected(null); }}
      >
        <DialogContent className="flex max-h-[88vh] flex-col gap-3 overflow-hidden sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{selected?.name}</DialogTitle>
          </DialogHeader>

          {detailLoading && (
            <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
              <Loader2 className="animate-spin" />{tr('正在加载完整训练文件…')}
            </div>
          )}
          {detail && (
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {([
                  [tr('时长'), formatDuration(detail.Time)],
                  ['TSS', Math.round(detail.TSS)],
                  ['IF', detail.IF.toFixed(2)],
                  [tr('阶段'), detail.WorkoutStepsArray?.length ?? 0]
                ] as const).map(([label, value]) => (
                  <div key={label} className="rounded-lg border bg-muted/30 p-2.5">
                    <p className="text-[10px] text-muted-foreground">{label}</p>
                    <p className="mt-0.5 text-sm font-medium">{value}</p>
                  </div>
                ))}
              </div>
              <div className="rounded-lg border p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{tr('本次训练 FTP')}</p>
                    <p className="text-sm font-medium">
                      {ftp} W
                      <span className="ml-2 text-[11px] font-normal text-muted-foreground">{tr('按此功率计算每阶段目标')}</span>
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button size="icon-sm" variant="outline" onClick={() => adjustFtp(-5)} aria-label={tr('FTP 减少 5 W')}>
                      <Minus />
                    </Button>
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
                      className="h-9 w-20 text-center text-base tabular-nums sm:h-8 sm:w-16 sm:text-xs"
                      aria-label={tr('训练 FTP')}
                    />
                    <Button size="icon-sm" variant="outline" onClick={() => adjustFtp(5)} aria-label={tr('FTP 增加 5 W')}>
                      <Plus />
                    </Button>
                  </div>
                </div>
              </div>

              <p className="whitespace-pre-line text-sm text-muted-foreground">{detail.Description || selected?.description}</p>

              <div className="overflow-hidden rounded-lg border text-xs">
                <div className="grid grid-cols-3 gap-2 bg-muted/40 px-3 py-1.5 text-[10px] uppercase tracking-wide text-muted-foreground">
                  <span>{tr('阶段')}</span>
                  <span>{tr('目标功率')}</span>
                  <span className="text-right">{tr('时长')}</span>
                </div>
                {(detail.WorkoutStepsArray ?? [])
                  .slice(0, showAllSteps ? undefined : 10)
                  .map((step) => {
                  const startWatts = Math.round((step.StartPower || step.Power || 0) * ftp);
                  const endWatts = Math.round((step.EndPower || 0) * ftp);
                  const isRamp = endWatts > 0 && endWatts !== startWatts;
                  return (
                    <div key={step.ID} className="grid grid-cols-3 gap-2 border-t px-3 py-2">
                      <span>{stepTypeLabel(step.StepType)}</span>
                      <span className="font-medium">
                        {isRamp ? `${startWatts}–${endWatts} W` : `${startWatts} W`}
                      </span>
                      <span className="text-right text-muted-foreground">{Math.round(step.Time / 60)} {tr('分钟')}</span>
                    </div>
                  );
                })}
                {(detail.WorkoutStepsArray?.length ?? 0) > 10 && (
                  <button
                    type="button"
                    className="flex w-full items-center justify-center gap-1 border-t px-3 py-2 text-muted-foreground transition-colors hover:bg-muted/40 hover:text-foreground"
                    onClick={() => setShowAllSteps((value) => !value)}
                  >
                    {showAllSteps
                      ? tr('收起阶段')
                      : tr('显示全部 {count} 个阶段', { count: detail.WorkoutStepsArray.length })}
                    <ChevronDown className={"size-3.5 transition-transform " + (showAllSteps ? "rotate-180" : "")} />
                  </button>
                )}
              </div>
            </div>
          )}

          <DialogFooter className="flex-row items-center gap-2 sm:justify-end">
            <Button
              size="icon"
              variant="outline"
              aria-pressed={isFavorite}
              aria-label={isFavorite ? tr('取消收藏') : tr('收藏')}
              title={isFavorite ? tr('取消收藏') : tr('收藏')}
              onClick={() => selected && toggleFavorite(selected)}
              disabled={!selected}
            >
              <Star className={isFavorite ? 'fill-current text-yellow-400' : ''} />
            </Button>
            {trainer ? (
              <Button className="flex-1 sm:flex-none sm:min-w-32" disabled={!detail} onClick={() => { if (detail && selected) onStartTraining(selected, detail); }}>
                {tr('开始训练')}
              </Button>
            ) : (
              <Button className="flex-1 sm:flex-none sm:min-w-32" disabled={!detail} onClick={() => setTrainerDialogOpen(true)}>
                {tr('连接骑行台')}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <TrainerConnectDialog
        open={trainerDialogOpen}
        onOpenChange={(open) => {
          setTrainerDialogOpen(open);
          // The trainer dialog replaces the course detail dialog; closing it returns to the list.
          if (!open) setSelected(null);
        }}
        trainer={trainer}
        trainerBusy={trainerBusy}
        heartRate={heartRate}
        heartRateBusy={heartRateBusy}
        canStart={!!trainer && !!detail}
        onConnectTrainer={onConnectTrainer}
        onDisconnectTrainer={onDisconnectTrainer}
        onConnectHeartRate={onConnectHeartRate}
        onStart={() => {
          if (detail && selected) {
            setTrainerDialogOpen(false);
            onStartTraining(selected, detail);
          }
        }}
      />
    </main>
  );
}
