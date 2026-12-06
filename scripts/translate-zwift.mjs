/**
 * Builds public/workouts/i18n/zwift.json: Simplified Chinese names for Zwift
 * categories, workouts and training plans.
 *
 * Uses the public Google Translate endpoint (same as translate-workouts.mjs) and
 * a resumable cache. Run: node scripts/translate-zwift.mjs
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(readFileSync(resolve(root, 'public/workouts/zwift/manifest.json'), 'utf8'));
const plans = JSON.parse(readFileSync(resolve(root, 'public/workouts/zwift/plans.json'), 'utf8')).plans;
const outPath = resolve(root, 'public/workouts/i18n/zwift.json');
const cachePath = resolve(root, 'scripts/.zwift-zh-cache.json');

const CONCURRENCY = Number(process.env.TRANSLATE_CONCURRENCY ?? 4);
const RETRIES = 5;
const cache = existsSync(cachePath) ? JSON.parse(readFileSync(cachePath, 'utf8')) : {};

const pending = new Set();
const add = (text) => {
  const value = (text ?? '').trim();
  if (value && !(value in cache)) pending.add(value);
};
for (const category of manifest.categories) add(category.name);
for (const category of manifest.categories) {
  for (const workout of category.workouts) {
    add(workout.name);
    add(workout.description);
  }
}
for (const plan of plans) {
  add(plan.name);
  add(plan.description);
}

console.log(`need to translate: ${pending.size} strings (cached: ${Object.keys(cache).length})`);
const persist = () => writeFileSync(cachePath, JSON.stringify(cache), 'utf8');

async function translateOnce(text) {
  const url =
    'https://translate.googleapis.com/translate_a/single?client=at&sl=en&tl=zh-CN&dt=t&q=' +
    encodeURIComponent(text);
  const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const data = await response.json();
  const parts = Array.isArray(data?.[0]) ? data[0] : [];
  const translated = parts.map((part) => part?.[0] ?? '').join('');
  if (!translated.trim()) throw new Error('empty translation');
  return translated;
}

async function translate(text) {
  let lastError;
  for (let attempt = 0; attempt < RETRIES; attempt += 1) {
    try {
      return await translateOnce(text);
    } catch (error) {
      lastError = error;
      await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
    }
  }
  throw lastError;
}

const queue = [...pending];
let done = 0;
let failed = 0;
let cursor = 0;

async function worker() {
  for (;;) {
    const index = cursor++;
    if (index >= queue.length) return;
    const text = queue[index];
    try {
      cache[text] = await translate(text);
      done += 1;
      if (done % 50 === 0) {
        persist();
        console.log(`translated ${done}/${queue.length}`);
      }
    } catch (error) {
      failed += 1;
      console.warn('failed:', text.slice(0, 40), String(error));
    }
    await new Promise((r) => setTimeout(r, 150));
  }
}

await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
persist();
console.log(`done: ${done}, failed: ${failed}`);

const tr = (text) => cache[(text ?? '').trim()] ?? text ?? '';

// Machine translation mangles a few programme names; keep curated ones.
const NAME_OVERRIDES = {
  'Build Me Up': '塑造自我',
  'Build Me Up Lite': '轻量塑造',
  'Baby On Board': '产后回归',
  'Zwift Racing': 'Zwift 竞速',
  'Active Offseason': '休赛期保持',
  'Back to Fitness': '重回状态',
  'BacktoFitness Cycling': '重回状态 · 骑行',
  Fondo: '长距离骑游',
  '2020 Rapha Festive 500': '2020 Rapha 圣诞 500',
  'Dirt Destroyer': '土路征服者',
  'Crit Crusher': '绕圈终结者',
  'CRIT Crusher': '绕圈终结者',
  'Pebble Pounder': '碎石征服者',
  'Gravel Grinder': '砾石挑战',
  'Singletrack Slayer': '林道征服者',
  'Multisport Mixer': '多项运动混合',
  'TT Tune-Up': 'TT 调校',
  'TT Tune Up': 'TT 调校',
  'Fast Track Fitness': '快速进阶',
  'Fitness Jumpstart': '健身启动',
  'Workout of the Week': '每周课程',
  '30 minutes to burn': '30 分钟燃脂',
  '30-60 minutes to burn': '30–60 分钟燃脂',
  '60-90 minutes to burn': '60–90 分钟燃脂',
  '90+ minutes to burn': '90 分钟以上燃脂',
  'Zwift Special Access: Coast Ride': 'Zwift 限定：海岸骑行'
};
const trName = (text) => NAME_OVERRIDES[(text ?? '').trim()] ?? tr(text);
const result = {
  generatedAt: new Date().toISOString(),
  categories: {},
  workouts: {},
  plans: {}
};
for (const category of manifest.categories) {
  result.categories[String(category.id)] = { name: trName(category.name) };
  for (const workout of category.workouts) {
    result.workouts[`${category.id}:${workout.id}`] = {
      name: trName(workout.name),
      description: tr(workout.description)
    };
  }
}
for (const plan of plans) {
  result.plans[String(plan.id)] = { name: trName(plan.name), description: tr(plan.description) };
}
writeFileSync(outPath, JSON.stringify(result));
console.log('wrote', outPath, JSON.stringify(result).length, 'bytes');
