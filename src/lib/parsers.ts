/**
 * Telemetry decoders ported from MyWhoosh ConnectivityConstants.HexDataUtilities
 * (re/wcsrc/ConnectivityConstants/HexDataUtilities.cs) and BluetoothSensor.cs.
 *
 * All multi-byte fields are little-endian, as on the wire.
 */
import { UUID } from './constants';
import type { Metrics } from './types';

export interface ParserState {
  lastWheelRevs: number | null;
  lastWheelEventTime: number | null;
  lastCrankRevs: number | null;
  lastCrankEventTime: number | null;
  lastCadenceAt: number;
  lastCadence: number;
}

export function createParserState(): ParserState {
  return {
    lastWheelRevs: null,
    lastWheelEventTime: null,
    lastCrankRevs: null,
    lastCrankEventTime: null,
    lastCadenceAt: 0,
    lastCadence: 0
  };
}

/** Wheel circumference used by MyWhoosh's CSC speed calculation (2160 mm). */
const WHEEL_CIRCUMFERENCE_M = 2.16;
const CADENCE_STALENESS_MS = 3000;

function wrappedDelta(current: number, previous: number, modulus: number): number {
  const delta = current - previous;
  return delta < 0 ? delta + modulus : delta;
}

/**
 * Cadence from crank revolution counters.
 *
 * Notifications arrive faster than the crank turns, so most frames carry a zero
 * revolution delta. Those frames must keep showing the last cadence instead of
 * dropping to 0, otherwise the UI flickers between 0 and the measured value.
 */
function crankRpm(
  state: ParserState,
  revolutions: number,
  eventTime: number,
  timeScale: number,
  timeModulus: number
): number {
  const now = Date.now();
  if (state.lastCrankRevs !== null && state.lastCrankEventTime !== null) {
    const revs = wrappedDelta(revolutions, state.lastCrankRevs, 65536);
    const seconds = wrappedDelta(eventTime, state.lastCrankEventTime, timeModulus) / timeScale;
    if (revs > 0 && seconds > 0) {
      const rpm = (revs / seconds) * 60;
      // Ignore physically impossible values (bad frames / clock glitches).
      if (rpm > 0 && rpm <= 250) {
        state.lastCadence = Math.round(rpm);
        state.lastCadenceAt = now;
      }
    }
  }
  state.lastCrankRevs = revolutions;
  state.lastCrankEventTime = eventTime;
  return now - state.lastCadenceAt < CADENCE_STALENESS_MS ? state.lastCadence : 0;
}

/** 0x2AD2 Indoor Bike Data (FTMS). */
function parseIndoorBikeData(view: DataView): Partial<Metrics> {
  if (view.byteLength < 4) return {};
  const flags = view.getUint32(0, true);
  let offset = 4;
  const out: Partial<Metrics> = {};

  const take = (bytes: number) => {
    if (offset + bytes > view.byteLength) return null;
    const slice = new DataView(view.buffer, view.byteOffset + offset, bytes);
    offset += bytes;
    return slice;
  };

  // Bit 0 is the "More Data" flag: Instantaneous Speed is present when it is 0
  // and absent when it is 1. Every later field's offset depends on this.
  if ((flags & 0x0001) === 0) {
    const v = take(2);
    if (v) out.speed = v.getUint16(0, true) / 100; // km/h
  }
  if (flags & 0x0002) take(2); // average speed
  if (flags & 0x0004) {
    const v = take(2);
    if (v) out.cadence = Math.round(v.getUint16(0, true) / 2); // rpm
  }
  if (flags & 0x0008) take(2); // average cadence
  if (flags & 0x0010) {
    const v = take(3);
    if (v) out.distance = v.getUint8(0) | (v.getUint8(1) << 8) | (v.getUint8(2) << 16);
  }
  if (flags & 0x0020) {
    const v = take(2);
    if (v) out.resistance = v.getInt16(0, true);
  }
  if (flags & 0x0040) {
    const v = take(2);
    if (v) out.power = v.getInt16(0, true);
  }
  if (flags & 0x0080) take(2); // average power
  if (flags & 0x0100) take(2); // total energy
  if (flags & 0x0200) take(2); // energy per hour
  if (flags & 0x0400) take(1); // energy per minute
  if (flags & 0x0800) {
    const v = take(1);
    if (v) out.heartRate = v.getUint8(0);
  }
  if (flags & 0x1000) take(1); // metabolic equivalent
  if (flags & 0x2000) take(2); // elapsed time
  if (flags & 0x4000) take(2); // remaining time
  return out;
}

