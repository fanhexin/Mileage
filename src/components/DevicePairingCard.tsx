import { Loader2, Lock, RefreshCw, Unplug } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { cn } from 'cn';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { DeviceSnapshot } from '@/lib/types';
import { tr } from '@/lib/i18n';

/** Shared device card used by the pairing dialog and the connect page. */
export default function DevicePairingCard({
  icon: Icon,
  title,
  description,
  badge,
  device,
  busy,
  disabled = false,
  onConnect,
  onDisconnect,
  hint
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  badge: string;
  device: DeviceSnapshot | null;
  busy: boolean;
  disabled?: boolean;
  onConnect: () => void;
  onDisconnect?: () => void;
  hint?: string;
}) {
  return (
    <div
      className={cn(
        'rounded-xl p-3 ring-1 transition-colors',
        device ? 'bg-primary/[0.04] ring-primary/30' : 'bg-card ring-foreground/10'
      )}
    >
      <div className="flex items-center gap-3">
        <div
          className={cn(
            'grid size-10 shrink-0 place-items-center rounded-lg',
            device ? 'bg-primary/15' : 'bg-muted'
          )}
        >
          <Icon className="size-5" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5" aria-live="polite">
            <p className="text-sm font-medium">{title}</p>
            {device ? (
              <Badge variant="secondary" className="h-5 gap-1 px-2 text-[10px]">
                <span className="size-1.5 rounded-full bg-lime-400" aria-hidden="true" />
                {tr('已连接')}
              </Badge>
            ) : (
              <Badge variant="outline" className="h-5 px-2 text-[10px]">{badge}</Badge>
            )}
          </div>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">
            {device ? device.name : description}
          </p>
          {hint && (
            <p className="mt-1 flex items-center gap-1 text-[11px] text-muted-foreground">
              <Lock className="size-3 shrink-0" aria-hidden="true" />{hint}
            </p>
          )}
        </div>
      </div>
      <div className="mt-3 flex items-stretch gap-2">
        <Button
          size="sm"
          variant={device ? 'outline' : 'default'}
          className="h-9 min-w-0 flex-1 sm:flex-none"
          onClick={onConnect}
          disabled={disabled || busy}
        >
          {busy ? <Loader2 className="animate-spin" /> : device ? <RefreshCw /> : <Icon />}
          {busy ? tr('扫描中…') : device ? tr('重新扫描') : tr('扫描并连接')}
        </Button>
        {device && onDisconnect && (
          <Button
            size="sm"
            variant="ghost"
            className="h-9 shrink-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
            onClick={onDisconnect}
          >
            <Unplug />{tr('断开')}
          </Button>
        )}
      </div>
    </div>
  );
}
