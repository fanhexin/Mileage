/**
 * Extracts the 顽鹿竞技 (OneLap) workout library through its authenticated API.
 *
 * The desktop client keeps no workout data on disk: the catalogue is fetched at
 * runtime from rfs-onelap.rfsvr.net. Run the client once, copy the session token
 * into scripts/.onelap/token.txt, then:
 *
 *   node scripts/extract-onelap.mjs
 *
 * Output: public/workouts/onelap/manifest.json + data/<catid>/<wid>.json
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname } from 'node:path';

const BASE = 'https://rfs-onelap.rfsvr.net/api';
const TOKEN_FILE = 'scripts/.onelap/token.txt';
const CACHE = 'scripts/.onelap/cache';
const OUT = 'public/workouts/onelap';

/**
 * Reads the session token for onelap.cn:
 * 1. scripts/.onelap/token.txt when present,
 * 2. otherwise the newest unexpired JWT in the client Player.log (start the
 *    client and open its training page once to refresh it).
 */
function resolveToken() {
  if (existsSync(TOKEN_FILE)) {
    const saved = readFileSync(TOKEN_FILE, 'utf8').trim();
    if (saved) return saved;
  }
  const localLow = `${process.env.USERPROFILE}/AppData/LocalLow`;
  const log = `${localLow}/Onelap/顽鹿竞技/Player.log`;
  if (!existsSync(log)) throw new Error(`No token: put one in ${TOKEN_FILE} or run the OneLap client once.`);
  const text = readFileSync(log, 'utf8');
  const tokens = [...new Set([...text.matchAll(/"token":"(eyJ[^"]+)"/g)].map((m) => m[1]))];
  const valid = tokens
    .map((token) => {
      try {
        const payload = JSON.parse(Buffer.from(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'));
        return { token, exp: Number(payload.exp) || 0 };
      } catch {
        return { token, exp: 0 };
      }
    })
    .filter((item) => item.exp * 1000 > Date.now())
    .sort((a, b) => a.exp - b.exp);
  if (!valid.length) throw new Error(`No valid session token in ${log}; log in with the client first.`);
  mkdirSync('scripts/.onelap', { recursive: true });
  writeFileSync(TOKEN_FILE, valid[valid.length - 1].token);
  return valid[valid.length - 1].token;
}

const token = resolveToken();
const headers = { Authorization: token, 'Content-Type': 'application/json' };

async function get(path, attempt = 0) {
  try {
    const res = await fetch(`${BASE}${path}`, { headers });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    if (json.code !== 200) throw new Error(`API ${json.code} ${json.error}`);
    return json.data;
  } catch (error) {
    if (attempt >= 3) throw error;
    await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
    return get(path, attempt + 1);
  }
}

function cachedJson(file, loader) {
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'));
  return null;
}

async function runPool(items, limit, task) {
  let index = 0;
  const workers = Array.from({ length: limit }, async () => {
    while (index < items.length) {
      const current = items[index];
      index += 1;
      await task(current);
    }
  });
  await Promise.all(workers);
}

/** Expand `{ repeat: n, steps: [...] }` blocks into flat leaf steps. */
function flattenSteps(steps) {
  const out = [];
  for (const step of steps ?? []) {
    if (step.repeat && Array.isArray(step.steps)) {
      for (let i = 0; i < step.repeat; i += 1) out.push(...flattenSteps(step.steps));
      continue;
    }
    if (Array.isArray(step.steps) && step.steps.length) {
      out.push(...flattenSteps(step.steps));
      continue;
    }
    out.push(step);
  }
  return out;
}

function stepPct(step) {
  const target = (step.target ?? []).find((t) => t.type === 4 && t.unit === '%');
  return target ? Number(target.value) : 0;
}

function stepRpm(step) {
  const target = (step.target ?? []).find((t) => t.type === 3 && t.unit === 'rpm');
  const value = target ? Number(target.value) : 0;
  return Number.isFinite(value) && value > 0 ? Math.round(value) : 0;
}

function stepSeconds(step) {
  const duration = step.duration ?? {};
  const value = Number(duration.value);
  if (!Number.isFinite(value) || value <= 0) return 0;
  if (duration.unit === 's') return Math.round(value);
  if (duration.unit === 'min') return Math.round(value * 60);
  return Math.round(value);
}

function classifyStep(pct, index, total) {
  if (index === 0 && pct <= 75) return 'E_WarmUp';
  if (index === total - 1 && pct <= 72) return 'E_Cooldown';
  if (pct <= 55) return 'E_Recovery';
  if (pct >= 100) return 'E_Interval';
  return 'E_Normal';
}

function buildCurve(steps) {
  const curve = [];
  let t = 0;
  for (const step of steps) {
    const pct = step.pct;
    curve.push([t, pct]);
    t += step.time;
    curve.push([t, pct]);
  }
  return curve;
}

async function main() {
  mkdirSync(CACHE, { recursive: true });

  const catalog0 = cachedJson(`${CACHE}/catalog0.json`) ?? (await get('/v2/match/workout/catalog?type=0'));
  writeFileSync(`${CACHE}/catalog0.json`, JSON.stringify(catalog0));
  const catalog1 = cachedJson(`${CACHE}/catalog1.json`) ?? (await get('/v2/match/workout/catalog?type=1'));
  writeFileSync(`${CACHE}/catalog1.json`, JSON.stringify(catalog1));

  const categories = [];
  for (const [key, value] of Object.entries(catalog0)) {
    categories.push({ catid: Number(value.catid), name: value.name, intro: value.intro, kind: 'bike', classes: value.content });
  }
  for (const value of catalog1) {
    categories.push({ catid: Number(value.catid), name: value.name, intro: value.intro, kind: 'video', classes: value.content });
  }

  // class detail cache
  const classIds = categories.flatMap((c) => c.classes.map((cls) => cls.classid));
  await runPool([...new Set(classIds)], 6, async (classid) => {
    const file = `${CACHE}/class-${classid}.json`;
    if (existsSync(file)) return;
    const data = await get(`/v2/match/workout/class/${classid}`);
    writeFileSync(file, JSON.stringify(data));
  });

  // workout -> category/class mapping (first class wins)
  const workoutMeta = new Map();
  for (const category of categories) {
    for (const cls of category.classes) {
      const detail = JSON.parse(readFileSync(`${CACHE}/class-${cls.classid}.json`, 'utf8'));
      for (const week of detail.content ?? []) {
        for (const workout of week.workouts ?? []) {
          if (!workoutMeta.has(workout.wid)) {
            workoutMeta.set(workout.wid, {
              wid: workout.wid,
              name: workout.name,
              intro: workout.intro || detail.intro || '',
              thumb: workout.thumb,
              durationSec: workout.time,
              tss: Math.round(Number(workout.TSS) || 0),
              intensityFactor: workout.IF,
              category: { catid: category.catid, name: category.name, kind: category.kind },
              className: detail.classname,
              classId: detail.classid,
              week: week.name,
              publisher: detail.publisher
            });
          }
        }
      }
    }
  }

  const wids = [...workoutMeta.keys()];
  console.log('workouts', wids.length);

  let fetched = 0;
  await runPool(wids, 6, async (wid) => {
    const file = `${CACHE}/workout-${wid}.json`;
    if (!existsSync(file)) {
      const data = await get(`/v2/match/workout/${wid}`);
      writeFileSync(file, JSON.stringify(data));
    }
    fetched += 1;
    if (fetched % 100 === 0) console.log('workouts fetched', fetched, '/', wids.length);
  });

  // build output
  mkdirSync(OUT, { recursive: true });
  const byCategory = new Map();
  for (const category of categories) {
    byCategory.set(category.catid, { id: category.catid, name: category.name, tagline: category.intro || '顽鹿竞技', description: category.intro || '', color: '#0ea5e9', workouts: [] });
  }

  const favoritesI18n = new Map();
  for (const wid of wids) {
    const meta = workoutMeta.get(wid);
    const detail = JSON.parse(readFileSync(`${CACHE}/workout-${wid}.json`, 'utf8'));
    const flat = flattenSteps(detail.steps).map((step) => ({ step, pct: stepPct(step), rpm: stepRpm(step), time: stepSeconds(step) }))
      .filter((s) => s.time > 0);
    if (!flat.length) continue;

    const total = flat.length;
    let t = 0;
    const steps = flat.map((entry, index) => {
      const step = {
        ID: index + 1,
        Pace: 0,
        IntervalId: 0,
        WorkoutMessage: [],
        Rpm: entry.rpm,
        StepType: classifyStep(entry.pct, index, total),
        Power: entry.pct / 100,
        StartPower: 0,
        EndPower: 0,
        Time: entry.time,
        IsManualGrade: false,
        ManualGradeValue: 0,
        ShowAveragePower: false,
        FlatRoad: 0
      };
      t += entry.time;
      return step;
    });

    const durationSec = detail.duration || t;
    const converted = {
      ID: wid,
      Name: meta.name,
      Description: meta.intro,
      Time: durationSec,
      TSS: Math.round(detail.TSS ?? meta.tss ?? 0),
      IF: detail.IF ?? meta.intensityFactor ?? 0,
      KJ: Math.round(durationSec * (detail.IF ?? 0.7) * 0.28),
      FTPMode: 'E_NoFTP',
      WorkoutStepsArray: steps
    };

    const kj = Math.round(durationSec * (detail.IF ?? 0.7) * 0.28);
    const dir = `${OUT}/data/${meta.category.catid}`;
    mkdirSync(dir, { recursive: true });
    writeFileSync(`${dir}/${wid}.json`, JSON.stringify(converted));

    const bucket = byCategory.get(meta.category.catid);
    if (!bucket) continue;
    bucket.workouts.push({
      id: wid,
      categoryId: meta.category.catid,
      categoryName: meta.category.name,
      name: meta.name,
      description: meta.intro,
      author: detail.creater || meta.publisher || '顽鹿竞技',
      className: meta.className,
      durationSec,
      tss: converted.TSS,
      intensityFactor: converted.IF,
      kj,
      stressPoint: 0,
      mode: 'E_Ride',
      environment: 'E_Outside',
      ergMode: 'E_ON',
      displayType: 'E_byWatts',
      stepCount: steps.length,
      tts: [],
      powerCurve: buildCurve(flat),
      detailUrl: `/workouts/onelap/data/${meta.category.catid}/${wid}.json`,
      source: 'onelap'
    });
  }

  const categoriesOut = [...byCategory.values()]
    .map((c) => ({ ...c, workouts: c.workouts.sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans-CN')) }))
    .filter((c) => c.workouts.length);

  const manifest = { source: 'onelap', extractedAt: new Date().toISOString(), categories: categoriesOut };
  writeFileSync(`${OUT}/manifest.json`, JSON.stringify(manifest));
  const count = categoriesOut.reduce((n, c) => n + c.workouts.length, 0);
  console.log('done', { categories: categoriesOut.length, workouts: count });
  void dirname;
  void favoritesI18n;
}

await main();
