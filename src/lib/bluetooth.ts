import {
  ALL_SUPPORTED_SERVICES,
  SCAN_FILTERS,
  TELEMETRY_CHARACTERISTICS,
  UUID,
  hexBytes,
  shortUuid,
  uuidName
} from './constants';
import { createParserState, describeFtmsResponse, parseMeasurement } from './parsers';
import { emptyMetrics } from './types';
import type {
  CharacteristicInfo,
  DetectedRole,
  DeviceSnapshot,
  LogLevel,
  ServiceInfo
} from './types';

export type ScanMode =
  | 'trainers'
  | 'heartRate'
  | 'power'
  | 'cadence'
  | 'speed'
  | 'treadmill'
  | 'all';

export interface ConnectionCallbacks {
  onLog: (level: LogLevel, message: string) => void;
  onSnapshot: (snapshot: DeviceSnapshot) => void;
  onDisconnected: () => void;
}

function sleep(ms: number) {
  return new Promise<void>((resolve) => window.setTimeout(resolve, ms));
}

function propsOf(characteristic: BluetoothRemoteGATTCharacteristic) {
  const p = characteristic.properties;
  return {
    read: !!p.read,
    write: !!p.write || !!p.writeWithoutResponse,
    notify: !!p.notify,
    indicate: !!p.indicate,
    subscribed: false
  };
}

/** Android Chrome throws this when two GATT operations overlap on one device. */
export function isGattBusyError(error: unknown): boolean {
  if (error instanceof Error) {
    const message = error.message.toLowerCase();
    return message.includes('already in progress') || message.includes('operation already') || message.includes('gatt operation');
  }
  if (typeof error === 'string') return /already in progress/i.test(error);
  return false;
}

function decodeText(value: DataView): string {
  return new TextDecoder('utf-8').decode(value).replace(/\0+$/g, '').trim();
}

type ErgProtocol = 'ftms' | 'wahoo' | 'tacx';

/**
 * GATT operations are serialised per physical device, across every TrainerConnection
 * instance: Chrome (desktop, Android, macOS) rejects a second operation while one is
 * still in flight, so discovery, reads and writes must never overlap.
 */
const GATT_QUEUES = new Map<string, Promise<unknown>>();
const MIN_WRITE_GAP_MS = 60;

function enqueueGatt<T>(key: string, task: () => Promise<T>): Promise<T> {
  const previous = GATT_QUEUES.get(key) ?? Promise.resolve();
  const run = previous.then(task, task) as Promise<T>;
  const tail = run.then(() => undefined, () => undefined);
  GATT_QUEUES.set(key, tail);
  void tail.then(() => {
    if (GATT_QUEUES.get(key) === tail) GATT_QUEUES.delete(key);
  });
  return run;
}

export class TrainerConnection {
  private device: BluetoothDevice | null = null;
  private ergControl: { characteristic: BluetoothRemoteGATTCharacteristic; protocol: ErgProtocol } | null = null;
  private callbacks: ConnectionCallbacks | null = null;
  private parser = createParserState();
  private snapshot: DeviceSnapshot | null = null;
  private frameCount = 0;
  private disposed = false;
  private lastWriteAt = 0;

  get connected() {
    return !!this.device?.gatt?.connected;
  }

