import { useEffect, useMemo, useState } from 'react';
import {
  formatDuration,
  loadCourseManifest,
  loadFavorites,
  loadWorkoutDetail,
  saveFavorites,
  stepTypeLabel,
  workoutKey
} from './lib/courses';
import type { CourseManifest, WorkoutDetail, WorkoutSummary } from './lib/courses';

type SortKey = 'name' | 'durationSec' | 'tss' | 'intensityFactor' | 'kj' | 'stepCount' | 'author';
type SortDirection = 'asc' | 'desc';
type ActiveCategory = number | 'all' | 'favorites';

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: 'name', label: '名称' },
  { value: 'tss', label: 'TSS' },
  { value: 'durationSec', label: '训练时长' },
  { value: 'intensityFactor', label: 'IF 强度' },
  { value: 'kj', label: '消耗 kJ' },
  { value: 'stepCount', label: '阶段数' },
  { value: 'author', label: '教练' }
];

function Sparkline({ points, color }: { points: [number, number][]; color: string }) {
  if (points.length < 2) return <div className="sparkline-empty">无曲线数据</div>;
  const width = 240;
  const height = 56;
  const maxTime = Math.max(1, points[points.length - 1][0]);
  const maxPower = Math.max(120, ...points.map((p) => p[1]));
  const x = (t: number) => (t / maxTime) * width;
  const y = (p: number) => height - (Math.min(p, maxPower) / maxPower) * (height - 6) - 3;
  const line = points.map(([t, p], i) => `${i ? 'L' : 'M'}${x(t).toFixed(1)},${y(p).toFixed(1)}`).join(' ');
  const area = `${line} L${width},${height} L0,${height} Z`;
  return (
    <svg className="sparkline" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden="true">
      <path d={area} fill={color} opacity="0.16" />
      <path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}

function WorkoutCard({
  workout,
  color,
  isFavorite,
  onOpen,
  onToggleFavorite
}: {
  workout: WorkoutSummary;
  color: string;
  isFavorite: boolean;
  onOpen: (w: WorkoutSummary) => void;
  onToggleFavorite: (w: WorkoutSummary) => void;
}) {
  return (
    <div
      className="workout-card"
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
      <div className="workout-card-head">
        <h3>{workout.name}</h3>
        <button
          className={`fav-button ${isFavorite ? 'active' : ''}`}
          type="button"
          title={isFavorite ? '取消收藏' : '设为收藏'}
          aria-label={isFavorite ? `取消收藏 ${workout.name}` : `收藏 ${workout.name}`}
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite(workout);
          }}
        >
          {isFavorite ? '★' : '☆'}
        </button>
      </div>
      <p className="workout-desc">{workout.description || '暂无课程描述'}</p>
      <Sparkline points={workout.powerCurve} color={color} />
      <div className="workout-meta">
        <span title="训练时长">⏱ {formatDuration(workout.durationSec)}</span>
        <span title="Training Stress Score">TSS {workout.tss}</span>
        <span title="Intensity Factor">IF {workout.intensityFactor.toFixed(2)}</span>
        {workout.tts.length > 0 && <span title="语音提示条数">🔊 {workout.tts.length}</span>}
      </div>
      <div className="workout-card-foot">
        <span>{workout.author || 'MyWhoosh'}</span>
        <span>{workout.stepCount} 个阶段 →</span>
      </div>
    </div>
  );
}

