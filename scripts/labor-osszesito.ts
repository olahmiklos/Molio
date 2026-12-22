// @ts-nocheck – Node-szkript (vite-node): a Diktálás-labor összesítője AI nélkül – a lefedettségi lista (LF) és a generált FEJLESZTÉSI mondatkészlet (v2.26 7. pont)
// Futtatás: npx vite-node --config vitest.config.ts scripts/labor-osszesito.ts [--ment=fájl.json]   (a vizsgakészletet nem érinti)
import { writeFileSync } from 'node:fs'
import { defaultItems, defaultTypes } from '../app/utils/defaults'
import { DEFAULT_STATUS_DICT } from '../app/utils/parser'
import { buildVocab } from '../app/utils/dict/vocab'
import { coverage, coverageHeadline, lfFacts, lfVerdict, LF_ROWS } from '../app/utils/lfSet'
import { devSentences } from '../app/utils/gen/set'
const items = defaultItems(), types = defaultTypes()
const ctx = { items, types, statusDict: DEFAULT_STATUS_DICT, vocab: buildVocab({ items, types, statusDict: DEFAULT_STATUS_DICT }) }
const run = (rows: { id: string; cat: string; round?: string; text: string; facts: any; absent?: any }[]) => {
  const v = rows.map(r => ({ id: r.id, cat: r.cat, round: r.round || '–', ...lfVerdict(r.facts, lfFacts(r.text, ctx), r.absent || {}) }))
  const c = coverage(v)
  return { headline: coverageHeadline(c.all), all: c.all, rows: Object.fromEntries(v.map(x => [x.id, x.verdict])) }
}
const out = { lf: run(LF_ROWS), gen: run(devSentences()) }
console.log('LF:', out.lf.headline, JSON.stringify(out.lf.all))
console.log('Generált (fejl.):', out.gen.headline, JSON.stringify(out.gen.all))
const m = process.argv.find(a => a.startsWith('--ment='))
if (m) writeFileSync(m.slice(7), JSON.stringify(out, null, 1))
