import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

// a store-tesztekhez: a Nuxt „~” álnév az app/ mappára mutat
// v2.19b: a teljes lefedettségi listát (86 sor) a teljes láncon futtató tesztek párhuzamos futásnál átléphetik az 5 mp-es alapkorlátot
export default defineConfig({ resolve: { alias: { '~': fileURLToPath(new URL('./app', import.meta.url)) } }, test: { testTimeout: 30000 } })