export default function CoursesPage({
  onBack,
  connectedCount,
  onStartTraining
}: {
  onBack: () => void;
  connectedCount: number;
  onStartTraining: (workout: WorkoutSummary, detail: WorkoutDetail) => void;
}) {
  const [manifest, setManifest] = useState<CourseManifest | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<ActiveCategory>('all');
  const [sortKey, setSortKey] = useState<SortKey>('name');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');
  const [favorites, setFavorites] = useState<Set<string>>(() => loadFavorites());
  const [selected, setSelected] = useState<WorkoutSummary | null>(null);
  const [detail, setDetail] = useState<WorkoutDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    loadCourseManifest()
      .then((data) => {
        if (!cancelled) setManifest(data);
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    saveFavorites(favorites);
  }, [favorites]);

  const totalWorkouts = useMemo(
    () => manifest?.categories.reduce((n, c) => n + c.workouts.length, 0) ?? 0,
    [manifest]
  );

  const favoriteWorkouts = useMemo(
    () =>
      manifest?.categories
        .flatMap((c) => c.workouts)
        .filter((w) => favorites.has(workoutKey(w))) ?? [],
    [manifest, favorites]
  );

  const toggleFavorite = (workout: WorkoutSummary) => {
    setFavorites((prev) => {
      const next = new Set(prev);
      const key = workoutKey(workout);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const sortWorkouts = (workouts: WorkoutSummary[]): WorkoutSummary[] => {
    const factor = sortDirection === 'asc' ? 1 : -1;
    const nameCompare = (a: WorkoutSummary, b: WorkoutSummary) =>
      a.name.localeCompare(b.name, 'en', { numeric: true, sensitivity: 'base' });
    return [...workouts].sort((a, b) => {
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
  };

  const visibleCategories = useMemo(() => {
    if (!manifest) return [];
    const q = query.trim().toLowerCase();
    return manifest.categories
      .filter((c) => {
        if (activeCategory === 'all' || activeCategory === 'favorites') return true;
        return c.id === activeCategory;
      })
      .map((category) => ({
        ...category,
        workouts: category.workouts
          .filter((w) => activeCategory !== 'favorites' || favorites.has(workoutKey(w)))
          .filter((w) =>
            !q ||
            [w.name, w.description, w.author, w.categoryName, ...w.tts.map((m) => m.text)]
              .join(' ')
              .toLowerCase()
              .includes(q)
          )
      }))
      .map((category) => ({ ...category, workouts: sortWorkouts(category.workouts) }))
      .filter((c) => c.workouts.length > 0);
    // sortWorkouts depends on sortKey/sortDirection, included via closure deps.
  }, [manifest, query, activeCategory, favorites, sortKey, sortDirection]);

  const openWorkout = async (workout: WorkoutSummary) => {
    setSelected(workout);
    setDetail(null);
    setDetailLoading(true);
    try {
      setDetail(await loadWorkoutDetail(workout.detailUrl));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setDetailLoading(false);
    }
  };

  const sortLabel = SORT_OPTIONS.find((o) => o.value === sortKey)?.label ?? '名称';

  return (
    <div className="courses-page">
      <div className="courses-head">
        <div>
          <button className="link-button" onClick={onBack} type="button">← 返回设备连接</button>
          <h1>选择课程</h1>
          <p className="muted">
            课程清单来自 MyWhoosh 本地缓存 · {manifest?.categories.length ?? '—'} 个分类 / {totalWorkouts} 节课程 ·
            已连接 {connectedCount} 台设备
          </p>
        </div>
        <div className="courses-tools">
          <label className="search-box">
            <span aria-hidden="true">⌕</span>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索课程名称、教练或语音提示…"
              aria-label="搜索课程"
            />
            {query && <button onClick={() => setQuery('')} type="button" aria-label="清除搜索">×</button>}
          </label>
          <div className="sort-control">
            <label htmlFor="sort-key">排序</label>
            <select
              id="sort-key"
              value={sortKey}
              onChange={(e) => setSortKey(e.target.value as SortKey)}
            >
              {SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
            <div className="sort-direction" role="group" aria-label="排序方向">
              <button
                className={sortDirection === 'asc' ? 'active' : ''}
                onClick={() => setSortDirection('asc')}
                type="button"
                title="正序：从小到大 / A → Z"
              >↑</button>
              <button
                className={sortDirection === 'desc' ? 'active' : ''}
                onClick={() => setSortDirection('desc')}
                type="button"
                title="倒序：从大到小 / Z → A"
              >↓</button>
            </div>
          </div>
        </div>
      </div>

      {loading && <div className="card loading-state">正在加载课程清单…</div>}
      {error && <div className="alert" role="alert">{error}</div>}
      {!loading && !error && activeCategory === 'favorites' && favoriteWorkouts.length === 0 && (
        <div className="card empty-state">
          <div className="empty-icon">☆</div>
          <h2>收藏夹还是空的</h2>
          <p>点击课程卡片右上角的星标，即可把课程加入收藏夹（保存在当前浏览器中）。</p>
        </div>
      )}
      {!loading && !error && visibleCategories.length === 0 && activeCategory !== 'favorites' && (
        <div className="card empty-state"><h2>没有匹配的课程</h2><p>换个关键词试试。</p></div>
      )}

      {manifest && (
        <div className="courses-layout">
          <aside className="category-nav">
            <button
              className={activeCategory === 'all' ? 'category-item active' : 'category-item'}
              onClick={() => setActiveCategory('all')}
              type="button"
            >
              <span>全部课程</span><small>{totalWorkouts}</small>
            </button>
            <button
              className={activeCategory === 'favorites' ? 'category-item active favorite-nav' : 'category-item favorite-nav'}
              onClick={() => setActiveCategory('favorites')}
              type="button"
              style={{ '--cat-color': '#fbbf24' } as React.CSSProperties}
            >
              <span>★ 收藏夹</span><small>{favoriteWorkouts.length}</small>
            </button>
            {manifest.categories.map((category) => (
              <button
                key={category.id}
                className={activeCategory === category.id ? 'category-item active' : 'category-item'}
                onClick={() => setActiveCategory(category.id)}
                type="button"
                style={{ '--cat-color': category.color } as React.CSSProperties}
              >
                <span>{category.name}</span><small>{category.workouts.length}</small>
              </button>
            ))}
          </aside>

          <div className="category-sections">
            {activeCategory === 'favorites' && (
              <div className="sort-summary">收藏夹 · 按{sortLabel}{sortDirection === 'asc' ? '升序' : '倒序'}</div>
            )}
            {activeCategory !== 'favorites' && (
              <div className="sort-summary">当前排序：{sortLabel} · {sortDirection === 'asc' ? '升序 ↑' : '倒序 ↓'}</div>
            )}
            {visibleCategories.map((category) => (
              <section className="course-section" key={category.id}>
                <div className="course-section-head" style={{ borderColor: category.color }}>
                  <div>
                    <span className="eyebrow">CATEGORY {category.id}</span>
                    <h2>{category.name}</h2>
                    <p>{category.tagline}</p>
                  </div>
                  <span className="chip strong" style={{ color: category.color }}>{category.workouts.length} 节</span>
                </div>
                <div className="workout-grid">
                  {category.workouts.map((workout) => (
                    <WorkoutCard
                      key={`${category.id}-${workout.id}`}
                      workout={workout}
                      color={category.color}
                      isFavorite={favorites.has(workoutKey(workout))}
                      onOpen={openWorkout}
                      onToggleFavorite={toggleFavorite}
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>
        </div>
      )}

      {selected && (
        <div className="modal-backdrop" onClick={() => setSelected(null)} role="presentation">
          <div className="modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={selected.name}>
            <div className="modal-head">
              <div>
                <span className="eyebrow">课程 JSON</span>
                <h2>{selected.name}</h2>
              </div>
              <div className="modal-head-actions">
                <button
                  className={`btn tiny ${favorites.has(workoutKey(selected)) ? 'outline fav-active' : 'ghost'}`}
                  onClick={() => toggleFavorite(selected)}
                  type="button"
                >
                  {favorites.has(workoutKey(selected)) ? '★ 已收藏' : '☆ 收藏'}
                </button>
                <button className="icon-button" onClick={() => setSelected(null)} type="button" aria-label="关闭">×</button>
              </div>
            </div>
            <p className="muted">{selected.detailUrl}</p>
            {detailLoading && <p>正在加载完整训练文件…</p>}
            {detail && (
              <>
                <div className="detail-stats">
                  <div><span>时长</span><strong>{formatDuration(detail.Time)}</strong></div>
                  <div><span>TSS</span><strong>{detail.TSS}</strong></div>
                  <div><span>IF</span><strong>{detail.IF.toFixed(2)}</strong></div>
                  <div><span>阶段</span><strong>{detail.WorkoutStepsArray?.length ?? 0}</strong></div>
                </div>
                <p className="detail-description">{detail.Description}</p>
                <div className="detail-steps">
                  {(detail.WorkoutStepsArray ?? []).slice(0, 8).map((step) => (
                    <div className="detail-step" key={step.ID}>
                      <span>{stepTypeLabel(step.StepType)}</span>
                      <span>{Math.round((step.Power || step.EndPower || 0) * 100)}% FTP</span>
                      <span>{Math.round(step.Time / 60)} 分钟</span>
                    </div>
                  ))}
                  {(detail.WorkoutStepsArray?.length ?? 0) > 8 && (
                    <div className="muted">…共 {detail.WorkoutStepsArray.length} 个阶段</div>
                  )}
                </div>
                {selected.tts.length > 0 && (
                  <details className="tts-list">
                    <summary>语音提示（{selected.tts.length}）</summary>
                    {selected.tts.slice(0, 6).map((msg, i) => (
                      <p key={i}><code>{Math.round(msg.atSec / 60)}:{String(msg.atSec % 60).padStart(2, '0')}</code> {msg.text}</p>
                    ))}
                  </details>
                )}
              </>
            )}
            <div className="modal-actions">
              <button
                className="btn primary"
                type="button"
                disabled={!detail}
                onClick={() => { if (detail && selected) onStartTraining(selected, detail); }}
              >
                进入训练 →
              </button>
              <button className="btn ghost" onClick={() => setSelected(null)} type="button">关闭</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
