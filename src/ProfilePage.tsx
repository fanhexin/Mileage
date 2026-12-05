import { useState } from 'react';
import { ArrowRight, Gauge, Link2, Scale, ShieldCheck } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import StravaBindDialog from '@/components/StravaBindDialog';
import type { StravaConnection } from '@/lib/strava';
import { STRAVA_ENABLED } from '@/lib/features';
import { tr } from '@/lib/i18n';

export default function ProfilePage({
  onSave,
  onBack,
  initialWeightKg,
  initialFtp,
  hasProfile,
  stravaConnected,
  onStravaConnected,
  onSkipStrava
}: {
  onSave: (weightKg: number, ftp: number) => void;
  onBack: () => void;
  initialWeightKg: number;
  initialFtp: number;
  hasProfile: boolean;
  stravaConnected: boolean;
  onStravaConnected: (conn: StravaConnection) => void;
  onSkipStrava: () => void;
}) {
  const [weight, setWeight] = useState(String(initialWeightKg));
  const [ftp, setFtp] = useState(String(initialFtp));
  const [error, setError] = useState<string | null>(null);
  const [stravaOpen, setStravaOpen] = useState(false);

  const submit = (event: React.FormEvent) => {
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
    <main className="connect-page mx-auto w-full max-w-4xl px-3 py-4 sm:px-6 sm:py-6">
      <Card className="mx-auto w-full max-w-md">
        <CardHeader className="gap-2 p-4 pb-3 sm:p-6 sm:pb-4">
          <div className="flex items-center justify-between">
            <Badge variant="secondary">{tr('步骤 2 / 3')}</Badge>
            <ShieldCheck className="size-4 text-muted-foreground" />
          </div>
          <CardTitle className="text-2xl leading-tight tracking-tight sm:text-3xl">{tr('骑行者资料')}</CardTitle>
          <CardDescription className="text-sm leading-relaxed">
            {hasProfile
              ? (STRAVA_ENABLED
                ? tr('可以在这里绑定 Strava；体重与 FTP 沿用上次保存的数值，按需调整后继续。')
                : tr('体重与 FTP 沿用上次保存的数值，按需调整后继续。'))
              : tr('首次使用需要设置体重和 FTP。资料会保存在本机，之后进入训练时会自动读取。')}
          </CardDescription>
        </CardHeader>
        <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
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
                step={5}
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

            <div className="flex flex-col gap-2 pt-2 sm:flex-row-reverse">
              <Button type="submit" className="w-full sm:w-auto">
                {tr('保存并继续')} <ArrowRight />
              </Button>
              <Button type="button" variant="ghost" className="w-full sm:w-auto" onClick={onBack}>
                {tr('返回连接')}
              </Button>
              {STRAVA_ENABLED && hasProfile && !stravaConnected && (
                <Button type="button" variant="link" className="w-full text-xs sm:w-auto" onClick={onSkipStrava}>
                  {tr('暂不绑定 Strava，直接进入课程')}
                </Button>
              )}
            </div>
          </form>
        </CardContent>
      </Card>

      {STRAVA_ENABLED && !stravaConnected && (
        <Card className="mx-auto w-full max-w-md">
          <CardHeader className="gap-1 p-4 pb-2 sm:p-6 sm:pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Link2 className="size-4 text-muted-foreground" />{tr('绑定 Strava')}
            </CardTitle>
            <CardDescription className="text-xs leading-relaxed">
              {tr('绑定后可在训练结算页一键上传骑行记录；和 MyWhoosh 一样使用 Strava OAuth 授权。')}
            </CardDescription>
          </CardHeader>
          <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
            <Button variant="outline" className="w-full sm:w-auto" onClick={() => setStravaOpen(true)}>
              <Link2 />{tr('绑定 Strava')}
            </Button>
          </CardContent>
        </Card>
      )}

      <StravaBindDialog
        open={stravaOpen}
        onOpenChange={setStravaOpen}
        onConnected={onStravaConnected}
      />
    </main>
  );
}
