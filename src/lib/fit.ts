/**
 * Minimal FIT (Flexible and Interoperable Data Transfer) activity encoder.
 *
 * MyWhoosh ships its rides as `.fit` files but the format logic is not part of
 * the connectivity sources in `re/`, so the encoder is written from Garmin's
 * published FIT profile instead: a 14-byte header, definition + data records,
 * and a trailing CRC-16. Only the messages a platform needs to accept an indoor
 * ride as an activity are emitted:
 *
 *   file_id → device_info → timer start → 1 Hz records → timer stop → lap → session → activity
 *
 * Field numbers, base types and scales follow profile 21.x, and the output is
 * verified against Garmin's official `@garmin/fitsdk` decoder.
 */
import type { RideSample } from './tcx';

/** Unix seconds at the FIT epoch (1989-12-31T00:00:00Z). */
const FIT_EPOCH = 631065600;
const PROTOCOL_VERSION = 0x20; // 2.0
const PROFILE_VERSION = 2132; // 21.32
const HEADER_SIZE = 14;

/** FIT base types: the value is the base type byte used in definition records. */
const BASE_TYPE = {
  enum: 0x00,
  uint8: 0x02,
  uint16: 0x84,
  uint32: 0x86,
  uint32z: 0x8c,
  string: 0x07
} as const;

type BaseTypeName = keyof typeof BASE_TYPE;

const BASE_TYPE_SIZE: Record<BaseTypeName, number> = {
  enum: 1,
  uint8: 1,
  uint16: 2,
  uint32: 4,
  uint32z: 4,
  string: 1
};

/** Value that means "field not present" for each base type. */
const INVALID_VALUE: Record<BaseTypeName, number> = {
  enum: 0xff,
  uint8: 0xff,
  uint16: 0xffff,
  uint32: 0xffffffff,
  uint32z: 0,
  string: 0
};

/** Largest value that is not the "invalid" marker (uint32z uses 0 as invalid, so it keeps the full range). */
const MAX_VALUE: Record<BaseTypeName, number> = {
  enum: 0xfe,
  uint8: 0xfe,
  uint16: 0xfffe,
  uint32: 0xfffffffe,
  uint32z: 0xffffffff,
  string: 0
};

/** Global message numbers used by this encoder. */
const MESG = {
  fileId: 0,
  session: 18,
  lap: 19,
  record: 20,
  event: 21,
  deviceInfo: 23,
  activity: 34
} as const;

/** `manufacturer` = development, so third-party tools do not mistake the file for a Garmin device. */
const MANUFACTURER_DEVELOPMENT = 255;
const PRODUCT_ID = 1;
const PRODUCT_NAME = 'Mileage Trainer';

const FILE_TYPE_ACTIVITY = 4;
const SPORT_CYCLING = 2;
const SUB_SPORT_INDOOR_CYCLING = 6;
const EVENT_TIMER = 0;
const EVENT_LAP = 9;
const EVENT_SESSION = 8;
const EVENT_ACTIVITY = 26;
const EVENT_TYPE_START = 0;
const EVENT_TYPE_STOP = 1;
const SESSION_TRIGGER_ACTIVITY_END = 0;
const LAP_TRIGGER_SESSION_END = 7;
const ACTIVITY_TYPE_MANUAL = 0;

interface Field {
  num: number;
  type: BaseTypeName;
  size: number;
  value: number | string | null;
}

function field(num: number, type: BaseTypeName, value: number | string | null): Field {
  const size =
    type === 'string' && typeof value === 'string'
      ? new TextEncoder().encode(value).length + 1 // FIT strings are NUL-terminated
      : BASE_TYPE_SIZE[type];
  return { num, type, size, value };
}

/** Nibble table of the FIT CRC-16 (same algorithm as the Garmin SDKs). */
const CRC_TABLE = [
  0x0000, 0xcc01, 0xd801, 0x1400, 0xf001, 0x3c00, 0x2800, 0xe401,
  0xa001, 0x6c00, 0x7800, 0xb401, 0x5000, 0x9c01, 0x8801, 0x4400
];

