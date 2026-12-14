# Mileage · 骑行台连接 + 课程选择 PWA

基于 MyWhoosh 外设连接代码与本地课程缓存逆向实现的 React PWA。

## 当前流程

1. **连接页面（第 1 步）**
   - 骑行台为推荐项：识别 FTMS、Cycling Power、Tacx FEC、Wahoo 等设备；未连接时按钮为“跳过连接，直接选课程”，连接后变为“下一步：选择课程”。
   - 心率带为可选项，可单独扫描连接。
   - 页面只保留“智能骑行台 / 心率带”两个入口，以及连接状态与“下一步”按钮，不再展示设备详情、实时指标和 GATT 列表。
   - Strava 绑定与上传**当前版本已屏蔽**（`src/lib/features.ts` 中 `STRAVA_ENABLED = false`），
     实现与接口保留，后续版本开启即可恢复；开启后形态为：填写自己的 Strava API Client ID / Secret 授权，
     凭证与 token 仅保存在本机，已绑定时入口隐藏。
   - 进入条件：连接骑行台后，只要「没有骑行者资料」就会进入本页（Strava 功能开启时，未绑定也会进入）；
     老用户会看到上次保存的体重/FTP。
2. **课程页面（第 2 步）**
   - 从 MyWhoosh 本地缓存提取的 **776 节课程 / 15 个分类**，分类顺序与名称沿用 MyWhoosh 的 `WorkoutCategory.json`。
   - 列表按 24 条分批渲染，滚动到底部自动加载下一批（也可点“显示更多”），避免一次性挂载 776 张卡片；
     搜索使用 `useDeferredValue`，卡片与功率曲线均做 `memo` 缓存，功率曲线用单条渐变描边路径代替逐段线段。
   - 清单包含简介、作者、TSS / IF / kJ、训练时长、TTS 语音提示和功率变化曲线，卡片直接绘制曲线缩略图。
   - 支持按课程名、描述、教练检索；课程详情可临时调整本次训练的 FTP，阶段预览按该 FTP 显示绝对功率，功率曲线按 MyWhoosh 功率区间配色。
   - 排序：名称 / TSS / 训练时长 / IF / 消耗 kJ / 阶段数 / 教练，正序与倒序切换（同名同值按名称稳定排序）；
     排序字段改为底部弹出面板选择，移动端更好点按；页面不再提供“返回设备连接”入口。
   - 收藏夹：课程卡片右上角星标或详情弹窗中收藏；收藏列表存于浏览器 `localStorage`（键 `mileage:favorites:v1`），刷新后保留。
   - 点击课程后从本地加载完整训练 JSON 并显示阶段预览，点“开始训练”直接进入训练页并自动开始本次训练。
   - 若之前跳过了骑行台连接，详情弹窗的按钮会变为“连接骑行台”：点击后连接弹窗会直接顶掉课程详情弹窗，
     其中可连接骑行台（必选）与心率带（未连接时才显示），连上骑行台后“开始训练”立即可用；
     关闭/按 Esc 直接回到课程列表。
