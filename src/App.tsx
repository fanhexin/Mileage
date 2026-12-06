import { useCallback, useEffect, useRef, useState } from 'react';
import ConnectPage from './ConnectPage';
import UnsupportedBrowserPage from './UnsupportedBrowserPage';
import { isWebBluetoothUsable } from './lib/platform';
import CoursesPage from './CoursesPage';
import ProfilePage from './ProfilePage';
import TrainingPage from './TrainingPage';
import { TrainerConnection } from './lib/bluetooth';
import { COURSE_SOURCES, loadSourceManifest, loadWorkoutDetail } from './lib/courses';
import type { WorkoutDetail, WorkoutSummary } from './lib/courses';
import type { ScanMode } from './lib/bluetooth';
import type { DeviceSnapshot, LogLevel } from './lib/types';
import { loadRiderProfile, saveRiderProfile } from './lib/profile';
import type { RiderProfile } from './lib/profile';
import { stripBase } from './lib/paths';
import { cleanStravaQuery, completeStravaCallback, isStravaCallback, loadStravaConnection } from './lib/strava';
import type { StravaConnection } from './lib/strava';
import { STRAVA_ENABLED } from './lib/features';
import { tr } from './lib/i18n';
import { UpdatePrompt } from './components/UpdatePrompt';
import './styles.css';