/** 0x2A63 Cycling Power Measurement. */
function parseCyclingPower(view: DataView, state: ParserState): Partial<Metrics> {
  if (view.byteLength < 4) return {};
  const flags = view.getUint16(0, true);
  const out: Partial<Metrics> = { power: view.getInt16(2, true) };
  let offset = 4;
  const skip = (bytes: number) => {
    offset += bytes;
  };
  if (flags & 0x0001) skip(1); // pedal power balance (uint8)
  if (flags & 0x0004) skip(2); // accumulated torque (uint16)
  if (flags & 0x0010) skip(6); // wheel revolution data
  if (flags & 0x0020 && offset + 4 <= view.byteLength) {
    const revs = view.getUint16(offset, true);
    // Crank event time is in 1/1024 s ticks and wraps at 65536 ticks (64 s).
    const eventTime = view.getUint16(offset + 2, true);
    out.cadence = crankRpm(state, revs, eventTime, 1024, 65536);
  }
  return out;
}

/** 0x2A5B Cycling Speed and Cadence Measurement. */
function parseCSC(view: DataView, state: ParserState): Partial<Metrics> {
  if (view.byteLength < 1) return {};
  const flags = view.getUint8(0);
  let offset = 1;
  const out: Partial<Metrics> = {};

  if (flags & 0x01 && offset + 6 <= view.byteLength) {
    const revs = view.getUint32(offset, true);
    const eventTime = view.getUint16(offset + 4, true) / 1024;
    offset += 6;
    if (
      state.lastWheelRevs !== null &&
      state.lastWheelEventTime !== null &&
      eventTime > state.lastWheelEventTime
    ) {
      const dRevs = revs - state.lastWheelRevs;
      const dTime = eventTime - state.lastWheelEventTime;
      if (dRevs > 0 && dTime > 0) {
        const kmh = ((WHEEL_CIRCUMFERENCE_M * dRevs) / (dTime * 1.024)) * 3.6;
        if (kmh >= 0 && kmh <= 216) out.speed = kmh;
      }
    }
    state.lastWheelRevs = revs;
    state.lastWheelEventTime = eventTime;
  }
  if (flags & 0x02 && offset + 4 <= view.byteLength) {
    const revs = view.getUint16(offset, true);
    // Crank event time is in 1/1024 s ticks and wraps at 65536 ticks (64 s).
    const eventTime = view.getUint16(offset + 2, true);
    out.cadence = crankRpm(state, revs, eventTime, 1024, 65536);
  }
  return out;
}

/** 0x2A37 Heart Rate Measurement. */
function parseHeartRate(view: DataView): Partial<Metrics> {
  if (view.byteLength < 2) return {};
  const flags = view.getUint8(0);
  const heartRate = flags & 0x01 ? view.getUint16(1, true) : view.getUint8(1);
  return { heartRate };
}

/** 0x2ACD Treadmill Data. */
function parseTreadmill(view: DataView): Partial<Metrics> {
  if (view.byteLength < 2) return {};
  const flags = view.getUint16(0, true);
  if (!(flags & 0x0001) || view.byteLength < 6) return {};
  return { speed: view.getUint16(2, true) / 100 };
}

/** 0x2A53 Running Speed and Cadence Measurement. */
function parseRSC(view: DataView): Partial<Metrics> {
  if (view.byteLength < 2) return {};
  const flags = view.getUint8(0);
  const out: Partial<Metrics> = {};
  let offset = 1;
  if (flags & 0x01 && offset + 2 <= view.byteLength) {
    out.speed = (view.getUint16(offset, true) / 256) * 3.6;
    offset += 2;
  }
  if (flags & 0x02 && offset + 1 <= view.byteLength) {
    out.cadence = view.getUint8(offset) * 2;
  }
  return out;
}

