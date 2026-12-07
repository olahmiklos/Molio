import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

// a store-tesztekhez: a Nuxt „~” álnév az app/ mappára mutat
export default defineConfig({ resolve: { alias: { '~': fileURLToPath(new URL('./app', import.meta.url)) } } })
