/**
 * Generates Chinese translations for the MyWhoosh course manifest.
 *
 * - Source: public/workouts/manifest.json (English names / descriptions / categories)
 * - Output: public/workouts/i18n/zh.json
 * - Cache:  scripts/.workout-zh-cache.json (resumable, git-ignored)
 *
 * Uses the public Google Translate endpoint (same one the web UI uses) with a
 * small concurrency limit. Run with: NODE_USE_ENV_PROXY=1 node scripts/translate-workouts.mjs
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const manifestPath = resolve(root, 'public/workouts/manifest.json');
const outPath = resolve(root, 'public/workouts/i18n/zh.json');
const cachePath = resolve(root, 'scripts/.workout-zh-cache.json');

const CONCURRENCY = Number(process.env.TRANSLATE_CONCURRENCY ?? 6);
const RETRIES = 4;

const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
const cache = existsSync(cachePath) ? JSON.parse(readFileSync(cachePath, 'utf8')) : {};

const pending = new Map(); // text -> true
const add = (text) => {
  const value = (text ?? '').trim();
  if (!value) return;
  if (!(value in cache)) pending.set(value, true);
};

for (const category of manifest.categories) {
  add(category.name);
  add(category.tagline);
  for (const workout of category.workouts) {
    add(workout.name);
    add(workout.description);
  }
}

console.log(`need to translate: ${pending.size} strings (cached: ${Object.keys(cache).length})`);

function persistCache() {
  writeFileSync(cachePath, JSON.stringify(cache), 'utf8');
}

async function translateOnce(text) {
  const url =
    'https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=zh-CN&dt=t&q=' +
    encodeURIComponent(text);
  const response = await fetch(url, { signal: AbortSignal.timeout(20000) });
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
      await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
    }
  }
  throw lastError;
}

const queue = [...pending.keys()];
let done = 0;
let failed = 0;

async function worker() {
  for (;;) {
    const text = queue.shift();
    if (!text) return;
    try {
      cache[text] = await translate(text);
      done += 1;
      if (done % 25 === 0) {
        persistCache();
        console.log(`translated ${done}/${pending.size}`);
      }
    } catch (error) {
      failed += 1;
      console.warn('failed:', text.slice(0, 40), String(error));
    }
    await new Promise((r) => setTimeout(r, 120));
  }
}

await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
persistCache();
console.log(`done: ${done}, failed: ${failed}`);

const tr = (text) => cache[(text ?? '').trim()] ?? text ?? '';

const result = {
  generatedAt: new Date().toISOString(),
  categories: {},
  workouts: {}
};

for (const category of manifest.categories) {
  result.categories[category.id] = {
    name: tr(category.name),
    tagline: tr(category.tagline)
  };
  for (const workout of category.workouts) {
    result.workouts[`${workout.categoryId}:${workout.id}`] = {
      name: tr(workout.name),
      description: tr(workout.description)
    };
  }
}

mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, JSON.stringify(result), 'utf8');
console.log('wrote', outPath);