function crc16(bytes: ArrayLike<number>, start: number, end: number): number {
  let crc = 0;
  for (let i = start; i < end; i += 1) {
    const byte = bytes[i];
    let tmp = CRC_TABLE[crc & 0xf];
    crc = (crc >> 4) & 0x0fff;
    crc = crc ^ tmp ^ CRC_TABLE[byte & 0xf];
    tmp = CRC_TABLE[crc & 0xf];
    crc = (crc >> 4) & 0x0fff;
    crc = crc ^ tmp ^ CRC_TABLE[(byte >> 4) & 0xf];
  }
  return crc & 0xffff;
}

class FitWriter {
  private readonly bytes: number[] = [];
  /** Local message type per distinct (message, field layout) signature. */
  private readonly localNums = new Map<string, number>();

  get data(): number[] {
    return this.bytes;
  }

  writeMesg(globalNum: number, fields: Field[]): void {
    // Convention: fields ascending, so `timestamp` (253) / `messageIndex` (254) come last.
    const ordered = [...fields].sort((a, b) => a.num - b.num);
    const signature = `${globalNum}:${ordered.map((f) => `${f.num}/${f.type}/${f.size}`).join(',')}`;

    let localNum = this.localNums.get(signature);
    if (localNum === undefined) {
      localNum = this.localNums.size;
      if (localNum > 15) throw new Error('FIT：本地消息类型不足');
      this.localNums.set(signature, localNum);
      this.writeDefinition(localNum, globalNum, ordered);
    }

    this.byte(localNum); // data record header: bit 6 clear, local type in the low nibble
    for (const f of ordered) this.writeValue(f);
  }

  private writeDefinition(localNum: number, globalNum: number, fields: Field[]): void {
    this.byte(0x40 | localNum); // definition record header
    this.byte(0); // reserved
    this.byte(0); // architecture: 0 = little endian
    this.uint16(globalNum);
    this.byte(fields.length);
    for (const f of fields) {
      this.byte(f.num);
      this.byte(f.size);
      this.byte(BASE_TYPE[f.type]);
    }
  }

  private writeValue(f: Field): void {
    if (f.type === 'string') {
      const encoded = typeof f.value === 'string' ? new TextEncoder().encode(f.value) : new Uint8Array(0);
      for (let i = 0; i < f.size; i += 1) this.byte(i < encoded.length ? encoded[i] : 0);
      return;
    }

    const invalid = INVALID_VALUE[f.type];
    let value = f.value;
    if (typeof value !== 'number' || !Number.isFinite(value)) value = invalid;
    else {
      value = Math.round(value);
      // Unsigned fields: clamp to the largest value that is not the "invalid" marker.
      value = Math.min(Math.max(value, 0), MAX_VALUE[f.type]);
    }

    for (let i = 0; i < f.size; i += 1) this.byte((value >>> (i * 8)) & 0xff);
  }

  private byte(value: number): void {
    this.bytes.push(value & 0xff);
  }

  private uint16(value: number): void {
    this.byte(value & 0xff);
    this.byte((value >> 8) & 0xff);
  }
}

export interface FitRide {
  startTime: Date;
  /** 1 Hz samples: power, heart rate, cadence and cumulative distance. */
  samples: RideSample[];
  totalSec: number;
  distanceKm: number;
  calories: number;
  avgPower: number;
  maxPower: number;
  normalizedPower: number;
  avgHeartRate: number | null;
  maxHeartRate: number | null;
  avgCadence: number | null;
  /** Mechanical work in kJ; written as `totalWork` in joules. */
  kj: number;
  tss?: number;
  intensityFactor?: number;
  ftp?: number;
}

interface RecordPoint {
  timestamp: number;
  distanceM: number;
  speed: number;
  power: number;
  heartRate: number | null;
  cadence: number | null;
}

function toFitTime(date: Date): number {
  return Math.floor(date.getTime() / 1000) - FIT_EPOCH;
}