  async connect(mode: ScanMode, callbacks: ConnectionCallbacks): Promise<DeviceSnapshot> {
    if (!('bluetooth' in navigator)) {
      throw new Error('当前浏览器不支持 Web Bluetooth，请使用 Chrome / Edge（HTTPS 或 localhost）。');
    }
    if (!window.isSecureContext) {
      throw new Error('Web Bluetooth 需要安全上下文：请通过 HTTPS 或 localhost 打开本页面。');
    }

    // A second scan must not leave the previous GATT session alive.
    if (this.device) await this.disconnect();

    this.callbacks = callbacks;
    this.disposed = false;
    this.ergControl = null;
    this.parser = createParserState();
    this.frameCount = 0;
    const modeLabel: Record<ScanMode, string> = {
      trainers: '骑行台 / 功率计',
      heartRate: '心率带',
      power: '功率计',
      cadence: '踏频传感器',
      speed: '速度传感器',
      treadmill: '跑步机',
      all: '全部设备'
    };
    callbacks.onLog('info', `打开系统蓝牙选择器（${modeLabel[mode]}）…`);

    const options: RequestDeviceOptions =
      mode === 'all'
        ? { acceptAllDevices: true, optionalServices: ALL_SUPPORTED_SERVICES }
        : { filters: SCAN_FILTERS[mode], optionalServices: ALL_SUPPORTED_SERVICES };

    let device: BluetoothDevice;
    try {
      device = await navigator.bluetooth.requestDevice(options);
    } catch (error) {
      if (error instanceof DOMException && error.name === 'NotFoundError') {
        throw new Error('已取消设备选择，或未发现匹配的蓝牙设备。');
      }
      throw error;
    }

    this.device = device;
    callbacks.onLog('info', `已选择 ${device.name || '未命名设备'} (${device.id})`);
    device.addEventListener('gattserverdisconnected', this.handleDisconnected);

    this.snapshot = {
      id: device.id,
      name: device.name ?? '未命名设备',
      connected: false,
      vendor: '未知',
      roles: [],
      services: [],
      info: { manufacturer: null, model: null, serial: null, firmware: null },
      metrics: emptyMetrics()
    };

    const server = await device.gatt!.connect();
    this.snapshot.connected = true;
    callbacks.onLog('success', 'GATT 连接成功，正在枚举服务与特征值…');

    const services = await server.getPrimaryServices();
    callbacks.onLog('info', `发现 ${services.length} 个主服务`);

    for (const service of services) {
      const uuid = service.uuid.toLowerCase();
      const info: ServiceInfo = {
        uuid,
        name: uuidName(uuid),
        characteristics: []
      };
      let characteristics: BluetoothRemoteGATTCharacteristic[] = [];
      try {
        characteristics = await service.getCharacteristics();
      } catch (error) {
        callbacks.onLog('warn', `无法枚举服务 ${shortUuid(uuid)}: ${String(error)}`);
        this.snapshot.services.push(info);
        continue;
      }
      for (const characteristic of characteristics) {
        const cuuid = characteristic.uuid.toLowerCase();
        const cInfo: CharacteristicInfo = {
          uuid: cuuid,
          name: uuidName(cuuid),
          ...propsOf(characteristic)
        };
        info.characteristics.push(cInfo);

        if (cuuid === UUID.CHAR_FTMS_CONTROL_POINT || cuuid === UUID.CHAR_FTMS_STATUS) {
          await this.readCharacteristicIfPossible(characteristic, false);
        }
        if (service.uuid.toLowerCase() === UUID.SERVICE_DEVICE_INFORMATION) {
          await this.readDeviceInfoField(cuuid, characteristic);
        }
        if (cuuid === UUID.CHAR_BATTERY_LEVEL) {
          await this.readCharacteristicIfPossible(characteristic, true);
        }
      }
      this.snapshot.services.push(info);
    }

    this.snapshot.roles = this.detectRoles(this.snapshot.services);
    this.snapshot.vendor = this.detectVendor(this.snapshot.services, this.snapshot.name);
    this.emit();

    if (this.snapshot.roles.length) {
      callbacks.onLog(
        'success',
        `识别结果：${this.snapshot.roles.map((r) => r.label).join('、')}`
      );
    } else {
      callbacks.onLog('warn', '未匹配到已知骑行台协议：可在下方查看原始服务列表。');
    }

    await this.subscribeToTelemetry();
    this.emit();
    return this.snapshot;
  }

  private get gattKey(): string {
    return this.device?.id ?? 'mileage-ble';
  }

  /** Serialise a GATT task against every other operation on the same device. */
  private gatt<T>(task: () => Promise<T>): Promise<T> {
    return enqueueGatt(this.gattKey, task);
  }

