import { useState } from 'react';
import type { FormEvent } from 'react';
import { Gauge, Link2, Scale, UserRound } from 'lucide-react';
import StravaBindDialog from '@/components/StravaBindDialog';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { STRAVA_ENABLED } from '@/lib/features';
import type { StravaConnection } from '@/lib/strava';
import { tr } from '@/lib/i18n';

interface RiderProfileFormProps {
  initialWeightKg: number;
  initialFtp: number;
  onSave: (weightKg: number, ftp: number) => void;
}

function RiderProfileForm({ initialWeightKg, initialFtp, onSave }: RiderProfileFormProps) {
  const [weight, setWeight] = useState(String(initialWeightKg));
  const [ftp, setFtp] = useState(String(initialFtp));
  const [error, setError] = useState<string | null>(null);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const weightKg = Number(weight);
    const ftpWatts = Number(ftp);
    if (!Number.isFinite(weightKg) || weightKg < 30 || weightKg > 250) {
      setError(tr('请输入 30–250 kg 之间的体重。'));
      return;
    }
    if (!Number.isFinite(ftpWatts) || ftpWatts < 50 || ftpWatts > 600) {
      setError(tr('请输入 50–600 W 之间的 FTP。'));
      return;
    }
    setError(null);
    onSave(weightKg, ftpWatts);
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="rider-weight" className="flex items-center gap-2">
          <Scale className="size-3.5 text-muted-foreground" />{tr('体重（kg）')}
        </Label>
        <Input
          id="rider-weight"
          type="number"
          inputMode="decimal"
          min={30}
          max={250}
          step={0.1}
          value={weight}
          onChange={(e) => setWeight(e.target.value)}
          required
        />
        <p className="text-xs text-muted-foreground">{tr('用于估算训练速度与累计里程。')}</p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="rider-ftp" className="flex items-center gap-2">
          <Gauge className="size-3.5 text-muted-foreground" />{tr('FTP（W）')}
        </Label>
        <Input
          id="rider-ftp"
          type="number"
          inputMode="numeric"
          min={50}
          max={600}
          value={ftp}
          onChange={(e) => setFtp(e.target.value)}
          required
        />
        <p className="text-xs text-muted-foreground">{tr('用于把课程强度百分比换算为目标功率。')}</p>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <div className="flex justify-end">
        <Button type="submit" className="h-10 w-full sm:w-auto">{tr('保存')}</Button>
      </div>
    </form>
  );
}

export default function RiderProfileDialog({
  open,
  onOpenChange,
  initialWeightKg,
  initialFtp,
  onSave,
  stravaConnected,
  onStravaConnected
}: RiderProfileFormProps & {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  stravaConnected: boolean;
  onStravaConnected: (conn: StravaConnection) => void;
}) {
  const [stravaOpen, setStravaOpen] = useState(false);
  const title = tr('骑行者资料');

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline" size="icon" className="size-11" aria-label={title} title={title}>
          <UserRound aria-hidden="true" />
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md">
        <DialogHeader className="pr-8">
          <DialogTitle className="text-lg">{title}</DialogTitle>
          <DialogDescription>{tr('体重和 FTP 保存在本机，训练时自动使用。')}</DialogDescription>
        </DialogHeader>
        <RiderProfileForm
          initialWeightKg={initialWeightKg}
          initialFtp={initialFtp}
          onSave={(weightKg, ftp) => {
            onSave(weightKg, ftp);
            onOpenChange(false);
          }}
        />

        {STRAVA_ENABLED && !stravaConnected && (
          <div className="space-y-2 border-t pt-4">
            <p className="text-xs text-muted-foreground">
              {tr('绑定后可在训练结算页一键上传骑行记录；和 MyWhoosh 一样使用 Strava OAuth 授权。')}
            </p>
            <Button variant="outline" className="w-full sm:w-auto" onClick={() => setStravaOpen(true)}>
              <Link2 />{tr('绑定 Strava')}
            </Button>
          </div>
        )}
      </DialogContent>
      {STRAVA_ENABLED && (
        <StravaBindDialog
          open={stravaOpen}
          onOpenChange={setStravaOpen}
          onConnected={onStravaConnected}
        />
      )}
    </Dialog>
  );
}
