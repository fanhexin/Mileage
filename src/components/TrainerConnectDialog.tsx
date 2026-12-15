import { Bike, HeartPulse, Loader2, Play, RefreshCw, Unplug } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import type { DeviceSnapshot } from '@/lib/types';
import { tr } from '@/lib/i18n';

function DeviceRow({
  icon: Icon,
  title,
  description,
  device,
  badge,
  busy,
  onConnect,
  onDisconnect,
  hint
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  device: DeviceSnapshot | null;
  badge: string;
  busy: boolean;
  onConnect: () => void;
  onDisconnect?: () => void;
  hint?: string;
}) {
  return (
    <div className={`rounded-lg border p-3 ${device ? 'border-primary/40 bg-primary/5' : ''}`}>
      <div className="flex items-center gap-3">
        <div className="grid size-10 shrink-0 place-items-center rounded-lg bg-muted">
          <Icon className="size-5" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <p className="text-sm font-medium">{title}</p>
            <Badge variant={device ? 'default' : 'outline'} className="h-4 px-1.5 text-[10px]">
              {device ? tr('已连接') : badge}
            </Badge>
          </div>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">
            {device ? device.name : description}
          </p>
          {hint && <p className="mt-1 text-[11px] text-muted-foreground">{hint}</p>}
        </div>
      </div>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <Button size="sm" className="w-full sm:w-auto" onClick={onConnect} disabled={busy}>
          {busy ? <Loader2 className="animate-spin" /> : device ? <RefreshCw /> : <Icon />}
          {busy ? tr('扫描中…') : device ? tr('重新扫描') : tr('扫描并连接')}
        </Button>
        {device && onDisconnect && (
          <Button size="sm" variant="ghost" className="w-full sm:w-auto" onClick={onDisconnect}>
            <Unplug />{tr('断开')}
          </Button>
        )}
      </div>
    </div>
  );
}

/** Trainer and optional heart-rate pairing; also used from the header status pill. */
export default function TrainerConnectDialog({
  open,
  onOpenChange,
  trainer,
  trainerBusy,
  heartRate,
  heartRateBusy,
  canStart = false,
  lockTrainer = false,
  onConnectTrainer,
  onDisconnectTrainer,
  onConnectHeartRate,
  onDisconnectHeartRate,
  onStart,
  title = tr('连接骑行台'),
  startLabel = tr('开始训练')
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trainer: DeviceSnapshot | null;
  trainerBusy: boolean;
  heartRate: DeviceSnapshot | null;
  heartRateBusy: boolean;
  canStart?: boolean;
  /** During a workout the trainer must stay connected; only pairing is allowed. */
  lockTrainer?: boolean;
  onConnectTrainer: () => void;
  onDisconnectTrainer: () => void;
  onConnectHeartRate: () => void;
  onDisconnectHeartRate?: () => void;
  onStart?: () => void;
  title?: string;
  startLabel?: string;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-describedby={undefined} className="flex max-h-[90vh] flex-col gap-3 overflow-hidden sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-lg">{title}</DialogTitle>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
          <DeviceRow
            icon={Bike}
            title={tr('智能骑行台')}
            description="FTMS / Cycling Power / Tacx FEC / Wahoo"
            device={trainer}
            badge={tr('推荐')}
            busy={trainerBusy}
            onConnect={onConnectTrainer}
            onDisconnect={lockTrainer ? undefined : onDisconnectTrainer}
            hint={lockTrainer && trainer ? tr('训练中不可断开骑行台') : undefined}
          />

          <DeviceRow
            icon={HeartPulse}
            title={tr('心率带')}
            description="Heart Rate · 0x180D"
            device={heartRate}
            badge={tr('可选')}
            busy={heartRateBusy}
            onConnect={onConnectHeartRate}
            onDisconnect={onDisconnectHeartRate}
          />
        </div>

        <DialogFooter className="flex-col gap-2 sm:flex-row sm:justify-end">
          {onStart ? (
            <Button onClick={onStart} disabled={!canStart}>
              <Play />{startLabel}
            </Button>
          ) : (
            <Button variant="outline" onClick={() => onOpenChange(false)}>{tr('关闭')}</Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
