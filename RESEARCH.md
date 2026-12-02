# MyWhoosh 外设连接代码逆向记录

## 目标与结论

目标：找出本机安装的 MyWhoosh 中「连接骑行台 / 心率带等外设」的实现，并在浏览器 PWA 中重新实现第一版（识别并连接骑行台）。

结论：MyWhoosh（MSIX，包名 `MyWhooshTechnologyService.644173E064ED2`，版本 6.3.1.0）是一款 Unreal Engine 应用，但其**外设连接层**独立编译为一个 .NET Framework 4.8 混合模式程序集：

```
C:\Program Files\WindowsApps\MyWhooshTechnologyService.644173E064ED2_6.3.1.0_x64__eps1123pz0kt0\
  MyWhoosh\Binaries\Win64\WindowsConnectivity.dll   # BLE / Wahoo DirCon 连接主逻辑
  MyWhoosh\Binaries\Win64\ANT_DLL.dll               # ANT+ USB 加密狗驱动封装
```

`WindowsConnectivity.dll` 暴露给 UE 侧的 API 在 `FunctionsManager.MyWhoosh`（如 `BT_StartScanning`、`BT_ConnectToDevice`、`BT_GetPower`、`BT_GetHeart`、`WD_*`、`OBC_*`）。

## 逆向方法与证据

1. 用 `Get-AppxPackage` 定位安装目录，识别关键 DLL。
2. 用 REA 的 `inspect_managed_artifact` / `inspect_managed_members` 验证程序集元数据：
   - SHA-256 `2c3e58c443a73058915eaaf6b9b4dea069aee1a2a880a6ea809a5f8a34f304d0`
   - MVID `28de9e5b-71d4-4559-901f-bb7c9b0da1ae`
   - 128 个类型、703 个方法、397 个用户字符串；Constant 表里的 GATT UUID 全部可直接读出。
3. 用 ilspycmd 9.0.0 反编译为 C#，结果保留在 `re/wcsrc/`（源码级证据）。
4. 对 `ANT_DLL.dll` 检查导出表：导出 `ANT_*` / `ANTFS_*` / `FIT_*` 系列函数，并静态链接 SiUSBXp / CP210x / libusb 后端，说明 ANT+ 走独立 USB 加密狗。

## 关键代码路径

### 1. 扫描发现（`BluetoothManager/BluetoothProgram.cs`）

`BT_StartScanning` → `BluetoothProgram.StartScan(EDeviceTypeEnum)` → `StartScanningAll()` 打开 Windows `BluetoothLEAdvertisementWatcher`（主动扫描）。`Advertisement_Received` 按广播中的 Service UUID 过滤设备：

| 目标设备类型 | 广播 Service UUID（来自反编译代码） |
| --- | --- |
| `E_PowerSource` / `E_SecondaryPower` | `00001818-…`（Cycling Power）或 `00001826-…`（FTMS） |
| `E_Rowing` | `ce060000-…`（Concept2）或 `00001826-…` |
| `E_Cadence` | `00001816-…`（CSC） |
| `E_CycleSpeedSensor` | `00001816-…` |
| `E_HeartRate` | `0000180d-…`（Heart Rate） |
| `E_Treadmill` | `a026ee07-…`（Wahoo）/ `00001826-…` / `00001814-…` |
| `E_RunSpeedSensor` | `00001814-…`（RSC） |
| `E_Steering` | `347b0001-…`（Elite Sterzo）/ `26d4a3ec-…`（JetBlack）/ `6e400001-…`（Cycplus） |

设备名取自广播 LocalName；没有名字时由 `GenerateTempName()` 按类型生成 `POWER-xxxx` / `CONTROL-xxxx` / `RPM-xxxx` / `HR-xxxx` / `SPEED-xxxx` / `TREADMILL-xxxx` / `STEER-xxxx`。若名字里没有数字，则追加 MAC 前 4 位。

### 2. 连接与 GATT 枚举（`BluetoothDevice/BluetoothSensor.cs`）

```
PairDevice(deviceInfo)
  └─ new BluetoothSensor(parent, bluetoothAddress, name)
       └─ Connect()
            └─ BluetoothLEDevice.FromBluetoothAddressAsync()
                 └─ GetGattServicesAsync(Cached)
                      └─ DidDiscoverServicesAsync()
```

`DidDiscoverServicesAsync()` 做三件事：

1. 若存在 `0x1818`（Cycling Power），设置 `hasPowerFrom2A63` 并上报 `E_PowerSource`；若存在 `ce060000`，上报 `E_Rowing`。
2. 遍历服务与特征值，按 UUID 分类：
   - 可读特征：`2ACC`、`2A65`、`2A5C`、`2A54`、`2AD4..2AD8`、`2A29`、`2A24`、`2A25`、`a026e03d`
   - 可写/控制：`6e40fec3`（Tacx FEC TX）、`a026e005`（Wahoo Write）、`2ad9`（FTMS Control Point）、`ce060021/ce060034`（Concept2）、`6e400002`（BC2）
   - 通知：`2ad2`（Indoor Bike）、`2a63`（Power）、`2a5b`（CSC）、`2a37`（HR）、`2ad1`（Rowing）、`2acd`（Treadmill）、`2a53`（RSC）、`ce060080`、`6e40fec2`、`6e400003`、`2701000a`（Favero）、转向与 Wahoo 厂商特征
3. 启用 CCCD 订阅（`SetNotifyAsync`，notify 或 indicate），读取 Device Information 与 Battery。

FTMS 控制点初始化序列（代码中 `DidDiscoverServicesAsync` 末尾）：

```
write 2AD9: 00
write 2AD9: 11 00 00 00 00 00 00     // Set Indoor Bike Simulation Parameters
write 2AD9: 07                        // Request Control
```