/** Derive 1 Hz records; speed comes from the distance delta because no speed is stored per sample. */
function buildRecords(startFit: number, samples: RideSample[]): { records: RecordPoint[]; maxSpeed: number; maxCadence: number | null } {
  const records: RecordPoint[] = [];
  let maxSpeed = 0;
  let maxCadence: number | null = null;
  let previous: { t: number; distanceM: number } | null = null;
  let lastTimestamp = startFit;

  for (const sample of samples) {
    if (!Number.isFinite(sample.t)) continue;
    const t = Math.max(0, Math.round(sample.t));
    const distanceM = Math.max(0, (Number.isFinite(sample.distanceKm) ? sample.distanceKm : 0) * 1000);
    const dt = previous ? t - previous.t : 0;
    const speed = previous && dt > 0 ? Math.max(0, (distanceM - previous.distanceM) / dt) : 0;
    previous = { t, distanceM };

    // Records must never go backwards in time.
    const timestamp = Math.max(lastTimestamp, startFit + t);
    lastTimestamp = timestamp;

    maxSpeed = Math.max(maxSpeed, speed);
    if (sample.cadence !== null && Number.isFinite(sample.cadence)) {
      maxCadence = Math.max(maxCadence ?? 0, sample.cadence);
    }

    records.push({
      timestamp,
      distanceM,
      speed,
      power: Number.isFinite(sample.power) ? Math.max(0, sample.power) : 0,
      heartRate: sample.heartRate !== null && Number.isFinite(sample.heartRate) ? sample.heartRate : null,
      cadence: sample.cadence !== null && Number.isFinite(sample.cadence) ? sample.cadence : null
    });
  }

  return { records, maxSpeed, maxCadence };
}

