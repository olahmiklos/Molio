import { execSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { manifestTransform } from './scripts/pwa-manifest.mjs'

// a ténylegesen fordított kód azonosítója: commit, ág és a build ideje (a verziójelzés ebből készül, nem kézzel írt szöveg)
const sh = (c: string) => { try { return execSync(c, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() } catch { return '' } }
const BUILD = {
  commit: process.env.WORKERS_CI_COMMIT_SHA || process.env.CF_PAGES_COMMIT_SHA || process.env.GITHUB_SHA || sh('git rev-parse HEAD'),
  branch: process.env.WORKERS_CI_BRANCH || process.env.CF_PAGES_BRANCH || process.env.GITHUB_REF_NAME || sh('git rev-parse --abbrev-ref HEAD'),
  builtAt: new Date().toISOString(),
}
/** v2.4 12. pont A): a fejlesztői eszközök (Fejlesztői részletek, Diktálás-labor, Látogatások) csak a nem-main buildbe kerülnek – a main buildből a kódjuk kimarad */
const DEV_TOOLS = BUILD.branch !== 'main'
/** csak a teszt / fejlesztői buildben létező oldalak (a main buildben az útvonaluk sem jön létre) */
const DEV_PAGES = ['/latogatasok']

// Molio – Nuxt 3 PWA
// A nyilvános demó statikus oldalként készül (`npm run generate` → .output/public), szerver és adatbázis nélkül:
// az adatok a böngésző tárolójában (IndexedDB) vannak. A végleges rendszer a Nitro szerverrel és PostgreSQL-lel fut.
export default defineNuxtConfig({
  compatibilityDate: '2025-01-01',
  future: { compatibilityVersion: 4 },
  devtools: { enabled: false },
  ssr: false,
  // v2.5 1. pont (B-008): a Nuxt beépített elavult-build figyelője minden ágon ki van kapcsolva (különben óránként lekéri a
  // /_nuxt/builds/latest.json fájlt, és eltérésnél a chunk-reload bővítmény a következő oldalváltáskor csendben újratölt).
  // A frissítést egyedül a service worker / PWA észleli; hiányzó programfájlnál sincs csendes újratöltés ('manual': az
  // app:chunkError eseményt a layout kezeli, a felugró ablakkal).
  experimental: { checkOutdatedBuildInterval: false, emitRouteChunkError: 'manual' },
  modules: ['@pinia/nuxt', '@vite-pwa/nuxt'],
  vite: { define: { __MOLIO_BUILD__: JSON.stringify(BUILD), __MOLIO_DEV__: JSON.stringify(DEV_TOOLS) } },
  css: [
    '@fontsource/raleway/400.css',
    '@fontsource/raleway/500.css',
    '@fontsource/raleway/600.css',
    '@fontsource/raleway/700.css',
    '@fontsource/raleway/800.css',
    '~/assets/css/main.css',
  ],
  router: {
    // hash alapú útvonalak: bármely statikus tárhelyen (Cloudflare Pages) újratöltéskor is működik
    options: { hashMode: true },
  },
  app: {
    head: {
      title: 'Molio',
      htmlAttrs: { lang: 'hu' },
      meta: [
        { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
        { name: 'description', content: 'Molio – fogorvosi rendelőkezelő program (bemutató verzió)' },
        { name: 'theme-color', content: '#3fa463' },
        { name: 'apple-mobile-web-app-capable', content: 'yes' },
        { name: 'mobile-web-app-capable', content: 'yes' },
        { name: 'apple-mobile-web-app-status-bar-style', content: 'default' },
        { name: 'apple-mobile-web-app-title', content: 'Molio' },
      ],
      link: [
        { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
        { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
      ],
    },
  },
  runtimeConfig: {
    public: {
      appName: 'Molio',
      // 'browser' = nyilvános demó (IndexedDB), 'api' = végleges rendszer (Nitro REST + PostgreSQL)
      dataSource: 'browser',
    },
  },
  hooks: {
    // v2.4 20. pont: a „Látogatások” nézet a main buildben nem létezik (az oldal komponense sem kerül a csomagba)
    'pages:extend': (pages) => {
      if (DEV_TOOLS) return
      for (let i = pages.length - 1; i >= 0; i--) if (DEV_PAGES.includes(pages[i]!.path)) pages.splice(i, 1)
    },
    // a felhasználói kézikönyv PDF minden buildnél újra elkészül a docs/kezikonyv.md-ből (spec v2.0, 2.10)
    // v2.19a (B-091): a kiszolgált build azonosítója a /version.json-ba (nincs a precache-ben; a régi, nyitott oldal ebből látja az új kiadást)
    'nitro:build:public-assets': (nitro) => {
      writeFileSync(join(nitro.options.output.publicDir, 'version.json'), JSON.stringify({ commit: BUILD.commit, branch: BUILD.branch, builtAt: BUILD.builtAt }))
    },
    'build:before': async () => {
      const { buildManual } = await import('./scripts/build-manual.mjs')
      await buildManual()
    },
  },
  nitro: {
    // statikus kimenet (Cloudflare buildkörnyezetben is): ne szerver-függvényt építsen
    preset: 'static',
    prerender: { routes: ['/'] },
  },
  pwa: {
    registerType: 'prompt',
    manifest: {
      name: 'Molio – fogorvosi rendelőkezelő',
      short_name: 'Molio',
      description: 'Fogorvosi rendelőkezelő program diktálással (bemutató verzió)',
      lang: 'hu',
      theme_color: '#3fa463',
      background_color: '#f4f6f7',
      display: 'standalone',
      orientation: 'any',
      start_url: '/',
      scope: '/',
      icons: [
        { src: '/pwa-192.png', sizes: '192x192', type: 'image/png' },
        { src: '/pwa-512.png', sizes: '512x512', type: 'image/png' },
        { src: '/pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    },
    generateSW: {
      navigateFallback: '/',
      // B-086: a karton-PDF betűfájljai (fonts/raleway/*.ttf) is – a PDF offline is elkészül
      globPatterns: ['**/*.{js,css,html,png,svg,ico,woff,woff2,ttf}'],
      cleanupOutdatedCaches: true,
      // a Worker API-végpontjait (diktálás) a service worker nem írhatja felül az oldal-fallbackkel
      navigateFallbackDenylist: [/^\/api\//],
      // v2.5 1. pont (B-008): a /_nuxt/builds/latest.json nem kerülhet a precache-be (a Worker 404-et ad rá → a service worker
      // „bad-precaching-response” hibával nem települne); a build után a scripts/check-sw.mjs ellenőrzi
      manifestTransforms: [manifestTransform('/')],
    },
    // teszt ágon 5 percenként, a main ágon 4 óránként (spec v2.3, 6. pont) és az alkalmazás előtérbe kerülésekor új verziót keres
    client: { installPrompt: false, periodicSyncForUpdates: BUILD.branch === 'main' ? 14400 : 300 },
    devOptions: { enabled: false },
  },
})
