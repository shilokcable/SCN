import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, type Plugin} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

function clientManifestPlugin(): Plugin {
  return {
    name: 'client-manifest-fix',
    enforce: 'post',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const urlPath = (req.url || '').split('?')[0];
        if (urlPath === '/client') {
          res.writeHead(302, {Location: '/client/'});
          res.end();
          return;
        }
        if (urlPath === '/dev-sw.js') {
          res.writeHead(200, {'Content-Type': 'application/javascript; charset=utf-8'});
          res.end(
            `self.addEventListener('install',()=>self.skipWaiting());self.addEventListener('activate',()=>{self.registration.unregister().catch(()=>{});});`
          );
          return;
        }
        if (urlPath.startsWith('/dev-dist/')) {
          const targetFile = path.resolve(__dirname, '.' + urlPath);
          if (!fs.existsSync(targetFile)) {
            res.writeHead(200, {'Content-Type': 'application/javascript; charset=utf-8'});
            res.end('// dev-dist asset not active in dev mode\n');
            return;
          }
        }
        next();
      });
    },
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        const isClientPage =
          ctx.filename?.replace(/\\/g, '/').endsWith('/client/index.html') ||
          ctx.path?.startsWith('/client');
        if (!isClientPage) return html;
        const stripped = html.replace(/<link[^>]*rel=["']manifest["'][^>]*>\s*/gi, '');
        return stripped.replace(
          '</head>',
          '    <link rel="manifest" href="/client-manifest.webmanifest" />\n  </head>'
        );
      },
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'icon.svg',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
          'client-icon.svg',
          'client-apple-touch-icon.png',
          'client-pwa-192x192.png',
          'client-pwa-512x512.png',
          'client-pwa-maskable-512x512.png',
          'client-manifest.webmanifest',
        ],
        manifest: {
          id: '/',
          name: 'SCN - Shilok Cable Network',
          short_name: 'SCN Manager',
          description:
            'WiFi (ইন্টারনেট) ও Dish (কেবল টিভি) বিলিং, কালেকশন, টেকনিশিয়ান সাপোর্ট ও অ্যাডমিন Android App।',
          theme_color: '#092b6b',
          background_color: '#061e4d',
          display: 'standalone',
          orientation: 'portrait-primary',
          scope: '/',
          start_url: '/',
          categories: ['business', 'finance', 'utilities'],
          icons: [
            {
              src: 'pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: 'pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: 'pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          skipWaiting: true,
          clientsClaim: true,
          cleanupOutdatedCaches: true,
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2,webmanifest}'],
          navigateFallbackDenylist: [/^\/client/, /^\/api/, /^\/ws/],
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 20,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
          type: 'module',
        },
      }),
      clientManifestPlugin(),
    ],
    build: {
      rollupOptions: {
        input: {
          main: path.resolve(__dirname, 'index.html'),
          client: path.resolve(__dirname, 'client/index.html'),
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
