import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Gauge, Languages, Link2, Scale, UserRound } from 'lucide-react';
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
import { setLang, tr, useLang } from '@/lib/i18n';
import type { Lang } from '@/lib/i18n';

interface RiderProfileFormProps {
  initialWeightKg: number;
  initialFtp: number;
  onSave: (weightKg: number, ftp: number) => void;
}

/** Staged language picker: the choice is applied by the Save button. */
function LanguageSwitcher({ value, onChange }: { value: Lang; onChange: (lang: Lang) => void }) {
  const options = [
    { value: 'zh' as const, label: '中文' },
    { value: 'en' as const, label: 'English' }
  ];
  return (
    <div className="space-y-2 border-t pt-4">
      <p id="language-label" className="flex items-center gap-2 text-sm font-medium">
        <Languages className="size-3.5 text-muted-foreground" />{tr('界面语言')}
      </p>
      <div role="group" aria-labelledby="language-label" className="flex gap-1 rounded-lg border p-0.5">
        {options.map((option) => (
          <Button
            key={option.value}
            type="button"
            size="sm"
            variant={value === option.value ? 'secondary' : 'ghost'}
            className="h-9 flex-1"
            aria-pressed={value === option.value}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </Button>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">{tr('点击「保存」后切换，并保存在本机。')}</p>
    </div>
  );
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
    <form id="rider-profile-form" onSubmit={submit} className="space-y-4">
      <div className="space-y-3 rounded-lg border bg-muted/20 p-3">
        <div className="grid grid-cols-[5rem_minmax(0,1fr)] items-center gap-x-3 gap-y-1">
          <Label htmlFor="rider-weight" className="col-start-1 row-start-1">
            <Scale className="size-3.5 text-muted-foreground" />{tr('体重')}
          </Label>
          <div className="relative col-start-2 row-start-1">
            <Input
              id="rider-weight"
              type="number"
              inputMode="decimal"
              min={30}
              max={250}
              step={0.1}
              value={weight}
              onChange={(e) => setWeight(e.target.value)}
              className="h-9 pr-9 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
              required
            />
            <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-xs text-muted-foreground">kg</span>
          </div>
          <p className="col-start-2 row-start-2 text-xs text-muted-foreground">{tr('用于估算训练速度与累计里程。')}</p>
        </div>
        <div className="grid grid-cols-[5rem_minmax(0,1fr)] items-center gap-x-3 gap-y-1">
          <Label htmlFor="rider-ftp" className="col-start-1 row-start-1">
            <Gauge className="size-3.5 text-muted-foreground" />{tr('FTP')}
          </Label>
          <div className="relative col-start-2 row-start-1">
            <Input
              id="rider-ftp"
              type="number"
              inputMode="numeric"
              min={50}
              max={600}
              value={ftp}
              onChange={(e) => setFtp(e.target.value)}
              className="h-9 pr-9 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
              required
            />
            <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-xs text-muted-foreground">W</span>
          </div>
          <p className="col-start-2 row-start-2 text-xs text-muted-foreground">{tr('用于把课程强度百分比换算为目标功率。')}</p>
        </div>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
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
  const activeLang = useLang();
  const [pendingLang, setPendingLang] = useState<Lang>(activeLang);
  // Discard an unapplied pick when the dialog is reopened.
  useEffect(() => {
    if (open) setPendingLang(activeLang);
  }, [open, activeLang]);
  const title = tr('骑行者资料');

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline" size="icon" className="size-11" aria-label={title} title={title}>
          <UserRound aria-hidden="true" />
        </Button>
      </DialogTrigger>
      <DialogContent
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md"
        onOpenAutoFocus={(event) => event.preventDefault()}
      >
        <DialogHeader className="pr-8">
          <DialogTitle className="text-lg">{title}</DialogTitle>
          <DialogDescription>{tr('体重和 FTP 保存在本机，训练时自动使用。')}</DialogDescription>
        </DialogHeader>
        <RiderProfileForm
          initialWeightKg={initialWeightKg}
          initialFtp={initialFtp}
          onSave={(weightKg, ftp) => {
            onSave(weightKg, ftp);
            if (pendingLang !== activeLang) setLang(pendingLang);
            onOpenChange(false);
          }}
        />

        {STRAVA_ENABLED && !stravaConnected && (
          <div className="space-y-2 border-t pt-4">
            <p className="flex items-center gap-2 text-sm font-medium">
              <Link2 className="size-3.5 text-muted-foreground" />Strava
            </p>
            <p className="text-xs text-muted-foreground">
              {tr('绑定后可在训练结算页一键上传骑行记录；和 MyWhoosh 一样使用 Strava OAuth 授权。')}
            </p>
            <Button variant="outline" className="h-9 w-full sm:w-auto" onClick={() => setStravaOpen(true)}>
              {tr('绑定 Strava')}
            </Button>
          </div>
        )}
        <LanguageSwitcher value={pendingLang} onChange={setPendingLang} />

        <div className="flex justify-end">
          <Button type="submit" form="rider-profile-form" className="h-9 w-full sm:w-auto">{tr('保存')}</Button>
        </div>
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
