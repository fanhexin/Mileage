/**
 * Extracts the full Zwift workout library from the locally installed client.
 *
 * Zwift ships `assets/Workouts/workouts.wad`, a compressed archive with its own
 * LZ codec (the decoder below is a JS port of r3dey3/zwift-utils). The archive
 * holds ~2500 workout XML files plus the guided training-plan definitions.
 *
 * Output (same shape as the other sources):
 *   public/workouts/zwift/manifest.json
 *   public/workouts/zwift/data/<categoryId>/<workoutId>.json
 *   public/workouts/zwift/plans.json
 *
 * Usage: node scripts/extract-zwift.mjs [path/to/workouts.wad]
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { slimWorkoutSummary } from './lib/workout-summary.mjs';

const OUT = 'public/workouts/zwift';
const DEFAULT_WAD = 'C:/Program Files (x86)/Zwift/assets/Workouts/workouts.wad';
const WAD = process.argv[2] || process.env.ZWIFT_WAD || DEFAULT_WAD;

// ---------------------------------------------------------------- wad decoding
function decodeWad(buf) {
  if (buf.subarray(0, 4).toString('latin1') !== 'ZWF!') throw new Error('Not a Zwift WAD file (missing ZWF! signature)');
  const sig = buf.readUInt32LE(0xf0);
  const version = buf.readUInt32LE(0xf4);
  const decompSize = buf.readUInt32LE(0xf8);
  const compSize = buf.readUInt32LE(0xfc);
  const out = Buffer.alloc(decompSize);
  let outPos = 0;
  let pos = 0x100;

  const copy = (offset, length) => {
    const start = outPos - offset;
    for (let i = 0; i < length; i += 1) out[outPos + i] = out[start + i];
    outPos += length;
  };
  const simpleChunk = () => {
    let length = buf[pos++];
    if (length !== 0) length += 2;
    else {
      length = buf[pos] | (buf[pos + 1] << 8);
      pos += 2;
    }
    buf.copy(out, outPos, pos, pos + length);
    outPos += length;
    pos += length;
  };

  simpleChunk();
  while (pos < 0x100 + compSize) {
    const b0 = buf[pos];
    const b1 = buf[pos + 1];
    const enc = b0 & 0xe0;
    let ret = 0;
    let copyLen = 0;
    let copyOff = 0;
    if (enc < 0xc0) {
      pos += 2;
      ret = b0 & 3;
      copyLen = (b0 >> 5) + 4;
      copyOff = b1 | ((b0 & 0x0c) << 6);
    } else if (enc === 0xc0) {
      const b2 = buf[pos + 2];
      pos += 3;
      ret = b1 & 3;
      copyLen = (b0 & 0x1f) + 4;
      copyOff = b2 | ((b1 & 0xfc) << 6);
    } else if (enc === 0xe0) {
      copyLen = (b0 & 0x0f) + 3;
      if ((b0 & 0x0f) !== 0) {
        const b2 = buf[pos + 2];
        pos += 3;
        ret = b1 & 3;
        const v15 = (b1 & 0xfc) | (16 * (b0 & 0x10));
        copyOff = b2 | (v15 << 6);
      } else {
        copyLen = b1 + 18;
        const b2 = buf[pos + 2];
        pos += 3;
        if (copyLen <= 0x12) {
          const b3 = buf[pos];
          const b4 = buf[pos + 1];
          const b5 = buf[pos + 2];
          pos += 3;
          ret = b4 & 3;
          copyLen = b3 | (b2 << 8);
          const v15 = (b4 & 0xfc) | (16 * (b0 & 0x10));
          copyOff = b5 | (v15 << 6);
        } else {
          ret = b2 & 3;
          const v15 = (b2 & 0xfc) | (16 * (b0 & 0x10));
          copyOff = buf[pos] | (v15 << 6);
          pos += 1;
        }
      }
    } else {
      throw new Error('Unsupported WAD chunk');
    }
    copy(copyOff, copyLen);
    if (ret !== 3 && pos < 0x100 + compSize) {
      if (ret) {
        buf.copy(out, outPos, pos, pos + ret);
        outPos += ret;
        pos += ret;
      } else {
        simpleChunk();
      }
    }
  }
  if (outPos !== decompSize) throw new Error(`WAD decoded ${outPos} of ${decompSize} bytes`);
  console.log(`wad v${version}: ${decompSize} bytes decompressed from ${compSize} (crc ${sig.toString(16)})`);
  return out;
}

function readEntries(data) {
  const files = new Map();
  let pos = 0x2000;
  while (pos + 0x100 <= data.length) {
    const name = data.subarray(pos + 4, pos + 4 + 0x60).toString('latin1').replace(/\0.*$/s, '');
    const size = data.readUInt32LE(pos + 4 + 0x60 + 4);
    if (!name || size > data.length) break;
    const start = pos + 4 + 0x60 + 8 + 0x54;
    files.set(name, data.subarray(start, start + size));
    pos = start + size + (size % 0x40 ? 0x40 - (size % 0x40) : 0);
  }
  return files;
}

// ------------------------------------------------------------------ xml helpers
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
function decodeEntities(text) {
  return String(text).replace(/&(#x?[0-9a-fA-F]+|[a-z]+);/g, (match, code) => {
    if (code[0] === '#') {
      const value = code[1] === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(value) ? String.fromCodePoint(value) : match;
    }
    return ENTITIES[code] ?? match;
  });
}
function tagText(xml, tag) {
  const match = xml.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`));
  return match ? decodeEntities(match[1]).trim() : '';
}
function attr(text, name) {
  const match = text.match(new RegExp(`${name}="([^"]*)"`));
  return match ? decodeEntities(match[1]) : undefined;
}
function hashId(text) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash & 0x7fffffff;
}

// ------------------------------------------------------------- step conversion
function stepTypeFor(tag, power) {
  if (tag === 'Warmup') return 'E_WarmUp';
  if (tag === 'Cooldown') return 'E_Cooldown';
  if (tag === 'FreeRide') return 'E_FreeRide';
  if (tag === 'IntervalsT') return 'E_Interval';
  if (power !== undefined && power <= 0.6) return 'E_Recovery';
  return 'E_Normal';
}

function convertSteps(xml) {
  const steps = [];
  const powerOf = (text, name) => {
    const raw = attr(text, name);
    return raw === undefined ? undefined : Number(raw);
  };
  const push = (step) => {
    if (!(step.time > 0)) return;
    steps.push({
      ID: steps.length + 1,
      Pace: 0,
      IntervalId: 0,
      WorkoutMessage: [],
      Rpm: step.rpm ?? 0,
      StepType: step.type,
      Power: step.power ?? 0,
      StartPower: step.startPower ?? 0,
      EndPower: step.endPower ?? 0,
      Time: Math.round(step.time),
      IsManualGrade: false,
      ManualGradeValue: 0,
      ShowAveragePower: false,
      FlatRoad: 0
    });
  };

  for (const match of xml.matchAll(/<(Warmup|Cooldown|Ramp|SteadyState|IntervalsT|FreeRide|MaxEffort)\b([^>]*?)\/?>/g)) {
    const tag = match[1];
    const body = match[2];
    const time = Number(attr(body, 'Duration')) || 0;
    const cadence = Number(attr(body, 'Cadence')) || 0;
    if (tag === 'Warmup' || tag === 'Cooldown' || tag === 'Ramp') {
      const low = Number(attr(body, 'PowerLow')) || 0;
      const high = Number(attr(body, 'PowerHigh')) || 0;
      // Zwift cooldowns use both endpoint orders. Preserve authored direction for other ramps.
      const startPower = tag === 'Cooldown' ? Math.max(low, high) : low;
      const endPower = tag === 'Cooldown' ? Math.min(low, high) : high;
      push({ time, type: stepTypeFor(tag, low), startPower, endPower, rpm: cadence });
      continue;
    }
    if (tag === 'IntervalsT') {
      const repeat = Math.max(1, Number(attr(body, 'Repeat')) || 1);
      const onTime = Number(attr(body, 'OnDuration')) || 0;
      const offTime = Number(attr(body, 'OffDuration')) || 0;
      const onPower = Number(attr(body, 'OnPower')) || 0;
      const offPower = Number(attr(body, 'OffPower')) || 0;
      const onCadence = Number(attr(body, 'Cadence')) || 0;
      const offCadence = Number(attr(body, 'CadenceResting')) || 0;
      for (let i = 0; i < repeat; i += 1) {
        push({ time: onTime, power: onPower, type: 'E_Interval', rpm: onCadence });
        push({ time: offTime, power: offPower, type: 'E_Recovery', rpm: offCadence });
      }
      continue;
    }
    // FreeRide has no ERG target in Zwift; MaxEffort is an all-out sprint.
    const free = tag === 'FreeRide';
    const power = free ? 0.7 : tag === 'MaxEffort' ? 1.2 : Number(attr(body, 'Power')) || 0;
    push({ time, power, type: stepTypeFor(tag, free ? undefined : power), rpm: cadence });
  }
  return steps;
}

function computeMetrics(steps) {
  let duration = 0;
  let weighted = 0;
  for (const step of steps) {
    const ramp = step.EndPower > 0 && step.EndPower !== step.StartPower;
    const power = ramp
      ? Math.pow((Math.pow(step.StartPower, 4) + Math.pow(step.EndPower, 4)) / 2, 0.25)
      : step.Power;
    duration += step.Time;
    // Ramp tests climb far past sustainable power; capping keeps TSS/IF sane.
    weighted += step.Time * Math.pow(Math.min(power, 1.5), 4);
  }
  const np = duration > 0 ? Math.pow(weighted / duration, 0.25) : 0;
  const tss = duration > 0 ? (duration * np * np) / 36 : 0;
  return { duration, np, tss, kj: duration * np * 0.28 };
}

function buildCurve(steps) {
  // Preview curves use percent-of-FTP, like the other sources; the detail file
  // keeps fractions because the training engine expects 0..1 values.
  const curve = [];
  let t = 0;
  for (const step of steps) {
    const ramp = step.EndPower > 0 && step.EndPower !== step.StartPower;
    if (ramp) {
      curve.push([t, step.StartPower * 100]);
      t += step.Time;
      curve.push([t, step.EndPower * 100]);
    } else {
      curve.push([t, step.Power * 100]);
      t += step.Time;
      curve.push([t, step.Power * 100]);
    }
  }
  return curve;
}

// -------------------------------------------------------------------- main
if (!existsSync(WAD)) {
  console.error(`Zwift workouts.wad not found at:\n  ${WAD}\nPass the path explicitly: node scripts/extract-zwift.mjs "D:/Zwift/assets/Workouts/workouts.wad"`);
  process.exit(1);
}

console.log('reading', WAD);
const files = readEntries(decodeWad(readFileSync(WAD)));

const workouts = [];
const workoutByPath = new Map();
for (const [name, data] of files) {
  if (!name.startsWith('Workouts/') || !name.endsWith('.xml')) continue;
  const xml = data.toString('utf8');
  const sport = tagText(xml, 'sportType');
  if (!['bike', 'ride', 'Bike'].includes(sport)) continue;
  const steps = convertSteps(xml);
  if (!steps.length) continue;
  const category = tagText(xml, 'category') || 'Uncategorised';
  const metrics = computeMetrics(steps);
  const uniqueId = tagText(xml, 'uniqueId');
  const legacy = Number(tagText(xml, 'legacyIdHash'));
  const id = Number.isFinite(legacy) && legacy > 0 ? legacy : hashId(uniqueId || name);
  const workout = {
    id,
    category,
    name: tagText(xml, 'name') || name.split('/').pop().replace(/\.xml$/, ''),
    description: tagText(xml, 'description'),
    author: tagText(xml, 'author') || 'Zwift',
    steps,
    ...metrics
  };
  workouts.push(workout);
  workoutByPath.set(name.replace(/^Workouts\//, ''), workout);
}

console.log('cycling workouts', workouts.length);

const categories = new Map();
for (const workout of workouts) {
  if (!categories.has(workout.category)) {
    categories.set(workout.category, {
      id: hashId(`zwift:${workout.category}`),
      name: workout.category,
      tagline: 'Zwift',
      description: 'Zwift workout library',
      color: '#f97316',
      workouts: []
    });
  }
  categories.get(workout.category).workouts.push(workout);
}

mkdirSync(OUT, { recursive: true });
const manifestCategories = [];
for (const category of categories.values()) {
  category.workouts.sort((a, b) => a.name.localeCompare(b.name, 'en'));
  for (const workout of category.workouts) {
    const dir = join(OUT, 'data', String(category.id));
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, `${workout.id}.json`), JSON.stringify({
      ID: workout.id,
      Name: workout.name,
      Description: workout.description,
      Time: workout.duration,
      TSS: Math.round(workout.tss),
      IF: Math.round(workout.np * 1000) / 1000,
      KJ: Math.round(workout.kj),
      FTPMode: 'E_NoFTP',
      WorkoutStepsArray: workout.steps
    }));
  }
  manifestCategories.push({
    id: category.id,
    name: category.name,
    tagline: category.tagline,
    description: category.description,
    color: category.color,
    workouts: category.workouts.map((workout) => slimWorkoutSummary({
      id: workout.id,
      categoryId: category.id,
      categoryName: category.name,
      name: workout.name,
      description: workout.description,
      author: workout.author,
      durationSec: workout.duration,
      tss: workout.tss,
      intensityFactor: workout.np,
      kj: workout.kj,
      stepCount: workout.steps.length,
      powerCurve: buildCurve(workout.steps),
      detailUrl: `/workouts/zwift/data/${category.id}/${workout.id}.json`
    }, 'zwift'))
  });
}

manifestCategories.sort((a, b) => a.name.localeCompare(b.name, 'en'));
writeFileSync(join(OUT, 'manifest.json'), JSON.stringify({
  source: 'zwift',
  extractedAt: new Date().toISOString(),
  categories: manifestCategories
}));
console.log('manifest', manifestCategories.length, 'categories,', workouts.length, 'workouts');

// ------------------------------------------------------------------ plans
const byId = new Map(workouts.map((workout) => [workout.id, workout]));
const plans = [];
for (const [name, data] of files) {
  if (!name.startsWith('TrainingPlans/') || !name.endsWith('.xml')) continue;
  const xml = data.toString('utf8');
  if (!/supports_sports="[^"]*CYCLING/.test(xml)) continue;
  const rawPlanName = attr(xml, 'name') || name.split('/').pop().replace(/\.xml$/, '');
  const planName = rawPlanName.replace(/^Wordmark_/, '').replace(/_/g, ' ').trim();
  const plan = {
    id: hashId(`zwift-plan:${name}`),
    name: planName,
    category: attr(xml, 'category') || 'Training plans',
    description: attr(xml, 'description') || attr(xml, 'overview') || '',
    workouts: []
  };
  const seen = new Set();
  let week = 0;
  for (const block of xml.matchAll(/<block\b([^>]*)>([\s\S]*?)<\/block>/g)) {
    week += 1;
    const weekName = attr(block[1], 'name') || `Week ${week}`;
    for (const activity of block[2].matchAll(/<activity\b([^>]*?)\/?>/g)) {
      const filename = attr(activity[1], 'workout_filename')?.replace(/^data\/Workouts\//, '');
      if (!filename) continue;
      const workout = workoutByPath.get(filename);
      if (!workout || seen.has(workout.id)) continue;
      seen.add(workout.id);
      plan.workouts.push({ categoryId: categories.get(workout.category).id, id: workout.id, week: weekName, day: null });
    }
  }
  if (plan.workouts.length >= 2) plans.push(plan);
}
plans.sort((a, b) => a.name.localeCompare(b.name, 'en'));
writeFileSync(join(OUT, 'plans.json'), JSON.stringify({ plans }));
console.log('plans', plans.length);
void byId;
