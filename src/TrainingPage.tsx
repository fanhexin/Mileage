import { useEffect, useMemo, useRef, useState } from 'react';
import {
  buildTimeline,
  formatClock,
  formatDuration,
  stepTypeLabel
} from './lib/courses';
import type { DeviceSnapshot, LogLevel } from './lib/types';
import type { WorkoutDetail, WorkoutSummary } from './lib/courses';
import './styles.css';

type Phase = 'idle' | 'running' | 'paused' | 'finished';

const FTP_STORAGE_KEY = 'mileage:ftp:v1';

function readFtp(): number {
  const value = Number(localStorage.getItem(FTP_STORAGE_KEY));
  return Number.isFinite(value) && value >= 50 && value <= 600 ? Math.round(value) : 250;
}

function WorkoutGraph({
  curve,
  elapsed,
  totalSec,
  targetPct
}: {
  curve: [number, number][];
  elapsed: number;
  totalSec: number;
  targetPct: number;
}) {
  if (curve.length < 2) return <div className="card muted">暂无功率曲线</div>;
  const width = 640;
  const height = 150;
  const maxTime = Math.max(1, curve[curve.length - 1][0], totalSec);
  const maxPower = Math.max(150, ...curve.map((p) => p[1]));
  const x = (t: number) => (Math.min(t, maxTime) / maxTime) * width;
  const y = (p: number) => height - (Math.min(p, maxPower) / maxPower) * (height - 10) - 5;
  const line = curve.map(([t, p], i) => `${i ? 'L' : 'M'}${x(t).toFixed(1)},${y(p).toFixed(1)}`).join(' ');
  const area = `${line} L${width},${height} L0,${height} Z`;
  const cx = x(elapsed);
  const cy = y(targetPct);
  return (
    <svg className="training-graph" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-label="课程功率曲线">
      <defs>
        <linearGradient id="graphFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#22d3ee" stopOpacity="0.02" />
        </linearGradient>
      </defs>
      <path d={area} fill="url(#graphFill)" />
      <path d={line} fill="none" stroke="#22d3ee" strokeWidth="2" strokeLinejoin="round" />
      <rect x="0" y="0" width={cx} height={height} fill="#22d3ee" opacity="0.07" />
      <line x1={cx} y1="0" x2={cx} y2={height} stroke="#fbbf24" strokeWidth="1.5" strokeDasharray="4 3" />
      <circle cx={cx} cy={cy} r="5" fill="#fbbf24" stroke="#0b1220" strokeWidth="2" />
    </svg>
  );
}

function Stat({ label, value, unit }: { label: string; value: string | number; unit?: string }) {
  return (
    <div className="training-stat">
      <span>{label}</span>
      <strong>{value}<small>{unit}</small></strong>
    </div>
  );
}