  /**
   * Write with a minimum gap between writes and retries for the transient
   * "GATT operation already in progress" NetworkError Chrome raises on every platform.
   * Callers must already hold the device queue.
   */
  private async writeNow(
    characteristic: BluetoothRemoteGATTCharacteristic,
    bytes: Uint8Array,
    label: string
  ): Promise<void> {
    const attempts = 4;
    for (let attempt = 0; attempt < attempts; attempt += 1) {
      const gap = MIN_WRITE_GAP_MS - (Date.now() - this.lastWriteAt);
      if (gap > 0) await sleep(gap);
      try {
        await characteristic.writeValue(bytes);
        this.lastWriteAt = Date.now();
        this.callbacks?.onLog('tx', label);
        return;
      } catch (error) {
        if (!isGattBusyError(error) || attempt === attempts - 1) throw error;
        const backoff = 120 + attempt * 180;
        this.callbacks?.onLog('warn', `GATT 忙，${backoff} ms 后重试：${label}`);
        await sleep(backoff);
      }
    }
  }

  /** Mirrors MyWhoosh BluetoothSensor.DidDiscoverServicesAsync's FTMS init sequence. */
  async initializeControlPoint(): Promise<void> {
    if (!this.callbacks || !this.snapshot) throw new Error('尚未连接设备。');
    await this.gatt(async () => {
      const controlPoint = await this.findWritableCharacteristic(UUID.CHAR_FTMS_CONTROL_POINT);
      if (!controlPoint) throw new Error('设备未暴露可写的 FTMS 控制点 (0x2AD9)。');
      await this.writeNow(controlPoint, new Uint8Array([0x00]), 'FTMS: 00 (Reset)');
      await sleep(120);
      await this.writeNow(controlPoint, new Uint8Array([0x11, 0, 0, 0, 0, 0, 0]), 'FTMS: 11 00 00 00 00 00 00 (Indoor Bike Simulation)');
      await sleep(120);
      await this.writeNow(controlPoint, new Uint8Array([0x07]), 'FTMS: 07 (Request Control)');
      this.callbacks?.onLog('success', 'MyWhoosh 握手序列已发送，等待控制点应答。');
    });
  }

  /** Resolve the writable control characteristic. Callers must hold the device queue. */
  private async resolveErgControlNow() {
    if (this.ergControl && this.device?.gatt?.connected) return this.ergControl;
    const candidates: [string, ErgProtocol][] = [
      [UUID.CHAR_FTMS_CONTROL_POINT, 'ftms'],
      [UUID.CHAR_WAHOO_WRITE, 'wahoo'],
      [UUID.CHAR_TACX_FEC_WRITE, 'tacx']
    ];
    for (const [uuid, protocol] of candidates) {
      const characteristic = await this.findWritableCharacteristic(uuid);
      if (characteristic) {
        this.ergControl = { characteristic, protocol };
        return this.ergControl;
      }
    }
    return null;
  }

  /** Mirrors MyWhoosh SetERGModeState (Wahoo 41 01 request ERGometer). */
  async enableErgMode(): Promise<ErgProtocol> {
    return this.gatt(async () => {
      const control = await this.resolveErgControlNow();
      if (!control) throw new Error('当前骑行台未暴露可控的 ERG 特征（0x2AD9 / a026e005 / 6e40fec3）。');
      if (control.protocol === 'wahoo') {
        await this.writeNow(control.characteristic, new Uint8Array([0x41, 0x01]), 'WAHOO: 41 01 (Request ERGometer)');
      } else if (control.protocol === 'ftms') {
        await this.writeNow(control.characteristic, new Uint8Array([0x07]), 'FTMS: 07 (Request Control)');
      }
      return control.protocol;
    });
  }

  /**
   * Mirrors MyWhoosh BluetoothSensor.SetERGTargetPower:
   *  - FTMS  0x2AD9: [05, low, high]      (Set Target Power, watts)
   *  - Wahoo a026e005: [42, low, high]
   *  - Tacx  6e40fec3: 13-byte FEC frame, power * 4, XOR checksum
   */
  async setErgTargetPower(powerWatts: number): Promise<boolean> {
    return this.gatt(async () => {
      const control = await this.resolveErgControlNow();
      if (!control) throw new Error('当前骑行台不支持 ERG 功率控制。');
      const power = Math.max(0, Math.min(1500, Math.round(powerWatts)));
      const low = power & 0xff;
      const high = (power >> 8) & 0xff;
      let bytes: Uint8Array;
      if (control.protocol === 'ftms') {
        bytes = new Uint8Array([0x05, low, high]);
      } else if (control.protocol === 'wahoo') {
        bytes = new Uint8Array([0x42, low, high]);
      } else {
        const scaled = power * 4;
        bytes = new Uint8Array(13);
        bytes.set([0xa4, 0x09, 0x4f, 0x05, 0x31, 0xff, 0xff, 0xff, 0xff, 0xff, scaled & 0xff, (scaled >> 8) & 0xff], 0);
        bytes[12] = bytes.slice(0, 12).reduce((sum, b) => sum ^ b, 0);
      }
      const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0').toUpperCase()).join(' ');
      await this.writeNow(control.characteristic, bytes, `${control.protocol.toUpperCase()}: ${hex} → ${power} W`);
      return true;
    });
  }

