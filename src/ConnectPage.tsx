import { AlertTriangle, ArrowRight, Bike, HeartPulse } from 'lucide-react';
import DevicePairingCard from '@/components/DevicePairingCard';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@/components/ui/card';
import type { ScanMode } from '@/lib/bluetooth';
import type { DeviceSnapshot } from '@/lib/types';
import { tr } from '@/lib/i18n';

export default function ConnectPage({
  supported,
  secure,
  devices,
  trainerConnected,
  busyMode,
  error,
  onConnect,
  onDisconnect,
  onChooseWorkout
}: {
  supported: boolean;
  secure: boolean;
  devices: DeviceSnapshot[];
  trainerConnected: boolean;
  busyMode: ScanMode | null;
  error: string | null;
  onConnect: (mode: ScanMode) => void;
  onDisconnect: (id: string) => void;
  onChooseWorkout: () => void;
}) {
  const connectedDevices = devices.filter((device) => device.connected);
  const trainerDevice = connectedDevices.find((d) => d.roles.some((r) => r.role === 'trainer')) ?? null;
  const heartRateDevice = connectedDevices.find((d) => d.roles.some((r) => r.role === 'heartRate')) ?? null;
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
          <CardTitle className="text-2xl leading-tight tracking-tight sm:text-3xl">{tr('连接骑行设备')}</CardTitle>
          <CardDescription className="text-sm leading-relaxed">
            {tr('连接骑行台即可开始 ERG 训练。')}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 p-4 pt-0 sm:p-6 sm:pt-0">
          {error && (
            <Alert variant="destructive">
              <AlertTriangle />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <DevicePairingCard
              icon={Bike}
              title={tr('智能骑行台')}
              description="FTMS / Cycling Power / Tacx FEC / Wahoo"
              badge={tr('必选')}
              device={trainerDevice}
              busy={busyMode === 'trainers'}
              disabled={!!busyMode || !canConnect}
              onConnect={() => onConnect('trainers')}
              onDisconnect={() => {
                if (trainerDevice) onDisconnect(trainerDevice.id);
              }}
            />
            <DevicePairingCard
              icon={HeartPulse}
              title={tr('心率带')}
              description="Heart Rate · 0x180D"
              badge={tr('可选')}
              device={heartRateDevice}
              busy={busyMode === 'heartRate'}
              disabled={!!busyMode || !canConnect}
              onConnect={() => onConnect('heartRate')}
              onDisconnect={() => {
                if (heartRateDevice) onDisconnect(heartRateDevice.id);
              }}
            />
          </div>
        </CardContent>
      </Card>

      <div className="connect-next">
        <Button variant={trainerConnected ? 'default' : 'outline'} className="h-9 w-full sm:w-auto" onClick={onChooseWorkout}>
          {trainerConnected ? tr('选择课程') : tr('跳过连接，直接选课程')} <ArrowRight />
        </Button>
      </div>
    </main>
  );
}