3. **训练页面（第 3 步）**
   - 按课程各阶段的 `Power / StartPower / EndPower` 与 FTP 计算目标功率，通过 ERG 模式实时发送给骑行台。
   - 展示实际功率、目标功率、心率、踏频、速度、已用/剩余时间、当前阶段与下一阶段、功率曲线与当前位置。
   - 使用 shadcn/ui 重构：移动端优先布局、底部固定操作条；支持目标功率微调、暂停/继续/结束。
     训练页只展示实时数据与课程进度，比赛/统计类信息统一放到结束后的结算页（FTP 在课程详情弹窗调整）。
   - 计时按实际墙钟时间推进（与码表一致）：滑行、短暂停踩不会让 90 分钟的课程变成 99 分钟；
     只有手动暂停或骑行台断连时时钟才停止。停止踩踏期间不累计距离，但平均功率/NP/TSS 会包含 0 W 时段。
     踏频与心率以大字号突出展示。
   - 课程进度下方是 MyWhoosh 风格的阶段列表：显示每一阶段的目标功率与时长、按功率区间着色、当前阶段自动高亮并滚动；
     底部「训练强度」以 5% 步进调整全局 ERG 目标（50%–150%），等同于 MyWhoosh 的 Intensity。
   - ERG 指令按 MyWhoosh 逆向实现：FTMS `05 Lo Hi`、Wahoo `42 Lo Hi`、Tacx FEC 13 字节帧（功率 ×4 + XOR 校验）。
   - 课程结束（或手动结束）后自动弹出训练结算：TSS / IF / 距离 / 时间，平均、标准化（NP）与最大功率，平均/最大心率，平均踏频，kJ 与 kcal，以及计划 vs 实际的时长/TSS/IF/消耗对比。
   - 结算页的 Strava 上传区块当前隐藏；功能开启后：未绑定显示"绑定 Strava"，绑定成功后变为"上传到 Strava"，
     点击上传 TCX（含功率/心率/踏频/距离）。
   - 保活：训练计时与 ERG 目标重发运行在 Web Worker 中，切到其他标签页仍继续驱动骑行台；
     回到页面时立即同步时钟并重发目标功率。
   - 连接检测：训练中持续检查 GATT 连接，锁屏/后台导致断开时自动暂停并弹出“重新连接骑行台”，
     重新连接后会重新初始化 ERG 并继续训练。
   - 训练中通过 Screen Wake Lock 保持屏幕常亮（右上角显示“屏幕常亮”徽标），暂停/结束/退出自动释放；
     浏览器不支持时自动降级。
   - 不包含排行榜、多人连线等社交功能。

## 课程数据来源与提取

MyWhoosh 将课程缓存为普通 JSON：

```
%LOCALAPPDATA%\Packages\MyWhooshTechnologyService.*\
  LocalCache\Local\MyWhoosh\Saved\PersistentDownloadDir\DefaultCache\Cycling\Workouts\
    WorkoutCategory.json          # 分类顺序、名称、颜色
    Categories\<Name>_Category_<id>\<workout>.json
```

重新提取：

```bash
node scripts/extract-workouts.mjs
```

输出：

- `public/workouts/manifest.json`：课程清单，含摘要和无损简化的功率曲线
- `public/workouts/data/<categoryId>/<workoutId>.json`：原始完整训练 JSON（共 23 MB，点击课程时才加载）

完整逆向说明见 [RESEARCH.md](RESEARCH.md)。

## 运行

```bash
npm install
npm run dev       # http://localhost:5173
npm run build
npm run preview
```

开发时可用 `?page=courses` 直接进入课程页。Web Bluetooth 需要 Chrome / Edge（HTTPS 或 localhost）。

## 目录

```
src/
  App.tsx                 连接页 / 流程状态
  CoursesPage.tsx         课程列表、检索、课程详情弹窗
  lib/bluetooth.ts        多设备连接、识别、订阅
  lib/courses.ts          课程清单加载与格式化
  lib/parsers.ts          MyWhoosh 数据解析器 TS 移植
  lib/constants.ts        BLE UUID 与扫描过滤器
public/workouts/          从 MyWhoosh 提取的课程 JSON 与清单
scripts/extract-workouts.mjs  提取脚本
re/                        逆向提取的 DLL 与反编译 C# 源码
```

## 限制

- Web Bluetooth 不提供被动广播扫描，设备由浏览器原生选择器选取；ANT+ USB 与 Wahoo DirCon 无法在浏览器中复现。
- Tacx FEC、Concept2、Favero 等厂商私有帧目前只识别并记录原始帧。
- 源缓存中有 5 个损坏/无内容的课程 JSON 被跳过，因此为 776 节而非目录中的 781 个文件。
- 训练页面在无实体骑行台时仍可预览流程，但 ERG 控制需要真实可控制的 BLE 骑行台；Wahoo DirCon / ANT+ 训练台无法在浏览器里控制。
- 已移除语音提示（TTS）功能；课程 JSON 中的 `WorkoutMessage` 文案保留但不再播放。

