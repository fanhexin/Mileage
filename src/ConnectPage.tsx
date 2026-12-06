import { cn } from 'cn';
import {
  AlertTriangle,
  ArrowRight,
  Bluetooth,
  HeartPulse,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Unplug,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import type { ScanMode } from '@/lib/bluetooth';
import type { DeviceSnapshot } from '@/lib/types';
import { tr } from '@/lib/i18n';

function DeviceEntry({
  icon: Icon,
  title,
  description,
  badge,
  device,
  busy,
  disabled,
  onConnect,
  onDisconnect
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  badge?: string;
  device: DeviceSnapshot | null;
  busy: boolean;
  disabled: boolean;
  onConnect: () => void;
  onDisconnect: (id: string) => void;
}) {
  return (
    <div className={cn('connect-device-entry', device && 'connected')}>
      <div className="flex items-center gap-3">
        <div className="connect-device-icon"><Icon className="size-5" /></div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <p className="text-sm font-medium">{title}</p>
            <Badge variant={badge === tr('可选') ? 'outline' : 'default'} className="h-4 px-1.5 text-[10px]">
              {tr(badge ?? '可选')}
            </Badge>
            {device && (
              <Badge variant="secondary" className="h-4 px-1.5 text-[10px]">{tr('已连接')}</Badge>
            )}
          </div>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">
            {device ? device.name : description}
          </p>
        </div>
      </div>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <Button size="sm" className="w-full sm:w-auto" disabled={disabled} onClick={onConnect}>
          {busy ? <Loader2 className="animate-spin" /> : device ? <RefreshCw /> : <Bluetooth />}
          {busy ? tr('扫描中…') : device ? tr('重新扫描') : tr('扫描并连接')}
        </Button>
        {device && (
          <Button size="sm" variant="ghost" className="w-full sm:w-auto" onClick={() => onDisconnect(device.id)}>
            <Unplug />{tr('断开')}
          </Button>
        )}
      </div>
    </div>
  );
}

export default function ConnectPage({
  supported,
  secure,
  devices,
  trainerConnected,
  busyMode,
  error,
  onConnect,
  onDisconnect,
  onNext
}: {
  supported: boolean;
  secure: boolean;
  devices: DeviceSnapshot[];
  trainerConnected: boolean;
  busyMode: ScanMode | null;
  error: string | null;
  onConnect: (mode: ScanMode) => void;
  onDisconnect: (id: string) => void;
  onNext: () => void;
}) {
  const trainerDevice = devices.find((d) => d.roles.some((r) => r.role === 'trainer')) ?? null;
  const heartRateDevice = devices.find((d) => d.roles.some((r) => r.role === 'heartRate')) ?? null;
  const readiness = trainerConnected ? (heartRateDevice ? 100 : 75) : 25;
  const canConnect = supported && secure;

  return (
    <main className="connect-page mx-auto w-full max-w-4xl px-3 py-4 sm:px-6 sm:py-6">
      {(!supported || !secure) && (
        <Alert variant="destructive">
          <AlertTriangle />
          <AlertTitle>{tr('浏览器环境不支持 Web Bluetooth')}</AlertTitle>
          <AlertDescription>
            {!secure && tr('Web Bluetooth 需要 HTTPS 或 localhost。')}
            {!supported && tr('建议使用桌面版 Chrome / Edge 或 Android Chrome。')}
          </AlertDescription>
        </Alert>
      )}

      <Card className="connect-hero">
        <CardHeader className="gap-2 p-4 pb-3 sm:p-6 sm:pb-4">
          <div className="flex items-center justify-between">
            <Badge variant="secondary">{tr('步骤 1 / 3')}</Badge>
            <span className="text-xs tabular-nums text-muted-foreground">{tr('准备度 {value}%', { value: readiness })}</span>
          </div>
          <CardTitle className="text-2xl leading-tight tracking-tight sm:text-3xl">{tr('连接骑行设备')}</CardTitle>
          <CardDescription className="text-sm leading-relaxed">
            {tr('连接骑行台即可开始 ERG 训练，心率带可选；也可以先跳过，进入课程后再回来连接。')}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 p-4 pt-0 sm:p-6 sm:pt-0">
          <Progress value={readiness} className="h-1.5" />

          {error && (
            <Alert variant="destructive">
              <AlertTriangle />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <DeviceEntry
              icon={ShieldCheck}
              title={tr('智能骑行台')}
              description="FTMS / Cycling Power / Tacx FEC / Wahoo"
              badge={tr('推荐')}
              device={trainerDevice}
              busy={busyMode === 'trainers'}
              disabled={!!busyMode || !canConnect}
              onConnect={() => onConnect('trainers')}
              onDisconnect={onDisconnect}
            />
            <DeviceEntry
              icon={HeartPulse}
              title={tr('心率带')}
              description="Heart Rate · 0x180D"
              badge={tr('可选')}
              device={heartRateDevice}
              busy={busyMode === 'heartRate'}
              disabled={!!busyMode || !canConnect}
              onConnect={() => onConnect('heartRate')}
              onDisconnect={onDisconnect}
            />
          </div>
        </CardContent>
      </Card>

      <div className="connect-next">
        <div className="flex items-center gap-2.5">
          <div className="connect-next-icon"><ShieldCheck className="size-4" /></div>
          <div>
            <p className="text-sm font-medium">{tr('设备连接状态')}</p>
            <p className="text-xs text-muted-foreground">
              {trainerConnected
                ? tr('当前已连接 {count} 台设备', { count: devices.length })
                : tr('当前已连接 {count} 台设备，也可以跳过稍后再连', { count: devices.length })}
            </p>
          </div>
        </div>
        {trainerConnected ? (
          <Button className="w-full sm:w-auto" onClick={onNext}>
            {tr('下一步：选择课程')} <ArrowRight />
          </Button>
        ) : (
          <Button variant="outline" className="w-full sm:w-auto" onClick={onNext}>
            {tr('跳过连接，直接选课程')} <ArrowRight />
          </Button>
        )}
      </div>
      <p className="text-center text-[10px] text-muted-foreground">{tr('当前版本')} {__BUILD_ID__}</p>
    </main>
  );
}
