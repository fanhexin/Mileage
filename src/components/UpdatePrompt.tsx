import { useEffect, useState, useSyncExternalStore } from 'react';
import { ArrowUpCircle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { tr } from '@/lib/i18n';
import { applyUpdate, checkForUpdates, isUpdateReady, subscribeUpdate } from '@/lib/pwa';

const REMIND_MS = 10 * 60_000;

export function UpdatePrompt({ training }: { training: boolean }) {
  const ready = useSyncExternalStore(subscribeUpdate, isUpdateReady);
  const [later, setLater] = useState(false);
  const [checking, setChecking] = useState(false);
  const [applying, setApplying] = useState(false);
  const [failed, setFailed] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!later) return;
    const timer = window.setTimeout(() => setLater(false), REMIND_MS);
    return () => window.clearTimeout(timer);
  }, [later]);

  async function check() {
    setLater(false);
    setChecking(true);
    setMessage('');
    try {
      const result = await checkForUpdates();
      if (result === 'current') setMessage(tr('已是最新版本'));
      if (result === 'pending') setMessage(tr('正在等待更新就绪，完成后会提醒你。'));
      if (result === 'error') setMessage(tr('检查失败，请检查网络后重试。'));
    } finally {
      setChecking(false);
    }
  }

  async function refresh() {
    setFailed(false);
    setApplying(true);
    setMessage('');
    try {
      await applyUpdate();
    } catch {
      setApplying(false);
      setFailed(true);
    }
  }

  if (training) return null;
  return (
    <>
      <footer className="px-3 pb-5 text-center text-xs text-muted-foreground">
        <div className="flex flex-wrap items-center justify-center gap-x-2">
          <span>{tr('当前版本')} {__BUILD_ID__}</span>
          <Button variant="ghost" className="h-11 text-xs" disabled={checking} onClick={check}>
            <RefreshCw />{checking ? tr('正在检查…') : tr('检查更新')}
          </Button>
        </div>
        <p role="status">{!ready && message}</p>
      </footer>
      <Dialog open={ready && !later} onOpenChange={(open) => {
        if (!open && !applying) setLater(true);
      }}>
        <DialogContent showCloseButton={false} className="gap-5">
          <DialogHeader className="items-center gap-3 pt-2 text-center">
            <div className="flex size-12 items-center justify-center rounded-full bg-muted">
              <ArrowUpCircle className="size-6" aria-hidden="true" />
            </div>
            <DialogTitle className="text-lg font-semibold">{tr('新版本已就绪')}</DialogTitle>
            <DialogDescription className="text-balance">
              {tr('刷新后即可使用新版本。')}<br />
              {tr('选择“稍后”，10 分钟后再提醒你。')}
            </DialogDescription>
          </DialogHeader>
          {failed && (
            <p role="alert" className="text-center text-sm text-destructive">{tr('更新失败，请重试。')}</p>
          )}
          <DialogFooter className="grid grid-cols-2 border-border">
            <Button variant="outline" className="h-11" disabled={applying} onClick={() => setLater(true)}>{tr('稍后')}</Button>
            <Button className="h-11" disabled={applying} onClick={refresh}>
              <RefreshCw />{applying ? tr('正在更新…') : tr('立即刷新')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