## 部署到 GitHub Pages

应用是纯静态 PWA，可直接托管在 GitHub Pages（自带 HTTPS，满足 Web Bluetooth 要求）。

### 一次性配置

1. 把代码推到 GitHub 仓库的 `main` 分支（仓库名决定访问路径，例如 `Mileage` → `https://<user>.github.io/Mileage/`）。
2. 仓库 **Settings → Pages → Build and deployment → Source** 选择 **GitHub Actions**。

### 自动部署

`.github/workflows/deploy.yml` 会在每次 push 到 `main`（或手动触发）时执行：

```
npm ci → npm run build → 上传 dist → actions/deploy-pages
```

`vite.config.ts` 会读取 Actions 提供的 `GITHUB_REPOSITORY`，自动把 base 设为 `/<仓库名>/`；
课程 JSON 等运行时请求通过 `src/lib/paths.ts` 的 `withBase()` 拼接，因此子路径部署也能正常加载。

### 本地验证子路径构建

```bash
# 模拟 GitHub Pages 的 /Mileage/ 前缀
GITHUB_REPOSITORY=owner/Mileage npm run build
# 把 dist 目录放到任意静态服务器的 /Mileage/ 路径下访问
```

也可以显式指定前缀：`BASE_PATH=/repo-name/ npm run build`。

> 说明：iOS Safari 不支持 Web Bluetooth，只有桌面 Chrome / Edge 或 Android Chrome 能连接设备；
> 部署到 Pages 后打开页面即可看到相同的连接流程，其余界面可离线浏览。

### 版本更新机制

Service Worker 默认只在导航时检查 sw.js，浏览器还会把检查限制在约 24 小时一次，已安装的 PWA 因此可能几天都停留在旧版本。当前实现：

- 页面重新可见、获得焦点以及每 30 分钟都会主动调用 registration.update()（最小间隔 60 秒）；
- 导航请求走 NetworkFirst，在线时直接取回新的 index.html，离线才回退缓存；
- 课程 / 计划 JSON 同样 NetworkFirst（4 秒超时后回退），新课程和翻译不必等 30 天缓存过期；
- 发现新版本后不自动刷新，而是在右下角显示「新版本已就绪 / 刷新」，避免训练中途丢数据；
- 连接页底部显示构建版本号（CI 中为提交短 SHA），便于确认手机当前运行的是哪一版。

仍卡在旧版本时，可手动清除站点数据：Chrome 设置 → 网站设置 → 存储；iOS 主屏幕 PWA 需删除图标后重新添加。

## Strava 绑定与上传（暂缓发布，代码保留）

- 授权：Strava OAuth（authorization code），scope `read,activity:write`，回调地址为当前页面 URL；
  授权完成后用 `https://www.strava.com/oauth/token` 换取 token，并保存 access/refresh/expires。
- 刷新：与 MyWhoosh 相同，使用 `oauth/token?client_id=..&grant_type=refresh_token&refresh_token=..&client_secret=..`。
- 上传：`POST https://www.strava.com/api/v3/uploads/`，multipart 含 `file`（TCX，文件名 `myActivityfile.tcx`）、
  `data_type=tcx`、`name`、`description`、`trainer=1`、`commute=0`、`activity_type=ride`、`external_id`，
  随后轮询 `/uploads/{id}` 直到拿到 `activity_id`。
- 静态站点没有后端，无法隐藏 Client Secret，所以凭证由用户在本机填写（localStorage），仓库中不保存任何密钥。

## 多语言（简体中文 / English）

- 语言由浏览器/系统语言自动决定：`navigator.languages` 首选为 `zh*` 时使用简体中文，否则使用英文；
  不提供手动切换。调试/分享可用 `?lang=zh` 或 `?lang=en` 强制指定。
