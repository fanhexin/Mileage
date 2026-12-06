import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Gauge,
  HeartPulse,
  Minus,
  Pause,
  Play,
  Plus,
  Smartphone,
  Square,
  Zap
} from 'lucide-react';
import PowerChart from '@/components/PowerChart';
import RideSummaryDialog from '@/components/RideSummaryDialog';
import TrainerConnectDialog from '@/components/TrainerConnectDialog';
import StravaBindDialog from '@/components/StravaBindDialog';
import type { RideSummaryData } from '@/components/RideSummaryDialog';
import { buildTcx } from './lib/tcx';
import type { RideSample } from './lib/tcx';
import { loadStravaConnection, uploadRideToStrava } from './lib/strava';
import type { StravaConnection } from './lib/strava';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { buildTimeline, formatClock, formatDuration, stepTypeLabel } from './lib/courses';
import { zoneColor } from './lib/zones';
import { estimateSpeedKmh, isPedaling as computePedaling, normalizedPower, trainingStressScore } from './lib/physics';
import { enableScreenWakeLock, startTicker } from './lib/keepalive';
import { isGattBusyError } from './lib/bluetooth';
import type { WorkoutDetail, WorkoutSummary } from './lib/courses';
import type { DeviceSnapshot, LogLevel } from './lib/types';
import { tr } from './lib/i18n';

type Phase = 'idle' | 'running' | 'paused' | 'finished';

/** MyWhoosh-style compact duration: 1:30 for sub-minute precision, 3 min for whole minutes. */
function formatStepDuration(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const mins = Math.floor(total / 60);
  if (total % 60 === 0) return `${mins} ${tr('分钟')}`;
  return `${mins}:${String(total % 60).padStart(2, '0')}`;
}

/** Route into a shadcn `Badge` variant based on the zone colour. */
function zoneBadgeClass(pct: number) {
  if (pct >= 106) return 'border-red-500/40 bg-red-500/15 text-red-300';
  if (pct >= 91) return 'border-orange-500/40 bg-orange-500/15 text-orange-300';
  if (pct >= 76) return 'border-yellow-500/40 bg-yellow-500/15 text-yellow-300';
  return 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300';
}

