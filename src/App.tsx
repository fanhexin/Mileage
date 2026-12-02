import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import CoursesPage from './CoursesPage';
import TrainingPage from './TrainingPage';
import { TrainerConnection } from './lib/bluetooth';
import { loadCourseManifest, loadWorkoutDetail } from './lib/courses';
import type { WorkoutDetail, WorkoutSummary } from './lib/courses';
import type { ScanMode } from './lib/bluetooth';
import { shortUuid } from './lib/constants';
import type { DeviceRole, DeviceSnapshot, LogEntry, LogLevel } from './lib/types';
import './styles.css';

const LEVEL_LABEL: Record<LogLevel, string> = {
  info: '信息', success: '成功', warn: '警告', error: '错误', rx: '接收', tx: '发送'
};

const PERIPHERALS: { role: DeviceRole; label: string; icon: string; mode: ScanMode; hint: string }[] = [
  { role: 'heartRate', label: '心率带', icon: '♥', mode: 'heartRate', hint: 'Heart Rate 0x180D' },
  { role: 'power', label: '功率计', icon: '⚡', mode: 'power', hint: 'Cycling Power 0x1818' },
  { role: 'cadence', label: '踏频传感器', icon: '⟳', mode: 'cadence', hint: 'CSC 0x1816' },
  { role: 'speed', label: '速度传感器', icon: '➤', mode: 'speed', hint: 'CSC / RSC' },
  { role: 'treadmill', label: '跑步机', icon: '▤', mode: 'treadmill', hint: 'FTMS / Wahoo' },
  { role: 'rower', label: '划船机', icon: '≈', mode: 'trainers', hint: 'Concept2 / FTMS' }
];

function metricCard(label: string, value: number | null, unit: string, decimals = 0) {
  return (
    <div className="metric" key={label}>
      <span className="metric-label">{label}</span>
      <span className="metric-value">
        {value === null ? '—' : value.toFixed(decimals)}
        <small>{value === null ? '' : unit}</small>
      </span>
    </div>
  );
}

