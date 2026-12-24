import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

/**
 * GitHub Pages serves project sites from https://<user>.github.io/<repo>/,
 * so every asset URL needs that prefix. `BASE_PATH` overrides it explicitly,
 * otherwise the repository name reported by Actions is used.
 */
function resolveBase(): string {
  if (process.env.BASE_PATH) {
    const base = process.env.BASE_PATH;
    return base.endsWith('/') ? base : `${base}/`;
  }
  const repo = process.env.GITHUB_REPOSITORY?.split('/')[1];
  return repo ? `/${repo}/` : '/';
}

export default defineConfig(() => {
  const base = resolveBase();
  const buildTime = new Date().toISOString();
  const version = process.env.GITHUB_SHA?.slice(0, 7) ?? buildTime.slice(0, 19).replace('T', ' ');
  const metadata = JSON.stringify({ version, buildTime });

  return {
    base,
    plugins: [
      {
        name: 'mileage-version',
        generateBundle() {
          this.emitFile({ type: 'asset', fileName: 'version.json', source: metadata });
        },
        configureServer(server) {
          server.middlewares.use((req, res, next) => {
            if (req.url?.split('?')[0] !== base + 'version.json') return next();
            res.setHeader('Content-Type', 'application/json');
            res.end(metadata);
          });
        }
      },
      react(),
      tailwindcss(),
      VitePWA({
        base,
        // Prompt before reloading: auto-reloading mid-workout would lose the ride.
        registerType: 'prompt',
        includeAssets: ['icons/favicon-32x32.png', 'icons/favicon-16x16.png', 'icons/apple-touch-icon.png'],
        manifest: {
          id: './',
          name: 'Mileage · 骑行台训练',
          short_name: 'Mileage',
          description: '通过 Web Bluetooth 连接骑行台与心率带，按 MyWhoosh / 顽鹿竞技课程用 ERG 模式训练',
          lang: 'zh-CN',
          start_url: './',
          scope: './',
          display: 'standalone',
          background_color: '#09090b',
          theme_color: '#09090b',
          orientation: 'any',
          icons: [
            { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
            { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
            { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
          ]
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
          cleanupOutdatedCaches: true,
          // Navigations go to the network first so a new deploy is picked up
          // immediately; the cached shell is only used when offline.
          navigateFallback: null,
          runtimeCaching: [
            {
              urlPattern: ({ request }) => request.mode === 'navigate',
              handler: 'NetworkFirst',
              options: {
                cacheName: 'pages',
                networkTimeoutSeconds: 4,
                expiration: { maxEntries: 10 },
                cacheableResponse: { statuses: [200] }
              }
            },
            {
              urlPattern: /\/workouts\/.*\.json$/,
              handler: 'NetworkFirst',
              options: {
                cacheName: 'workouts',
                networkTimeoutSeconds: 4,
                expiration: { maxEntries: 3000, maxAgeSeconds: 60 * 60 * 24 * 14 },
                cacheableResponse: { statuses: [0, 200] }
              }
            }
          ]
        }
      })
    ],
    define: {
      __BUILD_ID__: JSON.stringify(version)
    },
    resolve: {
      alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) }
    },
    server: { port: 5173, host: true }
  };
});
