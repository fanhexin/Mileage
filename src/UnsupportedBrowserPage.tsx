import { useState } from 'react';
import { ArrowRight, Copy, ExternalLink, Globe, RefreshCw, Share, Smartphone } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { tr } from '@/lib/i18n';

const BEACIO_APP_STORE = 'https://apps.apple.com/app/id6761301368';

function isIOS(): boolean {
  const ua = navigator.userAgent;
  if (/iPad|iPhone|iPod/.test(ua)) return true;
  // iPadOS 13+ reports itself as a Mac; touch points give it away.
  return navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
}

function isAndroid(): boolean {
  return /Android/i.test(navigator.userAgent);
}

function Step({ index, text }: { index: number; text: string }) {
  return (
    <li className="flex gap-3">
      <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-muted text-[11px] font-semibold tabular-nums">
        {index}
      </span>
      <span className="text-sm leading-relaxed">{text}</span>
    </li>
  );
}

/**
 * Shown when `navigator.bluetooth` is missing. iOS needs the free beacio Safari
 * extension; Android needs a Chromium browser (Chrome) instead of an in-app webview.
 */
export default function UnsupportedBrowserPage({ onContinue }: { onContinue: () => void }) {
  const ios = isIOS();
  const android = isAndroid();
  const [copied, setCopied] = useState(false);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const iosSteps = [
    tr('用 Safari 打开本页。如果是从微信等 App 里点开的，请点右上角菜单，选择“在 Safari 中打开”。'),
    tr('在 App Store 安装免费的 beacio 扩展（需要 iOS / iPadOS 18 或更高版本）。'),
    tr('打开“设置 → App → Safari → 扩展”，启用 beacio，并允许它访问网页。'),
    tr('在 Safari 地址栏左侧点“页面菜单”按钮（aA / 扩展图标）→ beacio → 选择“在所有网站上允许”。不要选“允许一天”，它第二天会自动失效。'),
    tr('回到本页刷新，允许蓝牙权限，然后点“扫描骑行台”即可连接。')
  ];

  const androidSteps = [
    tr('用 Chrome 浏览器打开本页。微信、QQ 等 App 的内置浏览器不支持 Web Bluetooth。'),
    tr('把 Chrome 更新到最新版本，并在系统设置中允许 Chrome 使用“附近的设备 / 蓝牙”权限。'),
    tr('刷新本页，点“扫描骑行台”，在浏览器弹窗中选择你的骑行台。')
  ];

  const steps = ios ? iosSteps : android ? androidSteps : [tr('请使用桌面版 Chrome / Edge，或 Android 版 Chrome 打开本页。')];

  return (
    <main className="mx-auto flex w-full max-w-xl flex-col gap-3 px-3 py-4 sm:gap-4 sm:px-6 sm:py-6">
      <Card>
        <CardHeader className="gap-2 p-4 sm:p-6 sm:pb-4">
          <div className="flex items-center justify-between">
            <Badge variant="secondary" className="gap-1">
              {ios ? <Share className="size-3" /> : android ? <Globe className="size-3" /> : <Smartphone className="size-3" />}
              {ios ? 'iOS' : android ? 'Android' : 'Desktop'}
            </Badge>
            <span className="text-[11px] text-muted-foreground">{tr('需要 Web Bluetooth')}</span>
          </div>
          <CardTitle className="text-2xl leading-tight tracking-tight sm:text-3xl">
            {ios
              ? tr('在 iPhone / iPad 上连接骑行台')
              : android
                ? tr('在 Android 上连接骑行台')
                : tr('当前浏览器不支持 Web Bluetooth')}
          </CardTitle>
          <CardDescription className="text-sm leading-relaxed">
            {ios
              ? tr('Safari 本身还不支持 Web Bluetooth。安装免费的 beacio Safari 扩展后，按下面步骤允许它在本站运行，即可正常连接骑行台。')
              : android
                ? tr('当前浏览器没有提供 Web Bluetooth。请改用 Chrome 打开本页，即可连接骑行台。')
                : tr('请改用桌面版 Chrome / Edge，或 Android 版 Chrome 打开本页后重试。')}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 p-4 pt-0 sm:p-6 sm:pt-0">
          <ol className="space-y-3">
            {steps.map((text, index) => (
              <Step key={index} index={index + 1} text={text} />
            ))}
          </ol>

          {ios && (
            <div className="rounded-lg border bg-muted/30 p-3 text-xs leading-relaxed text-muted-foreground">
              {tr('注意：无痕浏览会禁用扩展；本页必须通过 HTTPS 打开。安装扩展后如果仍提示不支持，请确认选择的是“在所有网站上允许”。')}
            </div>
          )}

          <div className="rounded-lg border bg-muted/30 p-3">
            <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{tr('当前页面地址')}</p>
            <p className="mt-1 break-all font-mono text-[11px]">{window.location.href}</p>
            <Button size="sm" variant="outline" className="mt-2" onClick={() => void copyLink()}>
              <Copy />{copied ? tr('已复制') : tr('复制链接')}
            </Button>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            {ios && (
              <Button asChild className="w-full sm:w-auto">
                <a href={BEACIO_APP_STORE} target="_blank" rel="noreferrer">
                  <ExternalLink />{tr('App Store 安装 beacio')}
                </a>
              </Button>
            )}
            <Button variant={ios ? 'outline' : 'default'} className="w-full sm:w-auto" onClick={() => window.location.reload()}>
              <RefreshCw />{tr('已安装，重新检测')}
            </Button>
            <Button variant="ghost" className="w-full sm:w-auto" onClick={onContinue}>
              {tr('先浏览课程')} <ArrowRight />
            </Button>
          </div>
        </CardContent>
      </Card>
    </main>
  );
}