export default function TrainingPage({
  workout,
  detail,
  trainer,
  trainerBusy,
  heartRateStrap,
  heartRateBusy,
  heartRateDevice,
  cadenceDevice,
  speedDevice,
  ftp,
  weightKg,
  autoStart = false,
  stravaConnected,
  onStravaConnected,
  onConnectTrainer,
  onDisconnectTrainer,
  onConnectHeartRate,
  isTrainerAlive,
  onEnableErg,
  onSetErgPower,
  onDisableErg,
  onExit,
  onLog
}: {
  workout: WorkoutSummary;
  detail: WorkoutDetail;
  trainer: DeviceSnapshot | null;
  trainerBusy: boolean;
  heartRateStrap: DeviceSnapshot | null;
  heartRateBusy: boolean;
  heartRateDevice?: DeviceSnapshot | null;
  cadenceDevice?: DeviceSnapshot | null;
  speedDevice?: DeviceSnapshot | null;
  ftp: number;
  weightKg: number;
  autoStart?: boolean;
  stravaConnected: boolean;
  onStravaConnected: (conn: StravaConnection) => void;
  onConnectTrainer: () => void;
  onDisconnectTrainer: () => void;
  onConnectHeartRate: () => void;
  isTrainerAlive: () => boolean;
  onEnableErg: () => Promise<void>;
  onSetErgPower: (watts: number) => Promise<void>;
  onDisableErg: () => Promise<void>;
  onExit: () => void;
  onLog: (level: LogLevel, message: string) => void;
}) {
  const timeline = useMemo(() => buildTimeline(detail), [detail]);
  const totalSec = timeline.length ? timeline[timeline.length - 1].endSec : Number(detail.Time) || 0;

  const [phase, setPhase] = useState<Phase>('idle');
  const [elapsed, setElapsed] = useState(0);
  const [intensityPct, setIntensityPct] = useState(100);
  const [ergReady, setErgReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [ergNonce, setErgNonce] = useState(0);
  const [linkLost, setLinkLost] = useState(false);
  const [reconnectOpen, setReconnectOpen] = useState(false);
  const [summary, setSummary] = useState<RideSummaryData | null>(null);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [stravaDialogOpen, setStravaDialogOpen] = useState(false);
  const [stravaUpload, setStravaUpload] = useState<{ status: 'idle' | 'uploading' | 'done' | 'error'; message?: string; activityId?: number | null }>({ status: 'idle' });

  const stepListRef = useRef<HTMLDivElement | null>(null);
  const activeStepRef = useRef<HTMLDivElement | null>(null);
  const elapsedRef = useRef(0);
  const startedAtRef = useRef(Date.now());
  const lastTargetRef = useRef(-1);
  const ergBusyRetryRef = useRef(0);
  const statsRef = useRef({
    seconds: 0,
    powerSum: 0,
    kj: 0,
    max: 0,
    distanceKm: 0,
    heartRateSum: 0,
    heartRateSeconds: 0,
    heartRateMax: 0,
    cadenceSum: 0,
    cadenceSeconds: 0,
    powerSamples: [] as number[],
    sampleSecond: -1,
    samplePowerSum: 0,
    sampleCount: 0,
    samples: [] as RideSample[]
  });
  const targetPowerRef = useRef(0);
  const ergReadyRef = useRef(false);
  const linkLostRef = useRef(false);
  const phaseRef = useRef<Phase>('idle');
  const aliveRef = useRef(isTrainerAlive);
  aliveRef.current = isTrainerAlive;
  const lastResendRef = useRef(0);
  const setPowerRef = useRef(onSetErgPower);
  setPowerRef.current = onSetErgPower;

  const actualPower = trainer?.metrics.power ?? null;
  const heartRate = heartRateDevice?.metrics.heartRate ?? trainer?.metrics.heartRate ?? null;
  const cadence = trainer?.metrics.cadence ?? cadenceDevice?.metrics.cadence ?? null;
  const measuredSpeed = trainer?.metrics.speed ?? speedDevice?.metrics.speed ?? null;
  const actualPowerRef = useRef(actualPower);
  actualPowerRef.current = actualPower;
  const heartRateRef = useRef(heartRate);
  heartRateRef.current = heartRate;
  const cadenceRef = useRef(cadence);
  cadenceRef.current = cadence;

  const currentStep = useMemo(
    () => timeline.find((s) => elapsed < s.endSec) ?? timeline[timeline.length - 1] ?? null,
    [timeline, elapsed]
  );
  const nextStep = currentStep ? timeline[currentStep.index + 1] ?? null : null;

  // Keep the current interval visible as the workout advances.
  useEffect(() => {
    const list = stepListRef.current;
    const row = activeStepRef.current;
    if (!list || !row) return;
    const listRect = list.getBoundingClientRect();
    const rowRect = row.getBoundingClientRect();
    const target = list.scrollTop + (rowRect.top - listRect.top) - list.clientHeight / 2 + rowRect.height / 2;
    list.scrollTo({ top: Math.max(0, target), behavior: 'smooth' });
  }, [currentStep?.index]);


  // The manifest only carries a downsampled preview curve; the training chart
  // rebuilds the exact step curve from the loaded workout detail.
  const fullCurve = useMemo(() => {
    const points: [number, number][] = [];
    for (const step of timeline) {
      points.push([step.startSec, step.startPower * 100]);
      points.push([step.endSec, step.endPower * 100]);
    }
    return points;
  }, [timeline]);

  let targetWatts = 0;
  if (currentStep) {
    const ratio = currentStep.durationSec > 0
      ? Math.min(1, Math.max(0, (elapsed - currentStep.startSec) / currentStep.durationSec))
      : 1;
    const fraction = currentStep.startPower + (currentStep.endPower - currentStep.startPower) * ratio;
    targetWatts = Math.max(0, Math.round(fraction * ftp * (intensityPct / 100)));
  }
  targetPowerRef.current = targetWatts;
  ergReadyRef.current = ergReady;
  phaseRef.current = phase;

  const targetPct = ftp > 0 ? (targetWatts / ftp) * 100 : 0;
  const stepRemaining = currentStep ? Math.max(0, currentStep.endSec - elapsed) : 0;
  const overallProgress = totalSec > 0 ? Math.min(100, (elapsed / totalSec) * 100) : 0;

  // Training clock driven by a Web Worker so background tabs keep advancing
  // (main-thread timers are throttled when the tab is hidden).
  useEffect(() => {
    if (phase !== 'running') return;
    let last = Date.now();
    const stop = startTicker((now) => {
      const dt = Math.max(0, (now - last) / 1000);
      last = now;

      const power = actualPowerRef.current ?? 0;
      const hr = heartRateRef.current;
      const cadence = cadenceRef.current;
      const isPedaling = computePedaling(cadence, power);

      // The workout clock follows wall time while the session is running, like a
      // bike computer: coasting or soft-pedalling must not make a 90-minute course
      // take longer than 90 minutes. Only an explicit pause / lost link stops it.
      elapsedRef.current += dt;
      setElapsed(elapsedRef.current);

      const stats = statsRef.current;
      stats.seconds += dt;
      stats.powerSum += power * dt;
      stats.kj += (power * dt) / 1000;
      stats.max = Math.max(stats.max, power);

      if (hr !== null) {
        stats.heartRateSum += hr * dt;
        stats.heartRateSeconds += dt;
        stats.heartRateMax = Math.max(stats.heartRateMax, hr);
      }
      if (cadence !== null) {
        stats.cadenceSum += cadence * dt;
        stats.cadenceSeconds += dt;
      }

      const second = Math.floor(stats.seconds);
      if (second !== stats.sampleSecond) {
        if (stats.sampleSecond >= 0) {
          const sampleAvg = stats.samplePowerSum / Math.max(1, stats.sampleCount);
          stats.powerSamples.push(sampleAvg);
          stats.samples.push({
            t: stats.sampleSecond,
            power: sampleAvg,
            heartRate: hr,
            cadence,
            distanceKm: stats.distanceKm
          });
        }
        stats.sampleSecond = second;
        stats.samplePowerSum = 0;
        stats.sampleCount = 0;
      }
      stats.samplePowerSum += power;
      stats.sampleCount += 1;

      // Distance only accrues while the rider is actually turning the pedals.
      const instantSpeed = isPedaling
        ? (measuredSpeed ?? estimateSpeedKmh(power || targetPowerRef.current, weightKg))
        : 0;
      stats.distanceKm += (instantSpeed / 3.6) * dt / 1000;

      // The BLE link can drop after a phone lock / long background stay.
      if (!aliveRef.current()) {
        markTrainerLost();
        return;
      }

      // Re-send the ERG target every 3 s from the worker tick so a hidden tab keeps
      // driving the trainer even when main-thread timers are throttled.
      if (ergReadyRef.current && now - lastResendRef.current >= 3000) {
        lastResendRef.current = now;
        void setPowerRef.current(Math.max(0, Math.round(targetPowerRef.current))).catch((error) => {
          // A busy GATT link is transient on Android; only a real write failure means the trainer is gone.
          if (!isGattBusyError(error)) markTrainerLost();
        });
      }
    }, 250);
    return stop;
  }, [phase, measuredSpeed, weightKg]);

  // Keep the phone screen on while the session is running.
  useEffect(() => {
    if (phase !== 'running') {
      setWakeLockActive(false);
      return;
    }
    let dispose: (() => void) | null = null;
    let cancelled = false;
    void enableScreenWakeLock((active) => {
      if (!cancelled) setWakeLockActive(active);
    }).then((release) => {
      if (cancelled) release();
      else dispose = release;
    });
    return () => {
      cancelled = true;
      dispose?.();
      setWakeLockActive(false);
    };
  }, [phase]);

  // Coming back to the tab: resync the clock and force one ERG write.
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      setElapsed(elapsedRef.current);
      lastTargetRef.current = -1;
      setErgNonce((value) => value + 1);
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  // Finish when the workout timeline is completed.
  useEffect(() => {
    if (phase !== 'running' || !totalSec || elapsed < totalSec) return;
    setPhase('finished');
    void setPowerRef.current(0).catch((e) => onLog('error', String(e)));
    setSummary(buildSummary());
    setSummaryOpen(true);
    onLog('success', `Workout complete: ${workout.name}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [elapsed, totalSec, phase, workout.name, onLog]);

  // ERG target writes whenever the target changes.
  useEffect(() => {
    if (phase !== 'running' || !ergReady) return;
    const watts = Math.max(0, Math.round(targetWatts));
    if (watts === lastTargetRef.current) return;
    let cancelled = false;
    void setPowerRef.current(watts)
      .then(() => { if (!cancelled) { lastTargetRef.current = watts; ergBusyRetryRef.current = 0; } })
      .catch((e) => {
        if (cancelled) return;
        if (isGattBusyError(e)) {
          // Transient on every Chrome build: keep the current target and retry shortly.
          onLog('warn', `ERG 写入繁忙，稍后重发：${String(e)}`);
          if (ergBusyRetryRef.current < 3) {
            ergBusyRetryRef.current += 1;
            window.setTimeout(() => {
              if (cancelled) return;
              void setPowerRef.current(watts)
                .then(() => { lastTargetRef.current = watts; ergBusyRetryRef.current = 0; })
                .catch(() => { onLog('warn', 'ERG 重发仍未成功，等待下一次保活重发。'); });
            }, 350);
          }
          return;
        }
        setError(String(e));
        onLog('error', String(e));
      });
    return () => { cancelled = true; };
  }, [phase, ergReady, targetWatts, ergNonce, onLog]);

  const resetStats = () => {
    statsRef.current = {
      seconds: 0,
      powerSum: 0,
      kj: 0,
      max: 0,
      distanceKm: 0,
      heartRateSum: 0,
      heartRateSeconds: 0,
      heartRateMax: 0,
      cadenceSum: 0,
      cadenceSeconds: 0,
      powerSamples: [],
      sampleSecond: -1,
      samplePowerSum: 0,
      sampleCount: 0,
      samples: []
    };
  };

  const buildSummary = (): RideSummaryData => {
    const stats = statsRef.current;
    // Flush the partially sampled second before computing normalized power.
    const samples = [...stats.powerSamples];
    if (stats.sampleCount > 0) samples.push(stats.samplePowerSum / stats.sampleCount);
    const np = normalizedPower(samples);
    const durationSec = stats.seconds;
    return {
      workoutName: workout.name,
      startedAt: startedAtRef.current,
      finishedAt: Date.now(),
      durationSec,
      distanceKm: stats.distanceKm,
      avgPower: durationSec > 0 ? Math.round(stats.powerSum / durationSec) : 0,
      normalizedPower: np,
      maxPower: Math.round(stats.max),
      avgHeartRate: stats.heartRateSeconds > 2 ? Math.round(stats.heartRateSum / stats.heartRateSeconds) : null,
      maxHeartRate: stats.heartRateMax > 0 ? Math.round(stats.heartRateMax) : null,
      avgCadence: (() => {
        if (stats.cadenceSeconds > 2) return Math.round(stats.cadenceSum / stats.cadenceSeconds);
        // Fallback: average the per-second cadence samples if the accumulator missed frames.
        const values = stats.samples.map((s) => s.cadence).filter((c): c is number => typeof c === 'number');
        if (!values.length) return null;
        return Math.round(values.reduce((sum, c) => sum + c, 0) / values.length);
      })(),
      kj: stats.kj,
      tss: trainingStressScore(np, durationSec, ftp),
      intensityFactor: ftp > 0 ? np / ftp : 0,
      ftp,
      planned: {
        tss: workout.tss,
        intensityFactor: workout.intensityFactor,
        kj: workout.kj,
        durationSec: totalSec
      },
      samples: stats.samples
    };
  };

  const markTrainerLost = () => {
    if (linkLostRef.current) return;
    linkLostRef.current = true;
    setLinkLost(true);
    setPhase('paused');
    setError(tr('骑行台连接已断开，ERG 已停止。'));
    setReconnectOpen(true);
    onLog('warn', '检测到骑行台连接丢失，训练已暂停。');
  };

  const start = async () => {
    setError(null);
    try {
      await onEnableErg();
      setErgReady(true);
      elapsedRef.current = 0;
      startedAtRef.current = Date.now();
      resetStats();
      setStravaUpload({ status: 'idle' });
      linkLostRef.current = false;
      setLinkLost(false);
      lastTargetRef.current = -1;
      setElapsed(0);
      setPhase('running');
      onLog('success', 'ERG enabled, following the workout power curve.');
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      setError(message);
      onLog('error', message);
    }
  };
  const startRef = useRef(start);
  startRef.current = start;

  // Deep-link / “开始训练” entry starts the session automatically.
  const autoStartedRef = useRef(false);
  useEffect(() => {
    if (!autoStart || autoStartedRef.current) return;
    autoStartedRef.current = true;
    void startRef.current();
  }, [autoStart]);

  const pause = async () => {
    setPhase('paused');
    try {
      await setPowerRef.current(0);
      lastTargetRef.current = 0;
    } catch (e) { onLog('error', String(e)); }
  };

  const resume = () => {
    lastTargetRef.current = -1;
    setPhase('running');
  };

  const finish = async (showSummary = true) => {
    setPhase('finished');
    try {
      await setPowerRef.current(0);
      await onDisableErg();
    } catch (e) { onLog('error', String(e)); }
    if (showSummary && elapsedRef.current >= 10) {
      setSummary(buildSummary());
      setSummaryOpen(true);
    }
  };

  const exit = async () => {
    setPhase('finished');
    try {
      await setPowerRef.current(0);
      await onDisableErg();
    } catch (e) { onLog('error', String(e)); }
    onExit();
  };

  const resumeAfterReconnect = async () => {
    setReconnectOpen(false);
    setError(null);
    try {
      await onEnableErg();
      setErgReady(true);
      ergReadyRef.current = true;
      lastTargetRef.current = -1;
      linkLostRef.current = false;
      setLinkLost(false);
      setPhase('running');
      onLog('success', 'Trainer reconnected, training resumed.');
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      setError(message);
      setReconnectOpen(true);
      onLog('error', message);
    }
  };

  const uploadToStrava = async () => {
    if (!summary) return;
    const conn = loadStravaConnection();
    if (!conn) {
      setStravaUpload({ status: 'error', message: 'Strava is not linked.' });
      return;
    }
    setStravaUpload({ status: 'uploading' });
    try {
      const tcx = buildTcx({
        startTime: new Date(summary.startedAt),
        samples: summary.samples,
        totalSec: summary.durationSec,
        distanceKm: summary.distanceKm,
        calories: Math.round(summary.kj * 0.239),
        avgHeartRate: summary.avgHeartRate,
        maxHeartRate: summary.maxHeartRate,
        name: workout.name
      });
      const result = await uploadRideToStrava(conn, tcx, {
        name: `${workout.name} · Mileage`,
        description: `Mileage ERG 训练 · TSS ${Math.round(summary.tss)} · IF ${summary.intensityFactor.toFixed(2)}`,
        externalId: `mileage-${summary.startedAt}`
      });
      setStravaUpload({ status: 'done', activityId: result.activityId });
      onLog('success', `已上传到 Strava：活动 #${result.activityId ?? result.uploadId}`);
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      setStravaUpload({ status: 'error', message });
      onLog('error', `Strava 上传失败：${message}`);
    }
  };

  const phaseLabel = tr({ idle: '准备开始', running: '训练中', paused: '已暂停', finished: '已完成' }[phase]);
  const phaseVariant = phase === 'running' ? 'default' : phase === 'paused' ? 'secondary' : 'outline';

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-3 px-3 py-4 pb-28 sm:gap-4 sm:px-6 sm:py-6">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold tracking-tight sm:text-2xl">{workout.name}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            <Badge variant={phaseVariant as 'default'}>{phaseLabel}</Badge>
            <span>{formatDuration(totalSec)}</span>
            <span>· TSS {Math.round(workout.tss)}</span>
            <span>· IF {workout.intensityFactor.toFixed(2)}</span>
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <Badge variant="outline" className="gap-1">
            <Zap className="size-3" />
            {ergReady ? tr('ERG 已启用') : tr('ERG 待启用')}
          </Badge>
          {wakeLockActive && (
            <Badge variant="secondary" className="gap-1">
              <Smartphone className="size-3" />
              {tr('屏幕常亮')}
            </Badge>
          )}
        </div>
      </div>

      {linkLost ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          <span>{tr('骑行台连接已断开，ERG 已停止。')}</span>
          <Button size="sm" variant="outline" onClick={() => setReconnectOpen(true)}>{tr('重新连接骑行台')}</Button>
        </div>
      ) : (error || !trainer) && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {error ?? tr('未检测到已连接的骑行台，ERG 控制不可用。')}
        </div>
      )}

      <Card>
        <CardContent className="grid grid-cols-2 gap-3 pt-4">
          <div>
            <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{tr('实际功率')}</p>
            <p className="text-4xl leading-none font-semibold tabular-nums sm:text-5xl">
              {actualPower ?? '—'}
              <span className="ml-1 text-xs font-normal text-muted-foreground">W</span>
            </p>
          </div>
          <div className="text-right">
            <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{tr('目标功率')}</p>
            <div className="flex items-baseline justify-end gap-2">
              <Badge variant="outline" className={zoneBadgeClass(targetPct)}>{targetPct.toFixed(0)}% FTP</Badge>
              <p className="text-4xl leading-none font-semibold tabular-nums text-primary sm:text-5xl">
                {targetWatts}
                <span className="ml-1 text-xs font-normal text-muted-foreground">W</span>
              </p>
            </div>
          </div>
        </CardContent>
        <CardContent className="grid grid-cols-2 gap-2">
          <div className="rounded-lg border bg-muted/30 p-2.5">
            <p className="flex items-center gap-1 text-[10px] uppercase tracking-wide text-muted-foreground">
              <Gauge className="size-3.5" />{tr('踏频')}
            </p>
            <p className="mt-0.5 text-3xl leading-none font-semibold tabular-nums sm:text-4xl">
              {cadence ?? '—'}
              <span className="ml-1 text-[11px] font-normal text-muted-foreground">rpm</span>
            </p>
          </div>
          <div className="rounded-lg border bg-muted/30 p-2.5">
            <p className="flex items-center gap-1 text-[10px] uppercase tracking-wide text-muted-foreground">
              <HeartPulse className="size-3.5" />{tr('心率')}
            </p>
            <p className="mt-0.5 text-3xl leading-none font-semibold tabular-nums sm:text-4xl">
              {heartRate ?? '—'}
              <span className="ml-1 text-[11px] font-normal text-muted-foreground">bpm</span>
            </p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-baseline gap-2">
              <CardTitle className="text-sm">{tr('课程进度')}</CardTitle>
              <span className="text-xs tabular-nums text-muted-foreground">
                {tr('剩余 {value}', { value: formatClock(totalSec - elapsed) })}
              </span>
            </div>
            <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
              {formatClock(elapsed)} / {formatClock(totalSec)} · {overallProgress.toFixed(0)}%
            </span>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <PowerChart
            points={fullCurve}
            height={150}
            elapsed={elapsed}
            totalSec={totalSec}
            targetPct={targetPct}
          />
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
            <span className="tabular-nums">
              {tr('当前 #{index} {type}', {
                index: currentStep ? currentStep.index + 1 : 0,
                type: currentStep ? stepTypeLabel(currentStep.stepType) : '—'
              })}
              {currentStep ? ` · ${tr('剩余 {value}', { value: formatClock(stepRemaining) })}` : ''}
            </span>
            <span>
              {tr('下一阶段 {label}', {
                label: nextStep
                  ? `${stepTypeLabel(nextStep.stepType)} · ${Math.round(nextStep.durationSec / 60)} ${tr('分钟')}`
                  : tr('完成')
              })}
            </span>
          </div>
        </CardContent>
      </Card>

      {/* Interval list, mirroring MyWhoosh's workout panel */}
      <Card>
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between text-xs tabular-nums text-muted-foreground">
            <span>{phase === 'finished' ? timeline.length : (currentStep ? currentStep.index : timeline.length)}/{timeline.length}</span>
            <span>{formatClock(elapsed)}/{formatClock(totalSec)}</span>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div ref={stepListRef} className="max-h-60 overflow-y-auto border-y">
            {timeline.map((step) => {
              const active = currentStep?.index === step.index;
              const ramp = step.endPower > 0 && step.endPower !== step.startPower;
              const startW = Math.round(step.startPower * ftp * (intensityPct / 100));
              const endW = Math.round(step.endPower * ftp * (intensityPct / 100));
              const watts = ramp ? `${startW}–${endW} W` : `${Math.round(step.startPower * ftp * (intensityPct / 100))} W`;
              return (
                <div
                  key={step.index}
                  ref={(node) => {
                    if (active) activeStepRef.current = node;
                  }}
                  className={`flex items-center justify-between gap-3 border-l-[3px] px-3 py-1.5 text-xs tabular-nums ${active ? 'bg-muted font-semibold' : 'text-muted-foreground'}`}
                  style={{ borderLeftColor: zoneColor((ramp ? Math.max(step.startPower, step.endPower) : step.startPower) * 100) }}
                >
                  <span>{watts}</span>
                  <span>{formatStepDuration(step.durationSec)}</span>
                </div>
              );
            })}
          </div>
          <div className="flex items-center justify-between gap-2 px-3 py-2">
            <span className="text-xs text-muted-foreground">
              {tr('训练强度')} <span className="font-medium tabular-nums text-foreground">{intensityPct}%</span>
            </span>
            <div className="flex gap-1">
              <Button
                size="icon-xs"
                variant="outline"
                aria-label={tr('降低训练强度')}
                onClick={() => setIntensityPct((value) => Math.max(50, value - 5))}
              >
                <Minus />
              </Button>
              <Button
                size="icon-xs"
                variant="outline"
                aria-label={tr('提高训练强度')}
                onClick={() => setIntensityPct((value) => Math.min(150, value + 5))}
              >
                <Plus />
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Sticky primary actions, mobile-first */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 px-3 py-2.5 backdrop-blur sm:static sm:border-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-none">
        <div className="mx-auto flex w-full max-w-4xl gap-2 sm:justify-end">
          {phase === 'idle' && (
            <Button className="h-10 flex-1 sm:min-w-32 sm:flex-none" onClick={() => void start()}>
              <Play />{tr('开始训练')}
            </Button>
          )}
          {phase === 'running' && (
            <Button className="h-10 flex-1 sm:min-w-32 sm:flex-none" variant="secondary" onClick={() => void pause()}>
              <Pause />{tr('暂停')}
            </Button>
          )}
          {phase === 'paused' && (
            <Button className="h-10 flex-1 sm:min-w-32 sm:flex-none" onClick={resume}>
              <Play />{tr('继续')}
            </Button>
          )}
          {phase === 'finished' ? (
            <>
              {summary && (
                <Button className="h-10 flex-1 sm:min-w-32 sm:flex-none" variant="outline" onClick={() => setSummaryOpen(true)}>
                  <Award />{tr('训练结算')}
                </Button>
              )}
              <Button className="h-10 flex-1 sm:min-w-32 sm:flex-none" onClick={() => void exit()}>
                <CheckCircle2 />{tr('返回课程列表')}
              </Button>
            </>
          ) : (
            <Button className="h-10 sm:min-w-28" variant="outline" onClick={() => void finish()}>
              <Square />{tr('结束')}
            </Button>
          )}
        </div>
      </div>

      <TrainerConnectDialog
        open={reconnectOpen}
        onOpenChange={setReconnectOpen}
        trainer={trainer}
        trainerBusy={trainerBusy}
        heartRate={heartRateStrap}
        heartRateBusy={heartRateBusy}
        canStart={!!trainer?.connected}
        onConnectTrainer={onConnectTrainer}
        onDisconnectTrainer={onDisconnectTrainer}
        onConnectHeartRate={onConnectHeartRate}
        onStart={() => void resumeAfterReconnect()}
        title={tr('重新连接骑行台')}
        description={tr('锁屏或长时间切到后台会导致蓝牙断开。重新连接骑行台后即可继续本次训练。')}
        startLabel={tr('继续训练')}
      />

      <RideSummaryDialog
        open={summaryOpen}
        onOpenChange={setSummaryOpen}
        summary={summary}
        stravaConnected={stravaConnected}
        stravaUpload={stravaUpload}
        onUploadStrava={() => void uploadToStrava()}
        onBindStrava={() => setStravaDialogOpen(true)}
        onExit={() => { setSummaryOpen(false); void exit(); }}
      />

      <StravaBindDialog
        open={stravaDialogOpen}
        onOpenChange={setStravaDialogOpen}
        onConnected={(conn) => {
          onStravaConnected(conn);
          setStravaUpload({ status: 'idle' });
        }}
      />
    </main>
  );
}