- 界面文案：`src/lib/i18n.ts` 以中文为源文案，内置英文词典；组件通过 `tr('中文', {参数})` 取值。
- 课程内容：`scripts/translate-workouts.mjs` 会为 776 节课程生成中文名称与描述，
  输出 `public/workouts/i18n/zh.json`（英文环境仍使用原始 manifest，不额外加载）。
- 重新生成课程翻译（需要联网，走系统代理时可加 `NODE_USE_ENV_PROXY=1`）：

```bash
NODE_USE_ENV_PROXY=1 npm run translate:courses
```

  脚本使用 `scripts/.workout-zh-cache.json` 做断点缓存（已加入 .gitignore），可重复运行。

## 浏览器兼容与连接教程

Web Bluetooth 只在部分浏览器可用；检测不到 `navigator.bluetooth` 时，连接页会替换为对应平台的教程：

- **iOS / iPadOS（Safari）**：Safari 本身不提供 Web Bluetooth，需要安装免费的 **beacio** Safari 扩展
  （App Store: https://apps.apple.com/app/id6761301368，需 iOS/iPadOS 18+）。步骤：
  1. 用 Safari 打开本页（从微信等 App 打开时先“在 Safari 中打开”）；
  2. 安装 beacio，并在「设置 → App → Safari → 扩展」中启用；
  3. 在 Safari 地址栏左侧的「页面菜单」中打开 beacio，选择 **“在所有网站上允许”**（“允许一天”会过期）；
  4. 回到页面刷新并允许蓝牙权限，然后点“扫描骑行台”。
  注意：无痕浏览会禁用扩展，页面必须是 HTTPS。
- **Android**：提示改用 **Chrome** 打开本页（微信/QQ 等内置浏览器不支持 Web Bluetooth），并允许“附近的设备 / 蓝牙”权限。
- 教程页提供：复制当前链接、打开 App Store、重新检测，以及“先浏览课程”。

教程页会根据系统语言显示中文或英文，文案在 `src/lib/i18n.ts` 中维护。

## 课程来源（MyWhoosh / 顽鹿竞技）

课程库现在包含两个来源，左侧分类栏按来源分组，展开后可选择各自的子类别：

| 来源 | 子类别 | 课程数 | 数据位置 |
| --- | --- | --- | --- |
| MyWhoosh | 15 类 | 776 | `public/workouts/` |
| 顽鹿竞技 | 新手入门 / 高效燃脂 / 改善体质 / 专项训练 / 长距离骑游 | 1693 | `public/workouts/onelap/` |

- MyWhoosh 清单在首屏加载；顽鹿竞技清单（约 2 MB）**首次点开该来源时才加载**，避免拖慢首屏。
- 收藏夹按 `来源:类别:课程` 记录，两个来源中 id 相同的课程不会串。
- 英文界面下类别名有对应翻译，课程名保持原始中文。

### 重新抓取顽鹿竞技课程

顽鹿竞技客户端不在本地保存课程，课程来自登录态接口（`rfs-onelap.rfsvr.net`）。更新流程：

1. 启动顽鹿竞技客户端并登录，进入一次「训练 / 课程」页面；
2. 运行 `node scripts/extract-onelap.mjs`；
   - 脚本会自动从 `Player.log` 取当前会话 token（也可手动写入 `scripts/.onelap/token.txt`）；
   - 原始响应缓存在 `scripts/.onelap/cache/`，重复运行只补缺失项；
3. 重新构建并部署。

> `scripts/.onelap/` 已加入 `.gitignore`，其中包含会话 token 与抓取缓存，切勿提交。

### 重新抓取 Zwift 课程

Zwift 客户端的课程打包在安装目录的 `assets/Workouts/workouts.wad`（自定义 WAD 压缩格式，内含约 2500 个课程 XML 和训练计划定义）。更新流程：

1. 启动一次 Zwift 客户端，确认 `assets/Workouts/workouts.wad` 存在；
2. 运行 `npm run extract:zwift`（默认读取 `C:/Program Files (x86)/Zwift/assets/Workouts/workouts.wad`，也可用参数或 `ZWIFT_WAD` 环境变量指定路径）；
3. 运行 `npm run plans:workouts` 和 `npm run index:workouts`；
4. 重新构建并部署。