  async disableErgMode(): Promise<void> {
    const control = this.ergControl;
    this.ergControl = null;
    if (!control) return;
    try {
      await this.gatt(async () => {
        if (control.protocol === 'wahoo') {
          await this.writeNow(control.characteristic, new Uint8Array([0x41, 0x00]), 'WAHOO: 41 00 (Leave ERG)');
        } else if (control.protocol === 'ftms') {
          await this.writeNow(control.characteristic, new Uint8Array([0x11, 0, 0, 0, 0, 0, 0]), 'FTMS: 11 … (Release control)');
        }
      });
    } catch {
      // Leaving ERG is best-effort; a disconnect will clear it as well.
    }
  }

  async disconnect(): Promise<void> {
    const device = this.device;
    if (!device) return;
    device.removeEventListener('gattserverdisconnected', this.handleDisconnected);
    this.disposed = true;
    this.ergControl = null;
    try {
      device.gatt?.disconnect();
    } finally {
      this.device = null;
      if (this.snapshot) {
        this.snapshot.connected = false;
        this.callbacks?.onLog('info', '已断开连接。');
        this.callbacks?.onDisconnected();
        this.emit();
      }
    }
  }

  private handleDisconnected = () => {
    if (this.disposed) return;
    this.callbacks?.onLog('warn', '设备连接已断开（gattserverdisconnected）。');
    if (this.snapshot) {
      this.snapshot.connected = false;
      for (const service of this.snapshot.services) {
        for (const c of service.characteristics) c.subscribed = false;
      }
      this.emit();
    }
    this.callbacks?.onDisconnected();
  };

  private async readDeviceInfoField(uuid: string, characteristic: BluetoothRemoteGATTCharacteristic) {
    const map: Record<string, keyof DeviceSnapshot['info']> = {
      [UUID.CHAR_MANUFACTURER]: 'manufacturer',
      [UUID.CHAR_MODEL_NUMBER]: 'model',
      [UUID.CHAR_SERIAL_NUMBER]: 'serial',
      [UUID.CHAR_FIRMWARE_REVISION]: 'firmware'
    };
    const key = map[uuid];
    if (!key || !this.snapshot) return;
    try {
      const value = await characteristic.readValue();
      this.snapshot.info[key] = decodeText(value);
    } catch {
      // Some dongles require extra permissions; ignore and keep the raw service list.
    }
  }

  private async readCharacteristicIfPossible(characteristic: BluetoothRemoteGATTCharacteristic, battery: boolean) {
    if (!characteristic.properties.read || !this.snapshot) return;
    try {
      const value = await characteristic.readValue();
      if (battery && value.byteLength) {
        this.snapshot.metrics.battery = value.getUint8(0);
      } else if (characteristic.uuid.toLowerCase() === UUID.CHAR_FTMS_CONTROL_POINT) {
        this.callbacks?.onLog('rx', `FTMS 控制点当前值: ${hexBytes(value)}`);
      }
    } catch {
      // Ignore unreadable characteristics.
    }
  }

