import { useEffect, useState } from 'react';
import { Award, Bike, CalendarDays, CheckCircle2, Download, ExternalLink, Gauge, HeartPulse, Link2, Loader2, Mountain, Timer, TrendingUp, Upload, Zap } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';
import { formatClock, formatDuration } from '@/lib/courses';
import { saveBinaryFile } from '@/lib/download';
import { buildFit, fitFileName } from '@/lib/fit';
import type { RideSample } from '@/lib/tcx';
import { STRAVA_ENABLED } from '@/lib/features';
import { tr } from '@/lib/i18n';

export interface RideSummaryData {
  workoutName: string;
  startedAt: number;
  finishedAt: number;
  durationSec: number;
  distanceKm: number;
  avgPower: number;
  normalizedPower: number;
  maxPower: number;
  avgHeartRate: number | null;
  maxHeartRate: number | null;
  avgCadence: number | null;
  kj: number;
  tss: number;
  intensityFactor: number;
  ftp: number;
  planned: { tss: number; intensityFactor: number; kj: number; durationSec: number };
  samples: RideSample[];
}

function Tile({
  icon: Icon,
  label,
  value,
  unit,
  highlight
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string | number;
  unit?: string;
  highlight?: boolean;
}) {
  return (
    <div className={`rounded-lg border p-2.5 ${highlight ? 'border-primary/40 bg-primary/10' : 'bg-card'}`}>
      <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wide text-muted-foreground">
        <Icon className="size-3.5" />
        {label}
      </div>
      <p className="mt-0.5 text-lg leading-tight font-semibold tabular-nums">
        {value}
        {unit && <span className="ml-1 text-[10px] font-normal text-muted-foreground">{unit}</span>}
      </p>
    </div>
  );
}

export type StravaUploadState = {
  status: 'idle' | 'uploading' | 'done' | 'error';
  message?: string;
  activityId?: number | null;
};