export default function TrainingPage({
  workout,
  detail,
  trainer,
  heartRateDevice,
  cadenceDevice,
  speedDevice,
  onEnableErg,
  onSetErgPower,
  onDisableErg,
  onExit,
  onLog
}: {
  workout: WorkoutSummary;
  detail: WorkoutDetail;
  trainer: DeviceSnapshot | null;
  heartRateDevice?: DeviceSnapshot | null;
  cadenceDevice?: DeviceSnapshot | null;
  speedDevice?: DeviceSnapshot | null;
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
  const [ftp, setFtp] = useState(readFtp);
  const [powerOffset, setPowerOffset] = useState(0);
  const [ergReady, setErgReady] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [announcement, setAnnouncement] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const elapsedRef = useRef(0);
  const lastTargetRef = useRef(-1);
  const spokenRef = useRef(new Set<string>());
  const announcementTimerRef = useRef<number | null>(null);
  const statsRef = useRef({ seconds: 0, powerSum: 0, kj: 0, max: 0 });
  const setPowerRef = useRef(onSetErgPower);
  setPowerRef.current = onSetErgPower;

  const actualPower = trainer?.metrics.power ?? null;
  const heartRate = heartRateDevice?.metrics.heartRate ?? trainer?.metrics.heartRate ?? null;
  const cadence = trainer?.metrics.cadence ?? cadenceDevice?.metrics.cadence ?? null;
  const speed = trainer?.metrics.speed ?? speedDevice?.metrics.speed ?? null;
  const actualPowerRef = useRef(actualPower);
  actualPowerRef.current = actualPower;

  const currentStep = useMemo(
    () => timeline.find((s) => elapsed < s.endSec) ?? timeline[timeline.length - 1] ?? null,
    [timeline, elapsed]
  );
  const nextStep = currentStep ? timeline[currentStep.index + 1] ?? null : null;

  let targetWatts = 0;
  if (currentStep) {
    const ratio = currentStep.durationSec > 0
      ? Math.min(1, Math.max(0, (elapsed - currentStep.startSec) / currentStep.durationSec))
      : 1;
    const fraction = currentStep.startPower + (currentStep.endPower - currentStep.startPower) * ratio;
    targetWatts = Math.max(0, Math.round(fraction * ftp) + powerOffset);
  }
  const targetPct = ftp > 0 ? (targetWatts / ftp) * 100 : 0;
  const stepRemaining = currentStep ? Math.max(0, currentStep.endSec - elapsed) : 0;
  const overallProgress = totalSec > 0 ? Math.min(100, (elapsed / totalSec) * 100) : 0;

  // 100 ms training clock with accumulated (pause-safe) elapsed time.
  useEffect(() => {
    if (phase !== 'running') return;
    let last = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      const dt = (now - last) / 1000;
      last = now;
      elapsedRef.current += dt;
      setElapsed(elapsedRef.current);

      const p = actualPowerRef.current ?? 0;
      const stats = statsRef.current;
      stats.seconds += dt;
      stats.powerSum += p * dt;
      stats.kj += (p * dt) / 1000;
      stats.max = Math.max(stats.max, p);
    }, 100);
    return () => window.clearInterval(timer);
  }, [phase]);

  // Finish when the workout timeline is completed.
  useEffect(() => {
    if (phase !== 'running' || !totalSec || elapsed < totalSec) return;
    setPhase('finished');
    void setPowerRef.current(0).catch((e) => onLog('error', String(e)));
    onLog('success', `课程完成：${workout.name}`);
  }, [elapsed, totalSec, phase, workout.name, onLog]);

  // ERG target writes whenever the target changes.
  useEffect(() => {
    if (phase !== 'running' || !ergReady) return;
    const watts = Math.max(0, Math.round(targetWatts));
    if (watts === lastTargetRef.current) return;
    let cancelled = false;
    void setPowerRef.current(watts)
      .then(() => { if (!cancelled) lastTargetRef.current = watts; })
      .catch((e) => { if (!cancelled) { setError(String(e)); onLog('error', String(e)); } });
    return () => { cancelled = true; };
  }, [phase, ergReady, targetWatts, onLog]);

  // Periodic refresh keeps the trainer at target after transient write failures.
  useEffect(() => {
    if (phase !== 'running' || !ergReady) return;
    const timer = window.setInterval(() => {
      void setPowerRef.current(Math.max(0, Math.round(targetWatts))).catch(() => undefined);
    }, 3000);
    return () => window.clearInterval(timer);
  }, [phase, ergReady, targetWatts]);

  // TTS / on-screen coaching prompts.
  useEffect(() => {
    if (phase !== 'running') return;
    for (const step of timeline) {
      step.messages.forEach((msg, i) => {
        const key = `${step.index}-${i}`;
        if (msg.atSec > elapsed || spokenRef.current.has(key)) return;
        spokenRef.current.add(key);
        setAnnouncement(msg.text);
        if (voiceEnabled && 'speechSynthesis' in window) {
          const utterance = new SpeechSynthesisUtterance(msg.text);
          utterance.lang = 'en-US';
          utterance.rate = 1.05;
          window.speechSynthesis.speak(utterance);
        }
        if (announcementTimerRef.current) window.clearTimeout(announcementTimerRef.current);
        announcementTimerRef.current = window.setTimeout(() => setAnnouncement(null), 7000);
      });
    }
  }, [elapsed, phase, timeline, voiceEnabled]);

  useEffect(() => {
    localStorage.setItem(FTP_STORAGE_KEY, String(ftp));
  }, [ftp]);

  useEffect(() => () => {
    if (announcementTimerRef.current) window.clearTimeout(announcementTimerRef.current);
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  }, []);

  const start = async () => {
    setError(null);
    try {
      await onEnableErg();
      setErgReady(true);
      elapsedRef.current = 0;
      statsRef.current = { seconds: 0, powerSum: 0, kj: 0, max: 0 };
      spokenRef.current.clear();
      lastTargetRef.current = -1;
      setElapsed(0);
      setPhase('running');
      onLog('success', 'ERG 模式已启用，开始按课程功率曲线训练。');
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      setError(message);
      onLog('error', message);
    }
  };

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

  const finish = async () => {
    setPhase('finished');
    try {
      await setPowerRef.current(0);
      await onDisableErg();
    } catch (e) { onLog('error', String(e)); }
  };

  const exit = async () => {
    await finish();
    onExit();
  };

  const avgPower = statsRef.current.seconds > 0
    ? Math.round(statsRef.current.powerSum / statsRef.current.seconds)
    : 0;

  return (
    <div className="training-page">
      <div className="training-head">
        <div>
          <button className="link-button" onClick={() => void exit()} type="button">← 退出训练</button>
          <h1>{workout.name}</h1>
          <p className="muted">
            {trainer?.name ?? '未连接骑行台'} · ERG {ergReady ? '已启用' : '待启用'} · {formatDuration(totalSec)}
          </p>
        </div>
        <div className={`training-phase phase-${phase}`}>
          {phase === 'idle' && '准备开始'}
          {phase === 'running' && '训练中'}
          {phase === 'paused' && '已暂停'}
          {phase === 'finished' && '已完成'}
        </div>
      </div>

      {error && <div className="alert" role="alert">{error}</div>}
      {!trainer && <div className="alert" role="alert">未检测到已连接的骑行台，ERG 控制不可用。</div>}

      <section className="card training-hero">
        <div className="power-gauge" style={{ '--gauge': `${Math.min(120, actualPower && targetWatts ? (actualPower / targetWatts) * 100 : 0)}%` } as React.CSSProperties}>
          <div>
            <strong>{actualPower ?? '—'}</strong>
            <span>实际功率 W</span>
          </div>
        </div>
        <div className="power-target">
          <span className="eyebrow">当前目标</span>
          <strong>{phase === 'running' ? targetWatts : 0}<small> W</small></strong>
          <p>{targetPct.toFixed(0)}% FTP · {currentStep ? stepTypeLabel(currentStep.stepType) : '—'}</p>
          <div className="target-adjust">
            <button className="btn tiny" onClick={() => setPowerOffset((v) => v - 5)} type="button">−5 W</button>
            <span>{powerOffset >= 0 ? '+' : ''}{powerOffset} W</span>
            <button className="btn tiny" onClick={() => setPowerOffset((v) => v + 5)} type="button">+5 W</button>
          </div>
        </div>
        <div className="training-metrics">
          <Stat label="心率" value={heartRate ?? '—'} unit="bpm" />
          <Stat label="踏频" value={cadence ?? '—'} unit="rpm" />
          <Stat label="速度" value={speed === null ? '—' : speed.toFixed(1)} unit="km/h" />
          <Stat label="已用时间" value={formatClock(elapsed)} />
          <Stat label="剩余时间" value={formatClock(totalSec - elapsed)} />
          <Stat label="本阶段剩余" value={formatClock(stepRemaining)} />
        </div>
      </section>

      <section className="card">
        <div className="training-progress-head">
          <span>课程进度：{formatClock(elapsed)} / {formatClock(totalSec)}</span>
          <strong>{overallProgress.toFixed(1)}%</strong>
        </div>
        <div className="progress-track"><div style={{ width: `${overallProgress}%` }} /></div>
        <WorkoutGraph curve={workout.powerCurve} elapsed={elapsed} totalSec={totalSec} targetPct={targetPct} />
        <div className="graph-legend">
          <span>当前阶段 {currentStep ? `#${currentStep.index + 1} ${stepTypeLabel(currentStep.stepType)}` : '—'}</span>
          <span>下一阶段 {nextStep ? `#${nextStep.index + 1} ${stepTypeLabel(nextStep.stepType)} · ${Math.round(nextStep.durationSec / 60)} 分钟` : '完成'}</span>
        </div>
      </section>

      {announcement && <div className="tts-banner">🔊 {announcement}</div>}

      <section className="card training-controls">
        <div className="ftp-setting">
          <label htmlFor="ftp-input">FTP（用于计算课程目标功率）</label>
          <div>
            <input
              id="ftp-input"
              type="number"
              min={50}
              max={600}
              step={5}
              value={ftp}
              onChange={(e) => setFtp(Math.max(50, Math.min(600, Number(e.target.value) || 250)))}
              disabled={phase === 'running'}
            />
            <span>W</span>
          </div>
        </div>
        <label className="voice-toggle">
          <input type="checkbox" checked={voiceEnabled} onChange={(e) => setVoiceEnabled(e.target.checked)} />
          语音提示
        </label>
        <div className="training-buttons">
          {phase === 'idle' && <button className="btn primary" onClick={() => void start()} type="button">开始训练</button>}
          {phase === 'running' && <button className="btn" onClick={() => void pause()} type="button">暂停</button>}
          {phase === 'paused' && <button className="btn primary" onClick={resume} type="button">继续</button>}
          {phase !== 'finished' && <button className="btn ghost" onClick={() => void finish()} type="button">结束训练</button>}
          {phase === 'finished' && <button className="btn primary" onClick={() => void exit()} type="button">返回课程列表</button>}
        </div>
      </section>

      <section className="card">
        <div className="card-heading compact">
          <div><span className="eyebrow">本次训练</span><h2>训练统计</h2></div>
        </div>
        <div className="training-stats-grid">
          <Stat label="平均功率" value={avgPower} unit="W" />
          <Stat label="最大功率" value={statsRef.current.max} unit="W" />
          <Stat label="累计能量" value={statsRef.current.kj.toFixed(0)} unit="kJ" />
          <Stat label="实际 IF" value={ftp ? (avgPower / ftp).toFixed(2) : '—'} />
          <Stat label="计划 TSS" value={workout.tss} />
          <Stat label="计划消耗" value={workout.kj.toFixed(0)} unit="kJ" />
        </div>
      </section>
    </div>
  );
}