  private async subscribeToTelemetry() {
    if (!this.device?.gatt?.connected || !this.snapshot) return;
    const gatt = this.device.gatt;
    for (const serviceInfo of this.snapshot.services) {
      let gattService: BluetoothRemoteGATTService | null = null;
      try {
        gattService = await gatt.getPrimaryService(serviceInfo.uuid);
      } catch {
        continue;
      }
      for (const charInfo of serviceInfo.characteristics) {
        if (!TELEMETRY_CHARACTERISTICS.includes(charInfo.uuid)) continue;
        if (!charInfo.notify && !charInfo.indicate) continue;
        let characteristic: BluetoothRemoteGATTCharacteristic;
        try {
          characteristic = await gattService.getCharacteristic(charInfo.uuid);
        } catch {
          continue;
        }
        try {
          await characteristic.startNotifications();
          characteristic.addEventListener('characteristicvaluechanged', (event) =>
            this.handleNotification(charInfo.uuid, (event.target as BluetoothRemoteGATTCharacteristic).value ?? null)
          );
          charInfo.subscribed = true;
          this.callbacks?.onLog('info', `已订阅 ${charInfo.name ?? shortUuid(charInfo.uuid)} (${shortUuid(charInfo.uuid)})`);
        } catch (error) {
          this.callbacks?.onLog('warn', `订阅 ${shortUuid(charInfo.uuid)} 失败: ${String(error)}`);
        }
      }
    }
  }

  private handleNotification(uuid: string, value: DataView | null) {
    if (!value || !this.snapshot || this.disposed) return;
    const result = parseMeasurement(uuid, value, this.parser);
    if (!result) return;

    const patch = result.patch;
    Object.assign(this.snapshot.metrics, patch);
    this.snapshot.metrics.updatedAt = Date.now();
    this.frameCount += 1;

    if (uuid === UUID.CHAR_FTMS_CONTROL_POINT) {
      this.callbacks?.onLog('rx', `${hexBytes(value)} · ${describeFtmsResponse(value)}`);
    } else if (this.frameCount <= 3 || this.frameCount % 40 === 0) {
      const detail = result.note
        ? result.note
        : Object.entries(patch)
            .filter(([k]) => k !== 'updatedAt')
            .map(([k, v]) => `${k}=${v}`)
            .join(' ');
      this.callbacks?.onLog('rx', `${shortUuid(uuid)} ${hexBytes(value)} · ${detail || '已接收'}`);
    }
    this.emit();
  }

  private detectRoles(services: ServiceInfo[]): DetectedRole[] {
    const roles: DetectedRole[] = [];
    const hasService = (uuid: string) => services.some((s) => s.uuid === uuid);
    const hasChar = (uuid: string) =>
      services.some((s) => s.characteristics.some((c) => c.uuid === uuid));

    if (hasChar(UUID.CHAR_FTMS_INDOOR_BIKE_DATA) || hasService(UUID.SERVICE_FITNESS_MACHINE)) {
      roles.push({
        role: 'trainer',
        label: hasChar(UUID.CHAR_FTMS_INDOOR_BIKE_DATA) ? 'FTMS 智能骑行台' : 'Fitness Machine 设备',
        protocol: 'FTMS / BLE',
        evidence: hasChar(UUID.CHAR_FTMS_INDOOR_BIKE_DATA) ? '0x1826 + 0x2AD2' : '0x1826'
      });
    }
    if (hasChar(UUID.CHAR_CP_MEASUREMENT)) {
      roles.push({
        role: 'power',
        label: '功率计 / 骑行台功率',
        protocol: 'Cycling Power / BLE',
        evidence: hasChar(UUID.CHAR_CP_CONTROL_POINT) ? '0x1818 + 0x2A63 + 0x2A66' : '0x1818 + 0x2A63'
      });
    }
    if (hasService(UUID.TACX_FEC_PRIMARY) || hasChar(UUID.CHAR_TACX_FEC_READ)) {
      roles.push({ role: 'trainer', label: 'Tacx FEC 骑行台', protocol: 'Tacx FEC / BLE', evidence: '6E40FEC1 / 6E40FEC2' });
    }
    if (hasService(UUID.TACX_VORTEX_PRIMARY)) {
      roles.push({ role: 'trainer', label: 'Tacx Vortex 骑行台', protocol: 'Tacx Vortex / BLE', evidence: '669AA305' });
    }
    if (hasChar(UUID.CHAR_WAHOO_WRITE) || hasChar(UUID.CHAR_WAHOO_CONTROL) || hasChar(UUID.CHAR_WAHOO_ANT)) {
      roles.push({ role: 'trainer', label: 'Wahoo 智能训练设备', protocol: 'Wahoo BLE', evidence: 'a026e005 / a026e03e / a026e037' });
    }
    if (hasChar(UUID.CHAR_HR_MEASUREMENT)) {
      roles.push({ role: 'heartRate', label: '心率带', protocol: 'Heart Rate / BLE', evidence: '0x180D + 0x2A37' });
    }
    if (hasChar(UUID.CHAR_CSC_MEASUREMENT)) {
      roles.push({ role: 'cadence', label: '踏频 / 速度传感器', protocol: 'CSC / BLE', evidence: '0x1816 + 0x2A5B' });
    }
    if (hasChar(UUID.CHAR_RSC_MEASUREMENT)) {
      roles.push({ role: 'speed', label: '跑步速度 / 步频传感器', protocol: 'RSC / BLE', evidence: '0x1814 + 0x2A53' });
    }
    if (hasChar(UUID.CHAR_FTMS_TREADMILL_DATA) || hasService(UUID.SERVICE_WAHOO_TREADMILL)) {
      roles.push({ role: 'treadmill', label: '跑步机', protocol: 'FTMS Treadmill / BLE', evidence: '0x2ACD 或 a026ee0e' });
    }
    if (hasService(UUID.SERVICE_CONCEPT2_ROWER) || hasChar(UUID.CHAR_FTMS_ROWER_DATA)) {
      roles.push({ role: 'rower', label: '划船机', protocol: 'Concept2 / FTMS', evidence: 'ce060000 或 0x2AD1' });
    }
    if (
      hasChar(UUID.CHAR_WAHOO_STEER) ||
      hasChar(UUID.CHAR_STERZO_ANGLE) ||
      hasChar(UUID.CHAR_JETBLACK_ANGLE) ||
      hasService(UUID.SERVICE_SMART_STEER_BLOCK)
    ) {
      roles.push({ role: 'steering', label: '智能转向控制器', protocol: 'Vendor BLE', evidence: 'a026e03c / 347b0030 / 26d42a4d' });
    }
    if (hasService(UUID.SERVICE_FAVERO)) {
      roles.push({ role: 'power', label: 'Favero 功率踏板', protocol: 'Favero Proprietary', evidence: '27010008 + 2701000A' });
    }
    if (hasService(UUID.SERVICE_CYCPLUS_BC2)) {
      roles.push({ role: 'steering', label: 'Cycplus BC2 控制器', protocol: 'Nordic UART', evidence: '6e400001 + 6e400003' });
    }
    return roles;
  }

