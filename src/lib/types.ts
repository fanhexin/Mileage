export type DeviceRole =
  | 'trainer'
  | 'power'
  | 'cadence'
  | 'speed'
  | 'heartRate'
  | 'treadmill'
  | 'rower'
  | 'steering'
  | 'sensor'
  | 'unknown';

export interface CharacteristicInfo {
  uuid: string;
  name?: string;
  read: boolean;
  write: boolean;
  notify: boolean;
  indicate: boolean;
  subscribed: boolean;
}

export interface ServiceInfo {
  uuid: string;
  name?: string;
  characteristics: CharacteristicInfo[];
}

export interface DetectedRole {
  role: DeviceRole;
  label: string;
  protocol: string;
  evidence: string;
}

export interface Metrics {
  power: number | null;
  cadence: number | null;
  speed: number | null;
  heartRate: number | null;
  distance: number | null;
  resistance: number | null;
  grade: number | null;
  battery: number | null;
  updatedAt: number | null;
}

export interface DeviceInfo {
  manufacturer: string | null;
  model: string | null;
  serial: string | null;
  firmware: string | null;
}

export interface DeviceSnapshot {
  id: string;
  name: string;
  connected: boolean;
  vendor: string;
  roles: DetectedRole[];
  services: ServiceInfo[];
  info: DeviceInfo;
  metrics: Metrics;
}

export type LogLevel = 'info' | 'success' | 'warn' | 'error' | 'rx' | 'tx';

export interface LogEntry {
  id: number;
  time: number;
  level: LogLevel;
  message: string;
}

export const emptyMetrics = (): Metrics => ({
  power: null,
  cadence: null,
  speed: null,
  heartRate: null,
  distance: null,
  resistance: null,
  grade: null,
  battery: null,
  updatedAt: null
});
