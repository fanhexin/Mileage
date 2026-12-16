import { Bike, HeartPulse, Play } from 'lucide-react';
import DevicePairingCard from '@/components/DevicePairingCard';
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
          <DevicePairingCard
            icon={Bike}
            title={tr('智能骑行台')}
            description="FTMS / Cycling Power / Tacx FEC / Wahoo"
            device={trainer}
            badge={tr('必选')}
            busy={trainerBusy}
            onConnect={onConnectTrainer}
            onDisconnect={lockTrainer ? undefined : onDisconnectTrainer}
            hint={lockTrainer && trainer ? tr('训练中不可断开骑行台') : undefined}
          />

          <DevicePairingCard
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

        {onStart && (
          <DialogFooter className="sm:justify-end">
            <Button className="h-9 w-full sm:w-auto" onClick={onStart} disabled={!canStart}>
              <Play />{startLabel}
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
