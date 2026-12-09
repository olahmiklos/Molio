// B-053 – gyorsút, regressziós teszt: a felületen nincs kézzel beírt („Demó vX.Y”) verziószám, minden felirat a meta.ts-ből jön.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { DEMO_LABEL, RELEASE_SHORT, VERSION_BADGE, VERSION_LINE } from '../app/utils/meta'

const ROOT = join(__dirname, '..', 'app')
function vueFiles(dir: string): string[] {
  return readdirSync(dir).flatMap(f => { const p = join(dir, f); return statSync(p).isDirectory() ? vueFiles(p) : p.endsWith('.vue') ? [p] : [] })
}
/** a .vue fájl szövege a megjegyzések nélkül (HTML- és JS-megjegyzések) */
const stripComments = (s: string) => s.replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1')

describe('B-053: a „Demó vX.Y” felirat egyetlen verzióforrásból', () => {
  it('a meta.ts jelölése a lábléccel és az exporttal azonos forrásból', () => {
    expect(DEMO_LABEL).toBe(`Demó ${RELEASE_SHORT}`)
    expect(VERSION_LINE.startsWith(DEMO_LABEL)).toBe(true)
    expect(VERSION_BADGE.startsWith(DEMO_LABEL)).toBe(true)
  })
  it('nincs a meta.ts-től eltérő, kézzel írt „Demó vX.Y” szöveg a .vue fájlokban', () => {
    const bad: string[] = []
    vueFiles(ROOT).forEach(f => {
      const src = stripComments(readFileSync(f, 'utf8'))
      for (const m of src.matchAll(/[Dd]emó\s+v\d+(?:\.\d+)*[a-z]?/g)) bad.push(`${f.replace(ROOT, 'app')}: ${m[0]}`)
    })
    expect(bad).toEqual([])
  })
  it('a két korábban kézzel írt felirat a DEMO_LABEL-t használja', () => {
    expect(readFileSync(join(ROOT, 'pages', 'kezeles.vue'), 'utf8')).toContain('{{ DEMO_LABEL }} (teszt)')
    expect(readFileSync(join(ROOT, 'components', 'dict', 'DictSettings.vue'), 'utf8')).toContain('{{ DEMO_LABEL }} – bemutató')
  })
})
