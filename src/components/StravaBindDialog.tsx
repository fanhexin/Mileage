import { useState } from 'react';
import { ExternalLink, Link2, Loader2 } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { beginStravaAuth, loadStravaClient, stravaRedirectUri } from '@/lib/strava';
import type { StravaConnection } from '@/lib/strava';
import { tr } from '@/lib/i18n';

export default function StravaBindDialog({
  open,
  onOpenChange,
  onConnected
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConnected: (conn: StravaConnection) => void;
}) {
  const stored = loadStravaClient();
  const [clientId, setClientId] = useState(stored.clientId);
  const [clientSecret, setClientSecret] = useState(stored.clientSecret);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const redirectUri = stravaRedirectUri();

  const connect = async () => {
    setError(null);
    setBusy(true);
    try {
      const conn = await beginStravaAuth(clientId.trim(), clientSecret.trim(), 'bind');
      onConnected(conn);
      onOpenChange(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] flex-col gap-3 overflow-hidden sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg">
            <Link2 className="size-4" />{tr('绑定 Strava')}
          </DialogTitle>
          <DialogDescription className="text-xs leading-relaxed">
            {tr('和 MyWhoosh 一样通过 Strava OAuth 授权：完成训练后可将骑行记录直接上传到 Strava。')}
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1 text-xs text-muted-foreground">
          <ol className="list-decimal space-y-1 pl-4 leading-relaxed">
            <li>
              {tr('在')}{' '}
              <a
                className="inline-flex items-center gap-0.5 text-foreground underline underline-offset-2"
                href="https://www.strava.com/settings/api"
                target="_blank"
                rel="noreferrer"
              >
                strava.com/settings/api <ExternalLink className="size-3" />
              </a>{' '}
              {tr('创建一个 API 应用。')}
            </li>
            <li>{tr('把下方回调地址填到该应用的 Authorization Callback Domain / URL。')}</li>
            <li>{tr('填入 Client ID 与 Client Secret，点击授权。')}</li>
          </ol>

          <div className="space-y-1.5">
            <Label className="text-[11px] text-muted-foreground">{tr('回调地址')}</Label>
            <Input readOnly value={redirectUri} className="h-8 font-mono text-[11px]" onFocus={(e) => e.target.select()} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="strava-client-id" className="text-[11px] text-muted-foreground">Client ID</Label>
            <Input
              id="strava-client-id"
              value={clientId}
              inputMode="numeric"
              autoComplete="off"
              onChange={(e) => setClientId(e.target.value)}
              className="h-8"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="strava-client-secret" className="text-[11px] text-muted-foreground">Client Secret</Label>
            <Input
              id="strava-client-secret"
              value={clientSecret}
              type="password"
              autoComplete="off"
              onChange={(e) => setClientSecret(e.target.value)}
              className="h-8"
            />
            <p className="text-[10px] leading-relaxed text-muted-foreground">
              {tr('凭证只保存在本机浏览器；静态站点没有后端，无法隐藏 Client Secret，请使用自己的 Strava 应用。')}
            </p>
          </div>

          {error && (
            <Alert variant="destructive">
              <AlertDescription className="text-xs">{error}</AlertDescription>
            </Alert>
          )}
        </div>

        <DialogFooter className="flex-col gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>{tr('取消')}</Button>
          <Button onClick={() => void connect()} disabled={busy || !clientId.trim() || !clientSecret.trim()}>
            {busy ? <Loader2 className="animate-spin" /> : <ExternalLink />}
            {busy ? tr('等待授权…') : tr('打开 Strava 授权')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