- 只导入 `sportType` 为 bike/ride 的课程（跑、游泳课程跳过），没有训练阶段的纯休息日文件也会跳过；当前共 1774 节课程、85 个类别；
- 简体中文名称/描述由 `npm run translate:zwift` 生成到 `public/workouts/i18n/zwift.json`（缓存 `scripts/.zwift-zh-cache.json`，可断点续跑；品牌名有少量人工覆盖）；
- 训练计划来自 `TrainingPlans/*.xml` 的周次与 `workout_filename` 引用；
- WAD 解码在内存中完成，不依赖 Python；`scripts/.zwift/` 为临时解包目录，已在 `.gitignore` 中。

### 课程列表的加载顺序

1. 首屏只加载 `public/workouts/index.json`（约 14 KB，gzip ≈3 KB）：来源、类别名与课程数，侧边栏随即可用；
2. MyWhoosh 清单（约 620 KB，gzip ≈110 KB）用于默认列表；
3. 展开「顽鹿竞技」/「Zwift」只渲染目录，不下载清单；点选类别后才加载对应清单（顽鹿竞技约 1.4 MB、Zwift 约 1.4 MB）；
4. 每节课的详情文件仍只在打开课程时加载。

修改课程数据后依次运行 `npm run plans:workouts`（重建训练计划分组）和 `npm run index:workouts`（重建侧边栏索引）。

### 周次和日次

- 具有排期的分类和计划按周折叠，默认展开首组。搜索“第12周”或“Week 12”可直接定位。周统计按当前可见的课程求和，包括可选课。休息日保留日次空档。
- `src/lib/zwift-weeks.json` 保存 Zwift 分类的独立周表，用分类 ID 和课程 ID 关联，避免依赖翻译或同名课的排序。`source` 是 [What's on Zwift](https://whatsonzwift.com/workouts) 下的课程路径，Zwift Coast Ride 使用本地同名训练计划。周表按课程名、时长、分段和功率匹配。完全相同的训练副本保留不同 ID。周 0 表示准备阶段。仅在来源明确标出日次时保存 day。
- 2018 PRL46 Prep 多出的一份 Anaerobic #2 放在“未分周课程”。Multi-Sport Threshold Booster 比公开周表少一份相同的 Endurance，按本地计划分配已有副本，不补造课程。分类和同名训练计划可能对应不同版本，计划使用自身的排期。
- Zwift 的 `weekNumber` 保留训练计划的 block 顺序，防止同名阶段合并。本次对既有计划用本地结构与公开周表补齐序号。MyWhoosh 分阶段保留周号，顽鹿竞技解析原始周、天字段。
- 更新课程库后用 Node 22.18+ 运行 `node --test scripts/lib/*.test.mjs` 检查周表中的 ID、日次、课程数量和统计值。新分类缺少可靠排期时继续使用普通列表。

### 训练计划分组

侧边栏在类别之外增加了「训练计划」层级：

- 顽鹿竞技：每个「课程包」（class）若有 2 节以上课程即视为一个训练计划，共 69 个；
- MyWhoosh：读取客户端缓存 `Cycling/Trainingplans/TrainingplanIds.json`，按 Id 合并 5 个阶段，共 13 个计划；计划里的课程 ID 与库中课程对不上时按名称匹配；
- Zwift：从 WAD 内的 `TrainingPlans/*.xml` 读取周次与课程引用，共 20 个自行车计划。
- 计划到课程的映射保存在 `public/workouts/plans.json`（按需加载），侧边栏只从 `index.json` 读取计划名和数量。
- 顽鹿竞技的「课程包简介」作为计划说明展示（已过滤课程价格行）；MyWhoosh 本地缓存里的计划描述为空，因此不显示说明。
- 训练计划可单独收藏（`mileage:plan-favorites:v1`），收藏夹页面会单独列出收藏的计划。