export default function App() {
  const supported = typeof navigator !== 'undefined' && 'bluetooth' in navigator;
  const secure = typeof window === 'undefined' || window.isSecureContext;

  const connectionsRef = useRef<Map<string, TrainerConnection>>(new Map());
  const mountedRef = useRef(true);
  const logIdRef = useRef(0);
  const logEndRef = useRef<HTMLDivElement | null>(null);

  const [page, setPage] = useState<'connect' | 'courses' | 'training'>(() => {
    const p = new URLSearchParams(window.location.search).get('page');
    return p === 'courses' || p === 'training' ? p : 'connect';
  });
  const [trainingWorkout, setTrainingWorkout] = useState<{ workout: WorkoutSummary; detail: WorkoutDetail } | null>(null);
  const [devices, setDevices] = useState<DeviceSnapshot[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busyMode, setBusyMode] = useState<ScanMode | null>(null);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [initializing, setInitializing] = useState(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      for (const connection of connectionsRef.current.values()) void connection.disconnect();
      connectionsRef.current.clear();
    };
  }, []);

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ block: 'nearest' });
  }, [logs]);

  // Deep link for development / testing: ?page=training&workout=/workouts/data/2/2.json
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('page') !== 'training' || trainingWorkout) return;
    const url = params.get('workout');
    if (!url) return;
    let cancelled = false;
    void (async () => {
      try {
        const manifest = await loadCourseManifest();
        const summary = manifest.categories.flatMap((c) => c.workouts).find((w) => w.detailUrl === url);
        if (!summary || cancelled) return;
        const detail = await loadWorkoutDetail(url);
        if (!cancelled) setTrainingWorkout({ workout: summary, detail });
      } catch (e) {
        pushLog('error', String(e));
      }
    })();
    return () => { cancelled = true; };
  }, [trainingWorkout]);

  const pushLog = useCallback((level: LogLevel, message: string) => {
    if (!mountedRef.current) return;
    setLogs((prev) => [...prev.slice(-199), { id: ++logIdRef.current, time: Date.now(), level, message }]);
  }, []);

  const upsertDevice = (snapshot: DeviceSnapshot) => {
    if (!mountedRef.current) return;
    setDevices((prev) => {
      const index = prev.findIndex((d) => d.id === snapshot.id);
      if (index === -1) return [...prev, snapshot];
      const next = [...prev];
      next[index] = snapshot;
      return next;
    });
  };

  const connect = async (mode: ScanMode) => {
    if (busyMode) return;
    setBusyMode(mode);
    setError(null);
    const connection = new TrainerConnection();
    try {
      const result = await connection.connect(mode, {
        onLog: pushLog,
        onSnapshot: upsertDevice,
        onDisconnected: () => { /* snapshot updates carry the connected flag */ }
      });
      const previous = devices.find((d) => d.id === result.id);
      if (previous?.connected) {
        await connection.disconnect();
        upsertDevice(previous); // restore the original snapshot for this device
        pushLog('warn', `设备 ${result.name} 已连接，忽略重复连接。`);
        return;
      }
      connectionsRef.current.set(result.id, connection);
      setSelectedId(result.id);
      upsertDevice(result);
      pushLog('success', `${result.name} 已加入设备列表。`);
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      setError(message);
      pushLog('error', message);
    } finally {
      if (mountedRef.current) setBusyMode(null);
    }
  };

  const disconnectDevice = async (id: string) => {
    const connection = connectionsRef.current.get(id);
    connectionsRef.current.delete(id);
    if (connection) await connection.disconnect();
    setDevices((prev) => prev.filter((d) => d.id !== id));
    setSelectedId((prev) => (prev === id ? null : prev));
  };

  const disconnectAll = async () => {
    for (const id of [...connectionsRef.current.keys()]) await disconnectDevice(id);
  };

  const initializeControl = async () => {
    const selected = devices.find((d) => d.id === selectedId);
    const connection = selectedId ? connectionsRef.current.get(selectedId) : null;
    if (!connection || !selected) return;
    setInitializing(true);
    try {
      await connection.initializeControlPoint();
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      setError(message);
      pushLog('error', message);
    } finally {
      setInitializing(false);
    }
  };

  const selected = devices.find((d) => d.id === selectedId) ?? devices[0] ?? null;
  const trainerConnected = devices.some((d) => d.roles.some((r) => r.role === 'trainer'));
  const connectedRoles = useMemo(
    () => new Set(devices.flatMap((d) => d.roles.map((r) => r.role))),
    [devices]
  );
  const canInitialize = !!selected?.services.some((s) =>
    s.characteristics.some((c) => c.uuid.endsWith('2ad9') && c.write)
  );

  const trainerDevice = devices.find((d) => d.roles.some((r) => r.role === 'trainer')) ?? null;
  const trainerConnection = trainerDevice ? connectionsRef.current.get(trainerDevice.id) ?? null : null;
  const heartRateDevice = devices.find((d) => d.roles.some((r) => r.role === 'heartRate')) ?? null;
  const cadenceDevice = devices.find((d) => d.roles.some((r) => r.role === 'cadence')) ?? null;
  const speedDevice = devices.find((d) => d.roles.some((r) => r.role === 'speed')) ?? null;

  const startTraining = (workout: WorkoutSummary, detail: WorkoutDetail) => {
    if (!trainerConnection) {
      setError('骑行台连接已断开，请返回连接页重新连接。');
      pushLog('error', '无法开始训练：骑行台未连接。');
      return;
    }
    setTrainingWorkout({ workout, detail });
    setPage('training');
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true"><span className="wheel" /><span className="wheel" /><span className="frame" /></div>
          <div>
            <h1>Mileage</h1>
            <p>
              {page === 'connect' ? '第 1 步 · 连接骑行台与外设' : page === 'courses' ? '第 2 步 · 选择课程' : '第 3 步 · 训练中'}
            </p>
          </div>
        </div>
        <div className={`status-pill ${trainerConnected ? 'online' : ''}`}>
          <span className="dot" />
          {trainerConnected ? '骑行台已就绪' : '等待骑行台'}
        </div>
      </header>

      {(!supported || !secure) && (
        <div className="alert" role="alert">
          <strong>环境提示：</strong>
          {!secure && 'Web Bluetooth 需要 HTTPS 或 localhost；'}
          {!supported && '当前浏览器不支持 Web Bluetooth，建议使用桌面版 Chrome / Edge 或 Android Chrome。'}
        </div>
      )}

      {page === 'training' && trainingWorkout ? (
        <TrainingPage
          workout={trainingWorkout.workout}
          detail={trainingWorkout.detail}
          trainer={trainerDevice}
          heartRateDevice={heartRateDevice}
          cadenceDevice={cadenceDevice}
          speedDevice={speedDevice}
          onEnableErg={async () => {
            if (!trainerConnection) throw new Error('骑行台未连接，无法启用 ERG 模式。');
            await trainerConnection.enableErgMode();
          }}
          onSetErgPower={async (watts) => {
            if (!trainerConnection) throw new Error('骑行台未连接，无法设置目标功率。');
            await trainerConnection.setErgTargetPower(watts);
          }}
          onDisableErg={async () => { await trainerConnection?.disableErgMode(); }}
          onExit={() => { setPage('courses'); setTrainingWorkout(null); }}
          onLog={pushLog}
        />
      ) : page === 'courses' ? (
        <CoursesPage
          onBack={() => setPage('connect')}
          connectedCount={devices.length}
          onStartTraining={startTraining}
        />
      ) : (
        <main className="layout">
          <section className="card hero-card">
            <div className="hero-copy">
              <span className="eyebrow">必选项 · 骑行台</span>
              <h2>{trainerConnected ? '骑行台已连接' : '先连接骑行台'}</h2>
              <p>
                识别 FTMS、Cycling Power、Tacx FEC、Wahoo 等协议的智能骑行台。
                连接成功后即可点击下方“下一步”进入课程列表；心率带、功率计等可按需要继续添加。
              </p>
              <div className="actions">
                <button className="btn primary" onClick={() => connect('trainers')} disabled={!!busyMode || !supported || !secure}>
                  {busyMode === 'trainers' ? '扫描中…' : trainerConnected ? '重新扫描骑行台' : '扫描骑行台'}
                </button>
                <button className="btn ghost" onClick={() => connect('all')} disabled={!!busyMode || !supported || !secure}>
                  {busyMode === 'all' ? '扫描中…' : '扫描所有 BLE 设备'}
                </button>
              </div>
              {error && <p className="error-text" role="alert">{error}</p>}
            </div>
            <div className="hero-badge" aria-hidden="true">
              <div className="pulse-ring" /><div className="pulse-core">BLE</div>
            </div>
          </section>

          <section className="card">
            <div className="card-heading compact">
              <div>
                <span className="eyebrow">可选项 · 其他外设</span>
                <h2>传感器与外设</h2>
              </div>
              <span className="muted">已连接 {devices.length} 台设备</span>
            </div>
            <div className="peripheral-grid">
              {PERIPHERALS.map((p) => {
                const isConnected = connectedRoles.has(p.role);
                const owners = devices.filter((d) => d.roles.some((r) => r.role === p.role));
                return (
                  <div className={`peripheral ${isConnected ? 'connected' : ''}`} key={p.role}>
                    <span className="peripheral-icon">{p.icon}</span>
                    <div className="peripheral-copy">
                      <strong>{p.label}</strong>
                      <small>{isConnected ? owners.map((d) => d.name).join('、') : p.hint}</small>
                    </div>
                    <span className="peripheral-state">{isConnected ? '已连接' : '可选'}</span>
                    {!isConnected && (
                      <button className="btn tiny" onClick={() => connect(p.mode)} disabled={!!busyMode} type="button">
                        {busyMode === p.mode ? '…' : '连接'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {devices.length > 0 && (
            <section className="card">
              <div className="card-heading compact">
                <div>
                  <span className="eyebrow">连接状态</span>
                  <h2>设备列表</h2>
                </div>
                <button className="btn tiny danger" onClick={disconnectAll} type="button">全部断开</button>
              </div>
              <div className="device-tabs">
                {devices.map((d) => (
                  <button
                    key={d.id}
                    className={selected?.id === d.id ? 'device-tab active' : 'device-tab'}
                    onClick={() => setSelectedId(d.id)}
                    type="button"
                  >
                    <span className="dot" />
                    <strong>{d.name}</strong>
                    <small>{d.roles.map((r) => r.label).join(' / ') || '未识别'}</small>
                    <span
                      className="tab-close"
                      role="button"
                      tabIndex={0}
                      aria-label={`断开 ${d.name}`}
                      onClick={(e) => { e.stopPropagation(); void disconnectDevice(d.id); }}
                      onKeyDown={(e) => { if (e.key === 'Enter') void disconnectDevice(d.id); }}
                    >×</span>
                  </button>
                ))}
              </div>

              {selected && (
                <div className="selected-device">
                  <div className="role-list">
                    {selected.roles.map((role) => (
                      <div className="role" key={`${role.role}-${role.label}`}>
                        <span className="role-icon">{role.role === 'heartRate' ? '♥' : role.role === 'power' ? '⚡' : '◉'}</span>
                        <div><strong>{role.label}</strong><small>{role.protocol} · {role.evidence}</small></div>
                      </div>
                    ))}
                  </div>
                  <div className="info-grid">
                    <div><span>厂商</span><strong>{selected.info.manufacturer ?? '—'}</strong></div>
                    <div><span>型号</span><strong>{selected.info.model ?? '—'}</strong></div>
                    <div><span>序列号</span><strong>{selected.info.serial ?? '—'}</strong></div>
                    <div><span>固件</span><strong>{selected.info.firmware ?? '—'}</strong></div>
                  </div>
                  <div className="metrics-grid">
                    {metricCard('功率', selected.metrics.power, 'W')}
                    {metricCard('踏频', selected.metrics.cadence, 'rpm')}
                    {metricCard('速度', selected.metrics.speed, 'km/h', 1)}
                    {metricCard('心率', selected.metrics.heartRate, 'bpm')}
                    {metricCard('电量', selected.metrics.battery, '%')}
                  </div>
                  {canInitialize && (
                    <button className="btn outline" onClick={initializeControl} disabled={initializing || !selected.connected} type="button">
                      {initializing ? '发送中…' : '发送 MyWhoosh FTMS 初始化序列'}
                    </button>
                  )}
                  <details>
                    <summary className="details-summary">GATT 服务与特征值（{selected.services.length}）</summary>
                    <div className="service-list">
                      {selected.services.map((service) => (
                        <div className="service" key={service.uuid}>
                          <div className="service-title"><code>{shortUuid(service.uuid)}</code><span>{service.name ?? '厂商自定义服务'}</span></div>
                          <div className="char-list">
                            {service.characteristics.map((c) => (
                              <div className="char" key={c.uuid}>
                                <code>{shortUuid(c.uuid)}</code><span>{c.name ?? '自定义特征值'}</span>
                                <span className="flags">
                                  {c.read && <i title="read">R</i>}{c.write && <i title="write">W</i>}
                                  {c.notify && <i title="notify">N</i>}{c.indicate && <i title="indicate">I</i>}
                                  {c.subscribed && <b>已订阅</b>}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </details>
                </div>
              )}
            </section>
          )}

          <section className="card">
            <details>
              <summary className="details-summary"><strong>连接日志（{logs.length}）</strong></summary>
              <div className="log-box" aria-live="polite">
                {logs.map((log) => (
                  <div className={`log log-${log.level}`} key={log.id}>
                    <time>{new Date(log.time).toLocaleTimeString()}</time>
                    <span className="log-level">{LEVEL_LABEL[log.level]}</span>
                    <span>{log.message}</span>
                  </div>
                ))}
                <div ref={logEndRef} />
              </div>
            </details>
          </section>

          <div className="next-bar">
            <div>
              <strong>{trainerConnected ? '外设已就绪' : '骑行台为必选项'}</strong>
              <p className="muted">
                {trainerConnected ? `已连接 ${devices.length} 台设备，可以继续选择课程。` : '请先连接一台骑行台，其他外设可稍后补充。'}
              </p>
            </div>
            <button className="btn primary next" onClick={() => setPage('courses')} disabled={!trainerConnected}>
              下一步：选择课程 →
            </button>
          </div>

          <p className="footnote">
            PWA 通过 Web Bluetooth 实现 BLE 部分。MyWhoosh 的 ANT+ USB 与 Wahoo DirCon 依赖原生驱动 / 网络协议，浏览器环境无法直接复现。
          </p>
        </main>
      )}
    </div>
  );
}