export default function RideSummaryDialog({
  open,
  onOpenChange,
  summary,
  stravaConnected,
  stravaUpload,
  onUploadStrava,
  onBindStrava,
  onExit
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  summary: RideSummaryData | null;
  stravaConnected: boolean;
  stravaUpload: StravaUploadState;
  onUploadStrava: () => void;
  onBindStrava: () => void;
  onExit: () => void;
}) {
  const [fitExport, setFitExport] = useState<{ status: 'idle' | 'done' | 'error'; fileName?: string; message?: string }>({ status: 'idle' });

  // A new ride must not inherit the previous ride's export status.
  useEffect(() => {
    setFitExport({ status: 'idle' });
  }, [summary?.startedAt]);

  if (!summary) return null;

  const exportFit = async () => {
    setFitExport({ status: 'idle' });
    try {
      const bytes = buildFit({
        startTime: new Date(summary.startedAt),
        samples: summary.samples,
        totalSec: summary.durationSec,
        distanceKm: summary.distanceKm,
        calories: Math.round(summary.kj * 0.239),
        avgPower: summary.avgPower,
        maxPower: summary.maxPower,
        normalizedPower: summary.normalizedPower,
        avgHeartRate: summary.avgHeartRate,
        maxHeartRate: summary.maxHeartRate,
        avgCadence: summary.avgCadence,
        kj: summary.kj,
        tss: summary.tss,
        intensityFactor: summary.intensityFactor,
        ftp: summary.ftp
      });
      const fileName = fitFileName(summary.workoutName, summary.finishedAt);
      const result = await saveBinaryFile(bytes, fileName, tr('FIT 活动文件'));
      setFitExport(result === 'cancelled' ? { status: 'idle' } : { status: 'done', fileName });
    } catch (e) {
      setFitExport({ status: 'error', message: e instanceof Error ? e.message : String(e) });
    }
  };

  const finished = new Date(summary.finishedAt);
  const dateLabel = `${finished.getFullYear()}-${String(finished.getMonth() + 1).padStart(2, '0')}-${String(finished.getDate()).padStart(2, '0')} ${String(finished.getHours()).padStart(2, '0')}:${String(finished.getMinutes()).padStart(2, '0')}`;
  const calories = Math.round(summary.kj * 0.239);
  const avgSpeed = summary.durationSec > 0 ? (summary.distanceKm / (summary.durationSec / 3600)).toFixed(1) : '0.0';
  const tssDelta = summary.tss - summary.planned.tss;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] flex-col gap-3 overflow-hidden sm:max-w-xl">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <Badge variant="secondary" className="gap-1">
              <Award className="size-3" />{tr('训练完成')}
            </Badge>
          </div>
          <DialogTitle className="text-xl leading-tight">{summary.workoutName}</DialogTitle>
          <DialogDescription className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            <span className="inline-flex items-center gap-1"><CalendarDays className="size-3" />{dateLabel}</span>
            <span className="inline-flex items-center gap-1"><Bike className="size-3" />{tr('ERG 训练')}</span>
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Tile icon={TrendingUp} label="TSS" value={Math.round(summary.tss)} highlight />
            <Tile icon={Gauge} label="IF" value={summary.intensityFactor.toFixed(2)} highlight />
            <Tile icon={Mountain} label={tr('距离')} value={summary.distanceKm.toFixed(2)} unit="km" highlight />
            <Tile icon={Timer} label={tr('训练时间')} value={formatClock(summary.durationSec)} highlight />
          </div>

          <div className="grid grid-cols-3 gap-2">
            <Tile icon={Zap} label={tr('平均功率')} value={summary.avgPower} unit="W" />
            <Tile icon={Zap} label={tr('标准化功率')} value={summary.normalizedPower} unit="W" />
            <Tile icon={Zap} label={tr('最大功率')} value={summary.maxPower} unit="W" />
            <Tile icon={HeartPulse} label={tr('平均心率')} value={summary.avgHeartRate ?? '—'} unit={summary.avgHeartRate ? 'bpm' : undefined} />
            <Tile icon={HeartPulse} label={tr('最大心率')} value={summary.maxHeartRate ?? '—'} unit={summary.maxHeartRate ? 'bpm' : undefined} />
            <Tile icon={Gauge} label={tr('平均踏频')} value={summary.avgCadence ?? '—'} unit={summary.avgCadence ? 'rpm' : undefined} />
            <Tile icon={Gauge} label={tr('平均速度')} value={avgSpeed} unit="km/h" />
            <Tile icon={Zap} label={tr('消耗')} value={summary.kj.toFixed(0)} unit="kJ" />
            <Tile icon={Zap} label={tr('热量')} value={calories} unit="kcal" />
            <Tile icon={Gauge} label="FTP" value={summary.ftp} unit="W" />
          </div>


          <Separator />

          {STRAVA_ENABLED && (
            <>
          <div className="rounded-lg border p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Strava</p>
                <p className="mt-0.5 text-sm font-medium">
                  {stravaUpload.status === 'done'
                    ? tr('已上传到 Strava')
                    : stravaConnected
                      ? tr('绑定完成，可上传本次骑行')
                      : tr('未绑定 Strava')}
                </p>
                {stravaUpload.status === 'error' && stravaUpload.message && (
                  <p className="mt-1 break-words text-[11px] text-destructive">{stravaUpload.message}</p>
                )}
                {stravaUpload.status === 'done' && stravaUpload.activityId && (
                  <a
                    className="mt-1 inline-flex items-center gap-1 text-[11px] text-muted-foreground underline underline-offset-2"
                    href={`https://www.strava.com/activities/${stravaUpload.activityId}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {tr('在 Strava 查看活动')} <ExternalLink className="size-3" />
                  </a>
                )}
              </div>
              {!stravaConnected && (
                <Button size="sm" variant="outline" className="shrink-0" onClick={onBindStrava}>
                  <Link2 />{tr('绑定 Strava')}
                </Button>
              )}
              {stravaConnected && stravaUpload.status !== 'done' && (
                <Button size="sm" className="shrink-0" onClick={onUploadStrava} disabled={stravaUpload.status === 'uploading'}>
                  {stravaUpload.status === 'uploading' ? <Loader2 className="animate-spin" /> : <Upload />}
                  {stravaUpload.status === 'uploading' ? tr('上传中…') : tr('上传到 Strava')}
                </Button>
              )}
              {stravaConnected && stravaUpload.status === 'done' && (
                <CheckCircle2 className="size-5 shrink-0 text-emerald-400" />
              )}
            </div>
          </div>

            </>
          )}

          <div className="space-y-1.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">{tr('计划时长 / 实际')}</span>
              <span className="tabular-nums">{formatDuration(summary.planned.durationSec)} / {formatClock(summary.durationSec)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">{tr('计划 TSS / 实际')}</span>
              <span className="tabular-nums">
                {Math.round(summary.planned.tss)} / {Math.round(summary.tss)}
                <span className={`ml-1 ${tssDelta >= 0 ? 'text-emerald-400' : 'text-muted-foreground'}`}>
                  ({tssDelta >= 0 ? '+' : ''}{Math.round(tssDelta)})
                </span>
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">{tr('计划 IF / 实际')}</span>
              <span className="tabular-nums">{summary.planned.intensityFactor.toFixed(2)} / {summary.intensityFactor.toFixed(2)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">{tr('计划消耗 / 实际')}</span>
              <span className="tabular-nums">{summary.planned.kj.toFixed(0)} / {summary.kj.toFixed(0)} kJ</span>
            </div>
          </div>
        </div>

        <DialogFooter className="flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex w-full flex-col gap-1 sm:w-auto">
            <Button variant="outline" className="w-full sm:w-auto" onClick={() => void exportFit()}>
              <Download />{tr('导出 FIT 文件')}
            </Button>
            {fitExport.status === 'done' && fitExport.fileName && (
              <p className="text-[11px] break-all text-muted-foreground">{tr('已导出 {name}', { name: fitExport.fileName })}</p>
            )}
            {fitExport.status === 'error' && fitExport.message && (
              <p className="text-[11px] break-words text-destructive">{tr('导出失败：{reason}', { reason: fitExport.message })}</p>
            )}
          </div>
          <div className="flex w-full gap-2 sm:w-auto">
            <Button variant="ghost" className="flex-1 sm:flex-none" onClick={() => onOpenChange(false)}>{tr('关闭')}</Button>
            <Button className="flex-1 sm:flex-none" onClick={onExit}>{tr('完成并返回课程')}</Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
