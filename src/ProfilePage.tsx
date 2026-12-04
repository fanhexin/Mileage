import { useState } from 'react';
import { ArrowRight, Gauge, Scale, ShieldCheck } from 'lucide-react';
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

export default function ProfilePage({
  onSave,
  onBack
}: {
  onSave: (weightKg: number, ftp: number) => void;
  onBack: () => void;
}) {
  const [weight, setWeight] = useState('75');
  const [ftp, setFtp] = useState('200');
  const [error, setError] = useState<string | null>(null);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const weightKg = Number(weight);
    const ftpWatts = Number(ftp);
    if (!Number.isFinite(weightKg) || weightKg < 30 || weightKg > 250) {
      setError('请输入 30–250 kg 之间的体重。');
      return;
    }
    if (!Number.isFinite(ftpWatts) || ftpWatts < 50 || ftpWatts > 600) {
      setError('请输入 50–600 W 之间的 FTP。');
      return;
    }
    setError(null);
    onSave(weightKg, ftpWatts);
  };

  return (
    <main className="connect-page">
      <Card className="mx-auto w-full max-w-md">
        <CardHeader className="gap-2 p-4 pb-3 sm:p-6 sm:pb-4">
          <div className="flex items-center justify-between">
            <Badge variant="secondary">步骤 2 / 3</Badge>
            <ShieldCheck className="size-4 text-muted-foreground" />
          </div>
          <CardTitle className="text-2xl leading-tight tracking-tight sm:text-3xl">骑行者资料</CardTitle>
          <CardDescription className="text-sm leading-relaxed">
            首次使用需要设置体重和 FTP。资料会保存在本机，之后进入训练时会自动读取。
          </CardDescription>
        </CardHeader>
        <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
          <form onSubmit={submit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="rider-weight" className="flex items-center gap-2">
                <Scale className="size-3.5 text-muted-foreground" />体重（kg）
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
              <p className="text-xs text-muted-foreground">用于估算训练速度与累计里程。</p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="rider-ftp" className="flex items-center gap-2">
                <Gauge className="size-3.5 text-muted-foreground" />FTP（W）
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
              <p className="text-xs text-muted-foreground">用于把课程强度百分比换算为目标功率。</p>
            </div>

            {error && (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

            <div className="flex flex-col gap-2 pt-2 sm:flex-row-reverse">
              <Button type="submit" className="w-full sm:w-auto">
                保存并继续 <ArrowRight />
              </Button>
              <Button type="button" variant="ghost" className="w-full sm:w-auto" onClick={onBack}>
                返回连接
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}