/** Build a complete `.fit` activity file for one indoor ride. */
export function buildFit(ride: FitRide): Uint8Array {
  const writer = new FitWriter();
  const start = toFitTime(ride.startTime);
  const totalSec = Math.max(0, ride.totalSec);
  const end = start + Math.round(totalSec);
  const distanceM = Math.max(0, ride.distanceKm * 1000);
  const avgSpeed = totalSec > 0 ? distanceM / totalSec : 0;
  const totalWorkJ = Math.max(0, ride.kj * 1000);
  const calories = Math.max(0, ride.calories);
  const serialNumber = (start & 0x7fffffff) || 1;
  const { records, maxSpeed, maxCadence } = buildRecords(start, ride.samples);

  writer.writeMesg(MESG.fileId, [
    field(0, 'enum', FILE_TYPE_ACTIVITY),
    field(1, 'uint16', MANUFACTURER_DEVELOPMENT),
    field(2, 'uint16', PRODUCT_ID),
    field(3, 'uint32z', serialNumber),
    field(4, 'uint32', start), // time_created
    field(8, 'string', PRODUCT_NAME)
  ]);

  writer.writeMesg(MESG.deviceInfo, [
    field(0, 'uint8', 0), // deviceIndex: creator
    field(2, 'uint16', MANUFACTURER_DEVELOPMENT),
    field(3, 'uint32z', serialNumber),
    field(4, 'uint16', PRODUCT_ID),
    field(5, 'uint16', 100), // softwareVersion 1.00
    field(27, 'string', PRODUCT_NAME),
    field(253, 'uint32', start)
  ]);

  writer.writeMesg(MESG.event, [
    field(0, 'enum', EVENT_TIMER),
    field(1, 'enum', EVENT_TYPE_START),
    field(253, 'uint32', start)
  ]);

  for (const record of records) {
    writer.writeMesg(MESG.record, [
      field(3, 'uint8', record.heartRate),
      field(4, 'uint8', record.cadence),
      field(5, 'uint32', record.distanceM * 100), // scale 100 → metres
      field(6, 'uint16', record.speed * 1000), // scale 1000 → m/s
      field(7, 'uint16', record.power),
      field(253, 'uint32', record.timestamp)
    ]);
  }

  writer.writeMesg(MESG.event, [
    field(0, 'enum', EVENT_TIMER),
    field(1, 'enum', EVENT_TYPE_STOP),
    field(253, 'uint32', end)
  ]);

  writer.writeMesg(MESG.lap, [
    field(0, 'enum', EVENT_LAP),
    field(1, 'enum', EVENT_TYPE_STOP),
    field(2, 'uint32', start), // start_time
    field(7, 'uint32', totalSec * 1000), // total_elapsed_time, scale 1000
    field(8, 'uint32', totalSec * 1000), // total_timer_time
    field(9, 'uint32', distanceM * 100),
    field(11, 'uint16', calories),
    field(13, 'uint16', avgSpeed * 1000),
    field(14, 'uint16', maxSpeed * 1000),
    field(15, 'uint8', ride.avgHeartRate),
    field(16, 'uint8', ride.maxHeartRate),
    field(17, 'uint8', ride.avgCadence),
    field(18, 'uint8', maxCadence),
    field(19, 'uint16', ride.avgPower),
    field(20, 'uint16', ride.maxPower),
    field(24, 'enum', LAP_TRIGGER_SESSION_END),
    field(25, 'enum', SPORT_CYCLING),
    field(33, 'uint16', ride.normalizedPower),
    field(41, 'uint32', totalWorkJ),
    field(253, 'uint32', end),
    field(254, 'uint16', 0) // message_index
  ]);

  writer.writeMesg(MESG.session, [
    field(0, 'enum', EVENT_SESSION),
    field(1, 'enum', EVENT_TYPE_STOP),
    field(2, 'uint32', start),
    field(5, 'enum', SPORT_CYCLING),
    field(6, 'enum', SUB_SPORT_INDOOR_CYCLING),
    field(7, 'uint32', totalSec * 1000),
    field(8, 'uint32', totalSec * 1000),
    field(9, 'uint32', distanceM * 100),
    field(11, 'uint16', calories),
    field(14, 'uint16', avgSpeed * 1000),
    field(15, 'uint16', maxSpeed * 1000),
    field(16, 'uint8', ride.avgHeartRate),
    field(17, 'uint8', ride.maxHeartRate),
    field(18, 'uint8', ride.avgCadence),
    field(19, 'uint8', maxCadence),
    field(20, 'uint16', ride.avgPower),
    field(21, 'uint16', ride.maxPower),
    field(25, 'uint16', 0), // first_lap_index
    field(26, 'uint16', 1), // num_laps
    field(28, 'enum', SESSION_TRIGGER_ACTIVITY_END),
    field(34, 'uint16', ride.normalizedPower),
    field(35, 'uint16', ride.tss === undefined ? null : ride.tss * 10), // scale 10
    field(36, 'uint16', ride.intensityFactor === undefined ? null : ride.intensityFactor * 1000), // scale 1000
    field(45, 'uint16', ride.ftp ?? null), // threshold_power
    field(48, 'uint32', totalWorkJ),
    field(253, 'uint32', end)
  ]);

  writer.writeMesg(MESG.activity, [
    field(0, 'uint32', totalSec * 1000), // total_timer_time
    field(1, 'uint16', 1), // num_sessions
    field(2, 'enum', ACTIVITY_TYPE_MANUAL),
    field(3, 'enum', EVENT_ACTIVITY),
    field(4, 'enum', EVENT_TYPE_STOP),
    // local_timestamp is the wall-clock local time, i.e. UTC + the timezone offset at the ride start.
    field(5, 'uint32', end - ride.startTime.getTimezoneOffset() * 60),
    field(253, 'uint32', end)
  ]);

  const data = writer.data;
  const file = new Uint8Array(HEADER_SIZE + data.length + 2);
  file.set(data, HEADER_SIZE);
  const view = new DataView(file.buffer);
  view.setUint8(0, HEADER_SIZE);
  view.setUint8(1, PROTOCOL_VERSION);
  view.setUint16(2, PROFILE_VERSION, true);
  view.setUint32(4, data.length, true);
  file.set([0x2e, 0x46, 0x49, 0x54], 8); // ".FIT"
  view.setUint16(12, crc16(file, 0, 12), true); // header CRC
  view.setUint16(file.length - 2, crc16(file, 0, file.length - 2), true); // file CRC
  return file;
}

/**
 * A filesystem-safe `.fit` name, e.g. `Mileage_2026-12-13_1430_Threshold-Intervals.fit`.
 * Workout names are usually Chinese, which every desktop/mobile filesystem accepts.
 */
export function fitFileName(workoutName: string, finishedAt: number): string {
  const d = new Date(finishedAt);
  const pad = (value: number) => String(value).padStart(2, '0');
  const stamp = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}`;
  const safeName = workoutName
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '')
    .slice(0, 60)
    .replace(/[-.]+$/, '');
  return `Mileage_${stamp}${safeName ? `_${safeName}` : ''}.fit`;
}