  private detectVendor(services: ServiceInfo[], deviceName: string): string {
    const s = services.map((x) => x.uuid);
    if (s.includes(UUID.TACX_FEC_PRIMARY) || s.includes(UUID.TACX_VORTEX_PRIMARY)) return 'Tacx';
    if (s.some((u) => u.startsWith('a026e'))) return 'Wahoo';
    if (s.includes(UUID.SERVICE_CONCEPT2_ROWER)) return 'Concept2';
    if (s.includes(UUID.SERVICE_FAVERO)) return 'Favero';
    if (s.includes(UUID.SERVICE_CYCPLUS_BC2)) return 'Cycplus';
    if (s.includes(UUID.SERVICE_ELITE_STERZO_SMART)) return 'Elite';
    if (s.includes(UUID.SERVICE_SMART_STEER_BLOCK)) return 'JetBlack';
    return deviceName || '通用 BLE 设备';
  }

  private emit() {
    if (!this.snapshot) return;
    this.callbacks?.onSnapshot({ ...this.snapshot });
  }

  /** Queue-free GATT lookup: call only from inside a `gatt()` task. */
  private async findWritableCharacteristic(uuid: string): Promise<BluetoothRemoteGATTCharacteristic | null> {
    if (!this.device?.gatt?.connected) return null;
    if (!this.snapshot?.services.some((s) => s.characteristics.some((c) => c.uuid === uuid && (c.write || c.subscribed)))) {
      return null;
    }
    for (const service of this.snapshot.services) {
      if (!service.characteristics.some((c) => c.uuid === uuid)) continue;
      try {
        const gattService = await this.device.gatt.getPrimaryService(service.uuid);
        const characteristic = await gattService.getCharacteristic(uuid);
        if (characteristic.properties.write || characteristic.properties.writeWithoutResponse) {
          return characteristic;
        }
      } catch {
        // Try next service.
      }
    }
    return null;
  }
}