应答解析（`ReadFTMSControlPoint`）：`80 00 01` 表示 Reset 成功并触发 `WriteZeroGrade()`；`80 13 01 / 04` 表示 SpinDown 校准状态。

### 3. 数据解析（`ConnectivityConstants/HexDataUtilities.cs`）

- `2A63` 功率：flags(16bit LE) 后 int16 功率；踏频来自曲柄转数/事件时间（1/1024 s）。
- `2A5B` CSC：轮转数(uint32) + 轮事件时间(1/1024 s) + 曲柄转数(uint16) + 曲柄事件时间；轮周长常量 `2160` mm。
- `2A37` 心率：flags bit0=0 → uint8 BPM；bit0=1 → uint16 BPM。
- `2AD2` 室内骑车数据：flags(32bit LE) 位 0 速度(/100 km/h)、位 2 踏频(/2 rpm)、位 6 功率(W)、位 5 阻力。
- `2ACD` 跑步机速度(/100)、`2A53` RSC 速度(/256 m/s ×3.6)、步频(×2)。
- 踏频陈旧时间 `CADENCE_STALENESS_MS = 3000`。

### 4. 其他协议

- `WahooDirconManager/WahooProgram.cs`：通过 Bonjour `_wahoo-fitness-tnp._tcp.` 发现 Wahoo 训练台，连接 TCP 端口 36866，把 GATT 操作封装成带 6 字节头部的 Wahoo Fitness Network Protocol 消息（消息类型 1..6）。
- `OpenBike/OpenBikeManager.cs`：`_openbikecontrol._tcp.` 服务发现。
- `ANT_DLL.dll`：ANT+/ANT-FIT USB 加密狗（SiUSBXp、CP210x、libusb）；用于 ANT 控制与 ANT 心率带。

## PWA 实现取舍

`src/` 是本仓库对上述 BLE 部分的浏览器重实现：

| MyWhoosh 原生 | PWA 对应 |
| --- | --- |
| `BluetoothLEAdvertisementWatcher` 主动扫描 | Web Bluetooth `requestDevice({filters})` 系统选择器（浏览器不提供被动扫描列表） |
| `FromBluetoothAddressAsync` + `GetGattServicesAsync` | `device.gatt.connect()` + `getPrimaryServices()` / `getCharacteristics()` |
| 按广播 UUID 判断设备类型 | 按连接后发现的 Service/Characteristic UUID 判断设备类型（`detectRoles`） |
| `SetNotifyAsync` + `ValueChanged` | `startNotifications()` + `characteristicvaluechanged` |
| `HexDataUtilities` | `src/lib/parsers.ts` |
| `BluetoothSensor` 初始化握手 | `initializeControlPoint()` |

**无法在浏览器中复现**：ANT+ USB 加密狗、Wahoo DirCon 的 Bonjour/TCP 协议、Windows 蓝牙 radio 状态查询。需要的 NFS 权限模型也不允许静默重连已配对设备；每次连接都需用户手势。

厂商私有帧（Tacx FEC、Concept2 CX2、Favero AES、Wahoo 专有服务、转向角度）在此版本只做识别和原始帧日志，未移植其完整解码与控制逻辑。

## 复现命令

```powershell
Get-AppxPackage -Name '*Whoosh*' | Select InstallLocation,Version
ilspycmd -p -o re/wcsrc re/WindowsConnectivity.dll
```

REA 证据（节选）：managed artifact 与 managed members 检查的 `evidence_id` 会话内有效；本记录以反编译源码文件为长期可核查证据。

## 课程数据逆向（2026-12-02 补充）

MyWhoosh 的课程并非只存在于加密 pak 中；客户端会缓存一份可直接读取的 JSON 数据库：

```
%LOCALAPPDATA%\Packages\MyWhooshTechnologyService.644173E064ED2_eps1123pz0kt0\
  LocalCache\Local\MyWhoosh\Saved\PersistentDownloadDir\DefaultCache\Cycling\Workouts\
    WorkoutCategory.json             分类（iD / categoryname / description2 / bgColor）
    Categories\<name>_Category_<id>\  各类课程 JSON
```

单个课程 JSON 的字段：`ID / Name / Description / AuthorName / Time / TSS / IF / KJ / StepCount / WorkoutStepsArray`。每个 step 含 `Time`、`Power`（FTP 倍数）、`StartPower / EndPower`（爬坡段）、`StepType`、`WorkoutMessage[{Time, Message}]`（TTS 文案）。

因此无需解密 UE pak：直接复制这些 JSON 到 `public/workouts/data/`，并由 `scripts/extract-workouts.mjs` 生成 `manifest.json`（分类顺序取自 `WorkoutCategory.json`，类内按名称排序以匹配目录顺序；功率曲线降采样到 ≤160 点）。共提取 776 节课程、15 个分类；5 个损坏源文件被跳过。

## ERG 控制指令（训练页依据）

`re/wcsrc/BluetoothDevice/BluetoothSensor.cs` 的 `SetERGTargetPower(int power)` / `SetERGModeState(bool)`：

- FTMS `00002ad9`：`05 Lo Hi`（Set Target Power，单位 W）；进入 ERG 前先 `07` Request Control。
- Wahoo `a026e005`：请求 ERG `41 01`，目标功率 `42 Lo Hi`（退出 `41 00`）。
- Tacx FEC `6e40fec3`：13 字节帧 `A4 09 4F 05 31 FF FF FF FF FF (power*4 Lo) (power*4 Hi) XOR`，校验为前 12 字节逐字节异或。

训练页的 `src/lib/bluetooth.ts` 直接复刻了这些指令；课程阶段目标由 `WorkoutStepsArray[].Power / StartPower / EndPower` 乘以用户 FTP 得到。