/** 0x2AD1 / 0x2AD9 FTMS rower / control-point responses (status only). */
function parseStatus(view: DataView): Partial<Metrics> | null {
  if (view.byteLength < 3 || view.getUint8(0) !== 0x80) return null;
  const code = view.getUint8(2);
  if (code !== 0x01) return null;
  return {};
}

export interface ParseResult {
  patch: Partial<Metrics>;
  note?: string;
}

export function parseMeasurement(
  uuid: string,
  value: DataView,
  state: ParserState
): ParseResult | null {
  switch (uuid) {
    case UUID.CHAR_FTMS_INDOOR_BIKE_DATA:
      return { patch: parseIndoorBikeData(value) };
    case UUID.CHAR_CP_MEASUREMENT:
      return { patch: parseCyclingPower(value, state) };
    case UUID.CHAR_CSC_MEASUREMENT:
      return { patch: parseCSC(value, state) };
    case UUID.CHAR_HR_MEASUREMENT:
      return { patch: parseHeartRate(value) };
    case UUID.CHAR_FTMS_TREADMILL_DATA:
      return { patch: parseTreadmill(value) };
    case UUID.CHAR_RSC_MEASUREMENT:
      return { patch: parseRSC(value) };
    case UUID.CHAR_BATTERY_LEVEL:
      return value.byteLength ? { patch: { battery: value.getUint8(0) } } : null;
    case UUID.CHAR_FTMS_STATUS:
    case UUID.CHAR_FTMS_CONTROL_POINT:
      return { patch: parseStatus(value) ?? {}, note: 'FTMS 控制点响应' };
    case UUID.CHAR_FTMS_ROWER_DATA:
      return { patch: {}, note: '赛艇数据帧已接收（此页面不解码）' };
    case UUID.CHAR_TACX_FEC_READ:
      return { patch: {}, note: 'Tacx FEC 帧已接收（此页面不解码）' };
    case UUID.CHAR_CONCEPT2_MULTIPLEX:
      return { patch: {}, note: 'Concept2 多路复用帧已接收（此页面不解码）' };
    case UUID.CHAR_BC2_BUTTON:
      return { patch: {}, note: 'Cycplus BC2 按键帧' };
    case UUID.CHAR_FAVERO_TX:
      return { patch: {}, note: 'Favero AES 帧已接收（此页面不解码）' };
    case UUID.CHAR_WAHOO_STEER:
    case UUID.CHAR_WAHOO_TREADMILL:
    case UUID.CHAR_WAHOO_BUTTONS:
    case UUID.CHAR_WAHOO_ANT:
    case UUID.CHAR_STERZO_ANGLE:
    case UUID.CHAR_JETBLACK_ANGLE:
      return { patch: {}, note: '厂商专用帧已接收（此页面不解码）' };
    default:
      return null;
  }
}

/** FTMS 控制点应答的可读描述（MyWhoosh ReadFTMSControlPoint）。 */
export function describeFtmsResponse(value: DataView): string {
  if (value.byteLength < 3) return '应答过短';
  const op = value.getUint8(1);
  const result = value.getUint8(2);
  const ops: Record<number, string> = {
    0x00: 'Reset',
    0x01: 'Request Control',
    0x07: 'Request Control',
    0x11: 'Set Indoor Bike Simulation Parameters',
    0x13: 'Start Spin Down',
    0x02: 'Set Target Speed',
    0x03: 'Set Target Inclination',
    0x04: 'Set Target Resistance',
    0x05: 'Set Target Power',
    0x0a: 'Set Target Heart Rate'
  };
  const results: Record<number, string> = {
    0x00: '成功',
    0x01: '不支持',
    0x02: '无效参数',
    0x03: '操作失败',
    0x04: '控制不允许',
    0x05: '未处于控制状态'
  };
  return `${ops[op] ?? `Opcode 0x${op.toString(16)}`}: ${results[result] ?? `0x${result.toString(16)}`}`;
}
