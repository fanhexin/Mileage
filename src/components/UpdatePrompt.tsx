import { useEffect, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { tr } from '@/lib/i18n';
import { applyUpdate, subscribeUpdate } from '@/lib/pwa';

export function UpdatePrompt() {
  const [ready, setReady] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => subscribeUpdate(setReady), []);

  if (!ready || dismissed) return null;

  return (
    <div className="pointer-events-none fixed inset-x-3 bottom-3 z-50 flex justify-center sm:inset-x-auto sm:right-4 sm:justify-end">
      <Card className="pointer-events-auto w-full max-w-sm flex-row items-center gap-3 p-3 shadow-lg">
        <RefreshCw className="size-4 shrink-0 text-muted-foreground" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">{tr('新版本已就绪')}</p>
          <p className="text-xs text-muted-foreground">{tr('刷新后即可使用最新的课程与修复。')}</p>
        </div>
        <Button size="sm" onClick={applyUpdate}>{tr('刷新')}</Button>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label={tr('稍后')}
          onClick={() => setDismissed(true)}
        >
          <X />
        </Button>
      </Card>
    </div>
  );
}