export default function App() {
  const supported = typeof navigator !== 'undefined' && isWebBluetoothUsable();
  const secure = typeof window === 'undefined' || window.isSecureContext;

  const connectionsRef = useRef<Map<string, TrainerConnection>>(new Map());
  const mountedRef = useRef(true);

  const [page, setPage] = useState<'connect' | 'profile' | 'courses' | 'training'>(() => {
    const p = new URLSearchParams(window.location.search).get('page');
    return p === 'profile' || p === 'courses' || p === 'training' ? p : 'connect';
  });
  const [riderProfile, setRiderProfile] = useState<RiderProfile | null>(() => loadRiderProfile());
  // Session-level FTP override: the course dialog can adjust FTP before a profile exists.
  const [sessionFtp, setSessionFtp] = useState<number | null>(null);
  const [strava, setStrava] = useState<StravaConnection | null>(() => loadStravaConnection());
  const [trainingWorkout, setTrainingWorkout] = useState<{ workout: WorkoutSummary; detail: WorkoutDetail } | null>(null);
  const [trainingAutoStart, setTrainingAutoStart] = useState(false);
  const [devices, setDevices] = useState<DeviceSnapshot[]>([]);
  const [busyMode, setBusyMode] = useState<ScanMode | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      for (const connection of connectionsRef.current.values()) void connection.disconnect();
      connectionsRef.current.clear();
    };
  }, []);

  // Deep link for development / testing: ?page=training&workout=/workouts/data/2/2.json
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('page') !== 'training' || trainingWorkout) return;
    const url = params.get('workout');
    if (!url) return;
    let cancelled = false;
    void (async () => {
      try {
        const manifests = await Promise.all(COURSE_SOURCES.map((source) => loadSourceManifest(source.id)));
        const summary = manifests
          .flatMap((manifest) => manifest.categories)
          .flatMap((c) => c.workouts)
          .find((w) => stripBase(w.detailUrl) === stripBase(url));
        if (!summary || cancelled) return;
        const detail = await loadWorkoutDetail(url);
        if (!cancelled) {
          setTrainingWorkout({ workout: summary, detail });
          setPage('training');
          if (params.get('autostart') === '1') setTrainingAutoStart(true);
        }
      } catch (e) {
        pushLog('error', String(e));
      }
    })();
    return () => { cancelled = true; };
  }, [trainingWorkout]);

  const pushLog = useCallback((level: LogLevel, message: string) => {
    if (!mountedRef.current) return;
    console.debug(`[Mileage:${level}]`, message);
  }, []);

  // Strava redirects back here with ?code=...&state=... (inside the auth popup).
  useEffect(() => {
    if (!STRAVA_ENABLED || !isStravaCallback()) return;
    let cancelled = false;
    void (async () => {
      try {
        const conn = await completeStravaCallback();
        if (conn && !cancelled) setStrava(conn);
      } catch (e) {
        pushLog('error', e instanceof Error ? e.message : String(e));
      } finally {
        if (!cancelled) {
          cleanStravaQuery();
          if (window.opener) window.setTimeout(() => window.close(), 400);
        }
      }
    })();
    return () => { cancelled = true; };
  }, [pushLog]);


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
  };

  const trainerConnected = devices.some((d) => d.roles.some((r) => r.role === 'trainer'));
  const trainerDevice = devices.find((d) => d.roles.some((r) => r.role === 'trainer')) ?? null;
  const trainerConnection = trainerDevice ? connectionsRef.current.get(trainerDevice.id) ?? null : null;
  const heartRateDevice = devices.find((d) => d.roles.some((r) => r.role === 'heartRate')) ?? null;
  const cadenceDevice = devices.find((d) => d.roles.some((r) => r.role === 'cadence')) ?? null;
  const speedDevice = devices.find((d) => d.roles.some((r) => r.role === 'speed')) ?? null;

  const startTraining = (workout: WorkoutSummary, detail: WorkoutDetail) => {
    if (!trainerConnection) {
      setError(tr('尚未连接骑行台，无法开始 ERG 训练。请返回连接页连接骑行台。'));
      pushLog('error', '无法开始训练：骑行台未连接。');
      return;
    }
    setTrainingWorkout({ workout, detail });
    setTrainingAutoStart(true);
    setPage('training');
  };

  // Header and alert share the same container width as the active page.
  const contentWidth = page === 'courses' ? 'max-w-5xl' : page === 'connect' && !supported ? 'max-w-xl' : 'max-w-4xl';

  return (
    <div className="app-shell">
      <div className={`mx-auto w-full px-3 sm:px-6 ${contentWidth}`}>
      <header className="flex items-center justify-between gap-3 py-3 pb-6 sm:pb-7">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true"><span className="wheel" /><span className="wheel" /><span className="frame" /></div>
          <div>
            <h1>Mileage</h1>
            <p>
              {page === 'connect'
                ? tr('第 1 步 · 连接骑行台与外设')
                : page === 'profile'
                  ? tr('第 2 步 · 骑行者资料')
                  : page === 'courses'
                    ? tr('第 3 步 · 选择课程')
                    : tr('第 4 步 · 训练中')}
            </p>
          </div>
        </div>
        <div className={`status-pill ${trainerConnected ? 'online' : ''}`}>
          <span className="dot" />
          {trainerConnected ? tr('骑行台已就绪') : tr('等待骑行台')}
        </div>
      </header>
      </div>

      {(!supported || !secure) && !(page === 'connect' && !supported) && (
        <div className={`mx-auto w-full px-3 sm:px-6 ${contentWidth}`}>
          <div className="alert" role="alert">
            <strong>{tr('环境提示：')}</strong>
            {!secure && tr('Web Bluetooth 需要 HTTPS 或 localhost；')}
            {!supported && tr('当前浏览器不支持 Web Bluetooth，建议使用桌面版 Chrome / Edge 或 Android Chrome。')}
          </div>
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
          ftp={riderProfile?.ftp ?? 200}
          weightKg={riderProfile?.weightKg ?? 75}
          autoStart={trainingAutoStart}
          trainerBusy={busyMode === 'trainers'}
          heartRateStrap={heartRateDevice}
          heartRateBusy={busyMode === 'heartRate'}
          onConnectTrainer={() => void connect('trainers')}
          onDisconnectTrainer={() => { if (trainerDevice) void disconnectDevice(trainerDevice.id); }}
          onConnectHeartRate={() => void connect('heartRate')}
          isTrainerAlive={() => !!trainerConnection?.connected}
          stravaConnected={!!strava}
          onStravaConnected={setStrava}
          onEnableErg={async () => {
            if (!trainerConnection) throw new Error(tr('骑行台未连接，无法启用 ERG 模式。'));
            await trainerConnection.enableErgMode();
          }}
          onSetErgPower={async (watts) => {
            if (!trainerConnection) throw new Error(tr('骑行台未连接，无法设置目标功率。'));
            await trainerConnection.setErgTargetPower(watts);
          }}
          onDisableErg={async () => { await trainerConnection?.disableErgMode(); }}
          onExit={() => { setPage('courses'); setTrainingWorkout(null); setTrainingAutoStart(false); }}
          onLog={pushLog}
        />
      ) : page === 'profile' ? (
        <ProfilePage
          onSave={(weightKg, ftp) => {
            setRiderProfile(saveRiderProfile(weightKg, ftp));
            setPage('courses');
          }}
          onBack={() => setPage('connect')}
          initialWeightKg={riderProfile?.weightKg ?? 75}
          initialFtp={riderProfile?.ftp ?? 200}
          hasProfile={!!riderProfile}
          stravaConnected={!!strava}
          onStravaConnected={setStrava}
          onSkipStrava={() => setPage('courses')}
        />
      ) : page === 'connect' && !supported ? (
        <UnsupportedBrowserPage onContinue={() => setPage(riderProfile && (!STRAVA_ENABLED || strava) ? 'courses' : 'profile')} />
      ) : page === 'courses' ? (
        <CoursesPage
          ftp={sessionFtp ?? riderProfile?.ftp ?? 200}
          onFtpChange={(ftp) => {
            setSessionFtp(ftp);
            if (riderProfile) setRiderProfile(saveRiderProfile(riderProfile.weightKg, ftp));
          }}
          trainer={trainerDevice}
          trainerBusy={busyMode === 'trainers'}
          heartRate={heartRateDevice}
          heartRateBusy={busyMode === 'heartRate'}
          onConnectTrainer={() => void connect('trainers')}
          onDisconnectTrainer={() => { if (trainerDevice) void disconnectDevice(trainerDevice.id); }}
          onConnectHeartRate={() => void connect('heartRate')}
          onStartTraining={startTraining}
        />
      ) : (
        <ConnectPage
          supported={supported}
          secure={secure}
          devices={devices}
          trainerConnected={trainerConnected}
          busyMode={busyMode}
          error={error}
          onConnect={(mode) => void connect(mode)}
          onDisconnect={(id) => void disconnectDevice(id)}
          onNext={() => setPage(riderProfile && (!STRAVA_ENABLED || strava) ? 'courses' : 'profile')}
        />
      )}
      <UpdatePrompt />
    </div>
  );
}
