/**
 * Builds public/workouts/index.json: the tiny payload the course sidebar needs
 * (sources, categories, counts, localized names). Cards still come from the
 * per-source manifests, which are fetched when a category is opened.
 */
import { readFileSync, writeFileSync } from 'node:fs';

let plans = { sources: {} };
try {
  plans = JSON.parse(readFileSync('public/workouts/plans.json', 'utf8'));
} catch {
  // Plans are optional; the sidebar then hides the plan level.
}

const sources = [
  { id: 'zwift', name: 'Zwift', manifestUrl: '/workouts/zwift/manifest.json' },
  { id: 'mywhoosh', name: 'MyWhoosh', manifestUrl: '/workouts/manifest.json' },
  { id: 'onelap', name: '顽鹿竞技', manifestUrl: '/workouts/onelap/manifest.json' }
];

let zh = { categories: {} };
try {
  zh = JSON.parse(readFileSync('public/workouts/i18n/zh.json', 'utf8'));
} catch {
  // English-only installations can skip the overlay.
}

let zwiftZh = { categories: {}, plans: {} };
try {
  zwiftZh = JSON.parse(readFileSync('public/workouts/i18n/zwift.json', 'utf8'));
} catch {
  // Translations are optional; the UI falls back to English names.
}

const out = {
  sources: sources.map((source) => {
    const manifest = JSON.parse(readFileSync(`public${source.manifestUrl}`, 'utf8'));
    return {
      ...source,
      plans: (plans.sources?.[source.id] ?? []).map((plan) => ({
        id: plan.id,
        name: plan.name,
        nameZh: source.id === 'zwift' ? (zwiftZh.plans?.[String(plan.id)]?.name ?? plan.name) : undefined,
        count: plan.workouts.length
      })),
      categories: manifest.categories.map((category) => ({
        id: category.id,
        name: category.name,
        nameZh: source.id === 'zwift'
          ? (zwiftZh.categories?.[String(category.id)]?.name ?? category.name)
          : (zh.categories?.[`${source.id}:${category.id}`]?.name ?? zh.categories?.[String(category.id)]?.name ?? category.name),
        count: category.workouts.length
      }))
    };
  })
};

writeFileSync('public/workouts/index.json', JSON.stringify(out));
const size = readFileSync('public/workouts/index.json').length;
console.log('index.json', size, 'bytes,', out.sources.map((s) => `${s.id}:${s.categories.length} categories`).join(' '));
