import { useEffect, useState } from 'react';
import { Bike, CalendarDays, CheckCircle2, Copy, Download, ExternalLink, Link2, Loader2, Star, Upload } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { formatClock } from '@/lib/courses';
import { saveBinaryFile } from '@/lib/download';
import { buildFit, fitFileName } from '@/lib/fit';
import type { RideSample } from '@/lib/tcx';
import { STRAVA_ENABLED } from '@/lib/features';
import { STRAVA_UPLOAD_URL, copyToClipboard, isTouchDevice, startStravaManualUpload, stravaActivityTitle } from '@/lib/stravaManual';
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

function PrimaryStat({
  label,
  value,
  unit
}: {
  label: string;
  value: string | number;
  unit?: string;
}) {
  return (
    <div className="bg-card px-3 py-3">
      <p className="text-[11px] font-medium text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl leading-none font-semibold tracking-tight tabular-nums">
        {value}
        {unit && <span className="ml-1 text-xs font-normal tracking-normal text-muted-foreground">{unit}</span>}
      </p>
    </div>
  );
}

function DataStat({
  label,
  value,
  unit
}: {
  label: string;
  value: string | number;
  unit?: string;
}) {
  return (
    <div className="min-w-0 bg-card px-3 py-2.5">
      <dt className="truncate text-[11px] text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-base leading-tight font-semibold tabular-nums">
        {value}
        {unit && <span className="ml-1 text-[11px] font-normal text-muted-foreground">{unit}</span>}
      </dd>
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
  isFavorite,
  onToggleFavorite,
  stravaConnected,
  stravaUpload,
  onUploadStrava,
  onBindStrava,
  onExit
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  summary: RideSummaryData | null;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
  stravaConnected: boolean;
  stravaUpload: StravaUploadState;
  onUploadStrava: () => void;
  onBindStrava: () => void;
  onExit: () => void;
}) {
  const [fitExport, setFitExport] = useState<{ status: 'idle' | 'done' | 'error'; fileName?: string; message?: string }>({ status: 'idle' });
  const [manualTitle, setManualTitle] = useState('');
  const [manual, setManual] = useState<{
    status: 'idle' | 'ready' | 'error';
    fileName?: string;
    opened?: boolean;
    copied?: boolean;
    message?: string;
  }>({ status: 'idle' });

  // A new ride must not inherit the previous ride's export status.
  useEffect(() => {
    setFitExport({ status: 'idle' });
    setManual({ status: 'idle' });
    setManualTitle(summary ? stravaActivityTitle(summary.workoutName) : '');
  }, [summary?.startedAt, summary?.workoutName]);

  if (!summary) return null;

  const buildRideFit = () =>
    buildFit({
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

  const exportFit = async () => {
    setFitExport({ status: 'idle' });
    try {
      const bytes = buildRideFit();
      const fileName = fitFileName(summary.workoutName, summary.finishedAt);
      const result = await saveBinaryFile(bytes, fileName, tr('FIT 活动文件'));
      setFitExport(result === 'cancelled' ? { status: 'idle' } : { status: 'done', fileName });
    } catch (e) {
      setFitExport({ status: 'error', message: e instanceof Error ? e.message : String(e) });
    }
  };

  /**
   * Hand the ride over to Strava's manual upload page. Strava's form cannot be filled
   * from here (cross-origin, no deep link), so we download the FIT, open the page and
   * copy the title — all inside this click, or the popup and clipboard get refused.
   */
  const startManualUpload = () => {
    setManual({ status: 'idle' });
    try {
      const bytes = buildRideFit();
      const fileName = fitFileName(summary.workoutName, summary.finishedAt);
      const title = manualTitle.trim() || stravaActivityTitle(summary.workoutName);
      const { opened, copied } = startStravaManualUpload(bytes, fileName, title);
      setManual({ status: 'ready', fileName, opened, copied: undefined });
      void copied.then((ok) =>
        setManual((prev) => (prev.status === 'ready' ? { ...prev, copied: ok } : prev))
      );
    } catch (e) {
      setManual({ status: 'error', message: e instanceof Error ? e.message : String(e) });
    }
  };

  const copyManualTitle = async () => {
    const ok = await copyToClipboard(manualTitle.trim() || stravaActivityTitle(summary.workoutName));
    setManual((prev) => (prev.status === 'ready' ? { ...prev, copied: ok } : prev));
  };

  const finished = new Date(summary.finishedAt);
  const dateLabel = `${finished.getFullYear()}-${String(finished.getMonth() + 1).padStart(2, '0')}-${String(finished.getDate()).padStart(2, '0')} ${String(finished.getHours()).padStart(2, '0')}:${String(finished.getMinutes()).padStart(2, '0')}`;
  const calories = Math.round(summary.kj * 0.239);
  const avgSpeed = summary.durationSec > 0 ? (summary.distanceKm / (summary.durationSec / 3600)).toFixed(1) : '0.0';
  const tssDelta = summary.tss - summary.planned.tss;

  const comparisonRows = [
    {
      label: tr('训练时间'),
      planned: formatClock(summary.planned.durationSec),
      actual: formatClock(summary.durationSec)
    },
    {
      label: 'TSS',
      planned: Math.round(summary.planned.tss).toString(),
      actual: Math.round(summary.tss).toString()
    },
    {
      label: 'IF',
      planned: summary.planned.intensityFactor.toFixed(2),
      actual: summary.intensityFactor.toFixed(2)
    },
    {
      label: tr('消耗'),
      planned: `${summary.planned.kj.toFixed(0)} kJ`,
      actual: `${summary.kj.toFixed(0)} kJ`
    }
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-xl">
        <DialogHeader className="shrink-0 gap-1.5 px-4 pt-4 pb-3 pr-12">
          <div className="flex items-center gap-1">
            <Badge variant="secondary" className="gap-1.5">
              <CheckCircle2 className="size-3" />{tr('训练完成')}
            </Badge>
            {onToggleFavorite && (
              <Button
                size="icon-sm"
                variant="ghost"
                className="-my-1 shrink-0"
                aria-pressed={!!isFavorite}
                aria-label={isFavorite ? tr('取消收藏 {name}', { name: summary.workoutName }) : tr('收藏 {name}', { name: summary.workoutName })}
                onClick={onToggleFavorite}
              >
                <Star className={isFavorite ? 'fill-current text-yellow-400' : ''} />
              </Button>
            )}
          </div>
          <DialogTitle className="text-xl leading-tight tracking-tight">{summary.workoutName}</DialogTitle>
          <DialogDescription className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            <span className="inline-flex items-center gap-1"><CalendarDays className="size-3" />{dateLabel}</span>
            <span className="inline-flex items-center gap-1"><Bike className="size-3" />{tr('ERG 训练')}</span>
            <span className="tabular-nums">FTP {summary.ftp} W</span>
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 pb-4">
          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border sm:grid-cols-4">
            <PrimaryStat label="TSS" value={Math.round(summary.tss)} />
            <PrimaryStat label="IF" value={summary.intensityFactor.toFixed(2)} />
            <PrimaryStat label={tr('距离')} value={summary.distanceKm.toFixed(2)} unit="km" />
            <PrimaryStat label={tr('训练时间')} value={formatClock(summary.durationSec)} />
          </div>

          <section className="space-y-2">
            <h3 className="px-0.5 text-[11px] font-medium tracking-wider text-muted-foreground">{tr('骑行数据')}</h3>
            <dl className="grid grid-cols-3 gap-px overflow-hidden rounded-xl border bg-border">
              <DataStat label={tr('平均功率')} value={summary.avgPower} unit="W" />
              <DataStat label={tr('标准化功率')} value={summary.normalizedPower} unit="W" />
              <DataStat label={tr('最大功率')} value={summary.maxPower} unit="W" />
            </dl>
            <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border sm:grid-cols-3">
              <DataStat label={tr('平均心率')} value={summary.avgHeartRate ?? '—'} unit={summary.avgHeartRate ? 'bpm' : undefined} />
              <DataStat label={tr('最大心率')} value={summary.maxHeartRate ?? '—'} unit={summary.maxHeartRate ? 'bpm' : undefined} />
              <DataStat label={tr('平均踏频')} value={summary.avgCadence ?? '—'} unit={summary.avgCadence ? 'rpm' : undefined} />
              <DataStat label={tr('平均速度')} value={avgSpeed} unit="km/h" />
              <DataStat label={tr('消耗')} value={summary.kj.toFixed(0)} unit="kJ" />
              <DataStat label={tr('热量')} value={calories} unit="kcal" />
            </dl>
          </section>

          <section className="space-y-2">
            <div className="flex items-center justify-between gap-2 px-0.5">
              <h3 className="text-[11px] font-medium tracking-wider text-muted-foreground">{tr('计划对比')}</h3>
              <Badge variant="outline" className="h-5 px-1.5 text-[11px] font-normal tabular-nums">
                TSS {tssDelta >= 0 ? '+' : ''}{Math.round(tssDelta)}
              </Badge>
            </div>
            <div className="overflow-hidden rounded-xl border bg-card">
              <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-4 border-b px-3 py-2 text-[11px] text-muted-foreground">
                <span>{tr('指标')}</span>
                <span className="min-w-12 text-right">{tr('计划')}</span>
                <span className="min-w-12 text-right">{tr('实际')}</span>
              </div>
              <div className="divide-y">
                {comparisonRows.map((row) => (
                  <div key={row.label} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-4 px-3 py-2 text-xs">
                    <span className="text-muted-foreground">{row.label}</span>
                    <span className="min-w-12 text-right tabular-nums text-muted-foreground">{row.planned}</span>
                    <span className="min-w-12 text-right font-medium tabular-nums">{row.actual}</span>
                  </div>
                ))}
              </div>
            </div>
          </section>

          <section className="space-y-2">
            <h3 className="px-0.5 text-[11px] font-medium tracking-wider text-muted-foreground">{tr('上传与分享')}</h3>

            {STRAVA_ENABLED && (
              <div className="rounded-xl border bg-card p-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[10px] tracking-wide text-muted-foreground uppercase">Strava</p>
                    <p className="mt-0.5 text-sm font-medium">
                      {stravaUpload.status === 'done'
                        ? tr('已上传到 Strava')
                        : stravaConnected
                          ? tr('绑定完成，可上传本次骑行')
                          : tr('未绑定 Strava')}
                    </p>
                    {stravaUpload.status === 'error' && stravaUpload.message && (
                      <p className="mt-1 text-[11px] break-words text-destructive">{stravaUpload.message}</p>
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
            )}

            <div className="rounded-xl border bg-card">
              <div className="flex items-start justify-between gap-3 p-3">
                <div className="min-w-0 space-y-0.5">
                  <p className="text-sm font-medium">{tr('手动上传到 Strava')}</p>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {tr('无需绑定账号：自动下载 FIT、打开 Strava 上传页并复制活动标题。')}
                  </p>
                </div>
                <Button size="sm" variant="outline" className="shrink-0" onClick={startManualUpload}>
                  <ExternalLink />{tr('手动上传')}
                </Button>
              </div>

              {manual.status === 'error' && manual.message && (
                <p className="px-3 pb-3 text-[11px] break-words text-destructive">
                  {tr('导出失败：{reason}', { reason: manual.message })}
                </p>
              )}

              {manual.status === 'ready' && (
                <div className="space-y-2.5 border-t px-3 py-3 text-[11px] leading-relaxed text-muted-foreground">
                  {manual.opened === false && (
                    <p className="text-destructive">
                      {tr('浏览器拦截了新标签页，请允许弹窗后重试，或点下面的链接手动打开。')}
                    </p>
                  )}
                  <ol className="list-decimal space-y-1 pl-4">
                    <li>
                      {isTouchDevice()
                        ? tr('在 Strava 页面点「从文件上传」，选择刚下载的文件：{name}', { name: manual.fileName ?? '' })
                        : tr('在 Strava 页面点「从文件上传」，把刚下载的文件拖进去：{name}', { name: manual.fileName ?? '' })}
                    </li>
                    <li>
                      {manual.copied === false
                        ? tr('标题没能自动复制，请点「复制标题」或手动输入。')
                        : manual.copied
                          ? tr('标题已复制到剪贴板，粘贴到标题框即可；也可以先在下面改标题。')
                          : tr('把下面的标题粘贴到标题框即可；也可以先在这里改标题。')}
                    </li>
                  </ol>
                  <div className="flex items-center gap-2">
                    <Input
                      value={manualTitle}
                      onChange={(e) => {
                        setManualTitle(e.target.value);
                        setManual((prev) => (prev.status === 'ready' ? { ...prev, copied: undefined } : prev));
                      }}
                      aria-label={tr('活动标题')}
                      className="h-8 bg-background text-xs"
                    />
                    <Button size="sm" variant="outline" className="shrink-0" onClick={() => void copyManualTitle()}>
                      <Copy />{manual.copied ? tr('已复制') : tr('复制标题')}
                    </Button>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <a
                      className="inline-flex items-center gap-1 underline underline-offset-2"
                      href={STRAVA_UPLOAD_URL}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {tr('打开 Strava 上传页')} <ExternalLink className="size-3" />
                    </a>
                    {isTouchDevice() && <span>{tr('手机请用浏览器打开该页面；Strava App 不支持导入文件。')}</span>}
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>

        <DialogFooter className="mx-0 mb-0 flex-col gap-2 rounded-b-xl border-t bg-muted/40 p-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex w-full flex-col gap-1.5 sm:w-auto">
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
          <Button className="w-full sm:w-auto" onClick={onExit}>{tr('完成并返回课程')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
