/**
 * Minimal two-language i18n: Simplified Chinese (source) and English.
 *
 * The UI strings are authored in Chinese; `tr()` maps them to English when the
 * browser/OS locale is not Chinese. No manual switch is exposed — the locale is
 * detected once from `navigator.languages`.
 */

export type Lang = 'zh' | 'en';

function detectLang(): Lang {
  if (typeof window !== 'undefined') {
    // QA / sharing helper: ?lang=en forces a locale without a UI switch.
    const forced = new URLSearchParams(window.location.search).get('lang');
    if (forced === 'zh' || forced === 'en') return forced;
  }
  if (typeof navigator === 'undefined') return 'zh';
  const candidates = [navigator.language, ...(navigator.languages ?? [])].filter(Boolean);
  return candidates.some((value) => value.toLowerCase().startsWith('zh')) ? 'zh' : 'en';
}

export const lang: Lang = detectLang();
export const isZh = lang === 'zh';

if (typeof document !== 'undefined') {
  document.documentElement.lang = isZh ? 'zh-CN' : 'en';
}

/** Chinese → English UI dictionary. */
const en: Record<string, string> = {
  // ---- App shell ----
  '第 1 步 · 连接骑行台与外设': 'Step 1 · Trainer & sensors',
  '第 2 步 · 骑行者资料': 'Step 2 · Rider profile',
  '第 3 步 · 选择课程': 'Step 3 · Workouts',
  '第 4 步 · 训练中': 'Step 4 · Training',
  '骑行台已就绪': 'Trainer ready',
  '等待骑行台': 'Waiting for trainer',
  '环境提示：': 'Environment: ',
  'Web Bluetooth 需要 HTTPS 或 localhost；': 'Web Bluetooth needs HTTPS or localhost. ',
  '当前浏览器不支持 Web Bluetooth，建议使用桌面版 Chrome / Edge 或 Android Chrome。':
    'This browser does not support Web Bluetooth. Use desktop Chrome / Edge or Android Chrome.',
  '尚未连接骑行台，无法开始 ERG 训练。请返回连接页连接骑行台。':
    'No trainer connected, ERG training cannot start. Connect a trainer first.',
  '骑行台未连接，无法启用 ERG 模式。': 'Trainer is not connected; ERG mode is unavailable.',
  '骑行台未连接，无法设置目标功率。': 'Trainer is not connected; cannot set target power.',
  '骑行台连接已断开，请返回连接页重新连接。': 'Trainer disconnected. Reconnect it from the connect page.',

  // ---- Connect page ----
  '浏览器环境不支持 Web Bluetooth': 'Browser does not support Web Bluetooth',
  'Web Bluetooth 需要 HTTPS 或 localhost。': 'Web Bluetooth needs HTTPS or localhost.',
  '建议使用桌面版 Chrome / Edge 或 Android Chrome。': 'Use desktop Chrome / Edge or Android Chrome.',
  '步骤 1 / 3': 'Step 1 / 3',
  '准备度 {value}%': 'Readiness {value}%',
  '连接骑行设备': 'Connect your trainer',
  '连接骑行台即可开始 ERG 训练，心率带可选；也可以先跳过，进入课程后再回来连接。':
    'Connect a trainer to use ERG. A heart-rate strap is optional — you can also skip and connect later from a workout.',
  '智能骑行台': 'Smart trainer',
  '推荐': 'Recommended',
  '心率带': 'Heart-rate strap',
  '可选': 'Optional',
  '已连接': 'Connected',
  '扫描中…': 'Scanning…',
  '重新扫描': 'Scan again',
  '扫描并连接': 'Scan & connect',
  '断开': 'Disconnect',
  '设备连接状态': 'Connection status',
  '当前已连接 {count} 台设备': '{count} device(s) connected',
  '当前已连接 {count} 台设备，也可以跳过稍后再连': '{count} device(s) connected · you can skip and connect later',
  '下一步：选择课程': 'Next: choose a workout',
  '跳过连接，直接选课程': 'Skip and choose a workout',

  // ---- Profile page ----
  '请输入 30–250 kg 之间的体重。': 'Enter a weight between 30 and 250 kg.',
  '请输入 50–600 W 之间的 FTP。': 'Enter an FTP between 50 and 600 W.',
  '步骤 2 / 3': 'Step 2 / 3',
  '骑行者资料': 'Rider profile',
  '可以在这里绑定 Strava；体重与 FTP 沿用上次保存的数值，按需调整后继续。':
    'You can link Strava here; weight and FTP keep the saved values — adjust if needed.',
  '体重与 FTP 沿用上次保存的数值，按需调整后继续。':
    'Weight and FTP use the saved values — adjust if needed.',
  '首次使用需要设置体重和 FTP。资料会保存在本机，之后进入训练时会自动读取。':
    'Set your weight and FTP once. They are stored locally and reused automatically.',
  '体重（kg）': 'Weight (kg)',
  '用于估算训练速度与累计里程。': 'Used to estimate speed and distance.',
  'FTP（W）': 'FTP (W)',
  '用于把课程强度百分比换算为目标功率。': 'Used to convert workout intensity into target power.',
  '保存并继续': 'Save and continue',
  '返回连接': 'Back to connect',
  '暂不绑定 Strava，直接进入课程': 'Skip Strava and continue',
  '绑定后可在训练结算页一键上传骑行记录；和 MyWhoosh 一样使用 Strava OAuth 授权。':
    'After linking, upload rides from the summary screen — same Strava OAuth flow as MyWhoosh.',

  // ---- Courses page ----
  '名称': 'Name',
  '训练时长': 'Duration',
  'IF 强度': 'IF',
  '消耗 kJ': 'kJ',
  '阶段数': 'Steps',
  '教练': 'Coach',
  '暂无课程描述': 'No description',
  '收藏 {name}': 'Favourite {name}',
  '取消收藏 {name}': 'Remove {name} from favourites',
  '{count} 阶段': '{count} steps',
  '全部课程': 'All workouts',
  '收藏夹 · {count}': 'Favourites · {count}',
  '分类': 'Category',
  '选择课程': 'Choose a workout',
  'MyWhoosh 本地缓存 · {categories} 个分类 / {workouts} 节课程 · 已连接 {devices} 台设备':
    'MyWhoosh local cache · {categories} categories / {workouts} workouts · {devices} devices connected',
  '打开分类侧边栏': 'Open category sidebar',
  '课程分类': 'Workout categories',
  '选择课程类别、收藏夹或全部课程。': 'Pick a category, favourites or all workouts.',
  '收藏夹': 'Favourites',
  '搜索课程…': 'Search workouts…',
  '搜索课程': 'Search workouts',
  '清除搜索': 'Clear search',
  '排序字段': 'Sort by',
  '选择用于课程排序的字段。': 'Choose the field used to sort workouts.',
  '升序': 'Ascending',
  '倒序': 'Descending',
  '{count} 节 · {sort}': '{count} workouts · {sort}',
  '正在加载课程清单…': 'Loading workouts…',
  '收藏夹还是空的': 'No favourites yet',
  '点击课程卡片右上角的星标即可收藏。': 'Tap the star on a workout card to add it.',
  '点击课程卡片或训练计划右侧的星标即可收藏。': 'Tap the star on a workout or a training plan to add it.',
  '没有匹配的课程，换个关键词试试。': 'No matching workouts. Try another keyword.',
  '显示更多（{shown} / {total}）': 'Show more ({shown} / {total})',
  '正在加载完整训练文件…': 'Loading workout file…',
  '时长': 'Duration',
  '本次训练 FTP': 'Session FTP',
  '按此功率计算每阶段目标': 'Targets are based on this FTP',
  'FTP 减少 10 W': 'Decrease FTP by 10 W',
  'FTP 减少 5 W': 'Decrease FTP by 5 W',
  'FTP 增加 10 W': 'Increase FTP by 10 W',
  'FTP 增加 5 W': 'Increase FTP by 5 W',
  '训练 FTP': 'Session FTP',
  '阶段': 'Step',
  '目标功率': 'Target power',
  '分钟': 'min',
  '…共 {count} 个阶段': '…{count} steps in total',
  '显示全部 {count} 个阶段': 'Show all {count} steps',
  '收起阶段': 'Collapse steps',
  '已收藏': 'Favourited',
  '取消收藏': 'Remove from favourites',
  '收藏': 'Favourite',
  '开始训练': 'Start training',
  '连接骑行台': 'Connect trainer',

  // ---- Training page ----
  '等待踩踏': 'Waiting for pedalling',
  '准备开始': 'Ready',
  '训练中': 'Training',
  '已暂停': 'Paused',
  '已完成': 'Finished',
  'ERG 已启用': 'ERG on',
  'ERG 待启用': 'ERG off',
  '屏幕常亮': 'Screen on',
  '骑行台连接已断开，ERG 已停止。': 'Trainer disconnected — ERG stopped.',
  '重新连接骑行台': 'Reconnect trainer',
  '未检测到已连接的骑行台，ERG 控制不可用。': 'No trainer connected; ERG is unavailable.',
  '实际功率': 'Actual power',
  '踏频': 'Cadence',
  '心率': 'Heart rate',
  '速度 {value} km/h': 'Speed {value} km/h',
  '已用 {value}': 'Elapsed {value}',
  '剩余 {value}': 'Remaining {value}',
  '本阶段 {value}': 'Step left {value}',
  '课程进度': 'Workout progress',
  '当前 #{index} {type}': 'Current #{index} {type}',
  '下一阶段 {label}': 'Next {label}',
  '完成': 'Done',
  '训练结算': 'Ride summary',
  '返回课程列表': 'Back to workouts',
  '结束': 'Finish',
  '暂停': 'Pause',
  '继续': 'Resume',
  '锁屏或长时间切到后台会导致蓝牙断开。重新连接骑行台后即可继续本次训练。':
    'Locking the phone or staying in the background can drop Bluetooth. Reconnect the trainer to resume.',
  '继续训练': 'Resume training',

  // ---- Ride summary ----
  '训练完成': 'Workout complete',
  'ERG 训练': 'ERG session',
  '距离': 'Distance',
  '训练时间': 'Time',
  '平均功率': 'Avg power',
  '标准化功率': 'Normalized power',
  '最大功率': 'Max power',
  '平均心率': 'Avg HR',
  '最大心率': 'Max HR',
  '平均速度': 'Average speed',
  '平均踏频': 'Avg cadence',
  '消耗': 'Energy',
  '热量': 'Calories',
  '已上传到 Strava': 'Uploaded to Strava',
  '绑定完成，可上传本次骑行': 'Linked — ready to upload',
  '未绑定 Strava': 'Strava not linked',
  '在 Strava 查看活动': 'View activity on Strava',
  '上传中…': 'Uploading…',
  '上传到 Strava': 'Upload to Strava',
  '计划时长 / 实际': 'Planned / actual time',
  '计划 TSS / 实际': 'Planned / actual TSS',
  '计划 IF / 实际': 'Planned / actual IF',
  '计划消耗 / 实际': 'Planned / actual energy',
  '关闭': 'Close',
  '完成并返回课程': 'Done, back to workouts',

  // ---- Trainer dialog ----
  '训练需要用 ERG 模式控制骑行台功率。连接成功后即可直接开始本次课程。':
    'ERG mode controls your trainer resistance. Connect it to start this workout right away.',
  '扫描会打开浏览器原生的蓝牙设备选择器，请选择支持 FTMS / Cycling Power 的骑行台。':
    'Scanning opens the browser Bluetooth picker — choose a trainer that supports FTMS / Cycling Power.',

  // ---- Shared durations / steps ----
  '{mins} 分钟': '{mins} min',
  '{hours} 小时 {mins} 分': '{hours} h {mins} min',


  '顽鹿竞技': 'OneLap',
  '新手入门': 'Beginner',
  '高效燃脂': 'Fat Burn',
  '改善体质': 'Fitness Builder',
  '专项训练': 'Specific Training',
  '长距离骑游': 'Long Distance',
  '音乐踏频课程': 'Music Cadence',
  '燃脂塑形': 'Burn & Shape',
  '心肺耐力': 'Cardio Endurance',
  '运动休闲': 'Recreational',
  '公共课程': 'Public Classes',

  '计划说明': 'Plan details',
  '训练强度': 'Intensity',
  '目标': 'Target',
  '已用': 'Elapsed',
  '本阶段剩余': 'Step left',
  '卡路里': 'Calories',
  '降低训练强度': 'Decrease intensity',
  '提高训练强度': 'Increase intensity',
  '下一阶段': 'Next up',
  '新版本已就绪': 'A new version is ready',
  '刷新后即可使用最新的课程与修复。': 'Refresh to load the latest workouts and fixes.',
  '刷新': 'Refresh',
  '稍后': 'Later',
  '当前版本': 'Version',
  '收藏的训练计划': 'Favourite plans',
  '展开': 'Show more',
  '收起': 'Show less',
  '节': 'workouts',
  '训练计划': 'Training plans',

  // ---- Unsupported browser / iOS tutorial ----
  '需要 Web Bluetooth': 'Web Bluetooth required',
  '在 iPhone / iPad 上连接骑行台': 'Connect a trainer on iPhone / iPad',
  '在 Android 上连接骑行台': 'Connect a trainer on Android',
  '当前浏览器不支持 Web Bluetooth': 'This browser does not support Web Bluetooth',
  'Safari 本身还不支持 Web Bluetooth。安装免费的 beacio Safari 扩展后，按下面步骤允许它在本站运行，即可正常连接骑行台。':
    'Safari does not provide Web Bluetooth by itself. Install the free beacio Safari extension, allow it on this site, and the trainer will connect normally.',
  '当前浏览器无法可靠地连接蓝牙设备，请改用 Chrome 打开本页再连接骑行台。':
    'This browser cannot reliably reach Bluetooth devices. Open this page in Chrome to connect your trainer.',
  '请改用桌面版 Chrome / Edge，或 Android 版 Chrome 打开本页后重试。':
    'Open this page in desktop Chrome / Edge, or Chrome on Android, and try again.',
  '用 Safari 打开本页。如果是从微信等 App 里点开的，请点右上角菜单，选择“在 Safari 中打开”。':
    'Open this page in Safari. If it was opened inside WeChat or another app, use its menu and choose "Open in Safari".',
  '在 App Store 安装免费的 beacio 扩展（需要 iOS / iPadOS 18 或更高版本）。':
    'Install the free beacio extension from the App Store (requires iOS / iPadOS 18 or later).',
  '打开“设置 → App → Safari → 扩展”，启用 beacio，并允许它访问网页。':
    'Go to Settings → Apps → Safari → Extensions, turn on beacio and allow it to access web pages.',
  '在 Safari 地址栏左侧点“页面菜单”按钮（aA / 扩展图标）→ beacio → 选择“在所有网站上允许”。不要选“允许一天”，它第二天会自动失效。':
    'In Safari, tap the Page Menu button at the left of the address bar (aA / extension icon) → beacio → choose "Allow on Every Website". Avoid "Allow for One Day", which silently expires.',
  '回到本页刷新，允许蓝牙权限，然后点“扫描骑行台”即可连接。':
    'Return here and reload, allow the Bluetooth permission, then tap "Scan & connect".',
  '用 Chrome 浏览器打开本页。微信、QQ 等 App 的内置浏览器不支持 Web Bluetooth。':
    'Open this page in Chrome. In-app browsers (WeChat, QQ, …) do not support Web Bluetooth.',
  '把 Chrome 更新到最新版本，并在系统设置中允许 Chrome 使用“附近的设备 / 蓝牙”权限。':
    'Update Chrome to the latest version and allow "Nearby devices / Bluetooth" permission for Chrome in system settings.',
  '刷新本页，点“扫描骑行台”，在浏览器弹窗中选择你的骑行台。':
    'Reload this page, tap "Scan & connect" and pick your trainer in the browser dialog.',
  '请使用桌面版 Chrome / Edge，或 Android 版 Chrome 打开本页。':
    'Open this page in desktop Chrome / Edge, or Chrome on Android.',
  '注意：无痕浏览会禁用扩展；本页必须通过 HTTPS 打开。安装扩展后如果仍提示不支持，请确认选择的是“在所有网站上允许”。':
    'Note: Private Browsing disables extensions and this page must be served over HTTPS. If it still says unsupported, make sure “Allow on Every Website” is selected.',
  '当前页面地址': 'Current page URL',
  '复制链接': 'Copy link',
  '已复制': 'Copied',
  'App Store 安装 beacio': 'Get beacio on the App Store',
  '已安装，重新检测': 'Installed — check again',
  '先浏览课程': 'Browse workouts first',

  // ---- Strava dialog ----
  '绑定 Strava': 'Link Strava',
  '和 MyWhoosh 一样通过 Strava OAuth 授权：完成训练后可将骑行记录直接上传到 Strava。':
    'Authorize with Strava OAuth (like MyWhoosh) to upload rides after training.',
  '在': 'Open',
  '创建一个 API 应用。': 'to create an API application.',
  '把下方回调地址填到该应用的 Authorization Callback Domain / URL。':
    'Set the callback URL below as the app Authorization Callback Domain / URL.',
  '填入 Client ID 与 Client Secret，点击授权。': 'Enter the Client ID and Client Secret, then authorize.',
  '回调地址': 'Callback URL',
  '凭证只保存在本机浏览器；静态站点没有后端，无法隐藏 Client Secret，请使用自己的 Strava 应用。':
    'Credentials stay in this browser. A static site cannot hide the Client Secret, so use your own Strava app.',
  '取消': 'Cancel',
  '等待授权…': 'Waiting for authorization…',
  '打开 Strava 授权': 'Open Strava authorization'
};

export function tr(text: string, params?: Record<string, string | number>): string {
  const template = isZh ? text : en[text] ?? text;
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (_match, key: string) =>
    params[key] === undefined ? `{${key}}` : String(params[key])
  );
}
