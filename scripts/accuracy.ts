// @ts-nocheck – Node-szkript (vite-node), a típusellenőrzés a felületi kódra vonatkozik
// Pontosságmérés kiadás előtt (spec v2.3, 16. pont): lefuttatja a tesztkészletet a teljes értelmezési láncon, kategóriánként összeveti az elvárt értelmezéssel,
// az előző kiadás eredményével (app/data/accuracy-baseline.json) is. Kimenet: app/data/accuracy.json és konzol; kilép 2-vel, ha valamelyik kategória 2 pontnál többet romlott.
// v2.19b (gyűjtő v2.19 10. pont): + „életszerű” csoport (a lefedettségi lista LF-053–079 sorai, a kezelés teljes láncán: tagadás, felsorolás, távirati diktálás,
// eltávolítás-igék, jövő idő, töltelékszavak, felismerő-torzítás), és a téves adat (keletkezett, de nem elvárt tétel / anyag / állapot) külön kategóriaként –
// ha a téves adatok száma nő, a kiadás ugyanúgy megáll (kilépés 2-vel), mint a romlásnál.
// Futtatás: npx vite-node scripts/accuracy.ts [--baseline]   (a --baseline az eredményt az előző kiadás alapjaként menti)
import { writeFileSync, readFileSync, existsSync, mkdirSync } from 'node:fs'
import { analyze } from '../app/utils/parser'
import { DEFAULT_STATUS_DICT } from '../app/utils/parser'
import { defaultItems, defaultTypes } from '../app/utils/defaults'
import { preprocess } from '../app/utils/dict/pipeline'
import { buildVocab } from '../app/utils/dict/vocab'
import { lfFacts, lfVerdict } from '../app/utils/lfSet'
import { buildLifeSet, buildSet } from '../tests/accuracy/set'

const items = defaultItems(), types = defaultTypes()
const vocab = buildVocab({ items, types, statusDict: DEFAULT_STATUS_DICT })
const set = buildSet(), life = buildLifeSet()
const CATS = ['fogszám', 'felszín', 'művelet', 'anyag', 'mennyiség', 'állapot'] as const
const OLD = process.argv.includes('--old')   // az értelmező az új lánc nélkül (a v2.2 viselkedése): csak a parser
interface Cnt { total: number; ok: number }
const mk = () => Object.fromEntries(CATS.map(c => [c, { total: 0, ok: 0 }])) as Record<string, Cnt>
const cat = mk()
const grp: Record<string, Record<string, Cnt>> = { alap: mk(), 'életszerű': mk() }
const bad: { id: string; text: string; cat: string; want: string; got: string }[] = []
/** téves adat: keletkezett, de nem elvárt tétel / anyag / állapot */
const wrong: { id: string; text: string; what: string; group: string }[] = []
const note = (g: string, c: string, ok: boolean, e: { id: string; text: string }, want: string, got: string) => { for (const x of [cat, grp[g]!]) { x[c]!.total++; if (ok) x[c]!.ok++ } if (!ok) bad.push({ id: e.id, text: e.text, cat: c, want, got }) }

for (const e of set) {
  const text = OLD ? e.text.toLowerCase() : preprocess(e.text, { vocab }).text
  const r = analyze(OLD ? text.normalize('NFD').replace(/[̀-ͯ]/g, '') : text, { items, types })
  e.teeth.forEach(t => note('alap', 'fogszám', r.teeth.includes(t), e, String(t), r.teeth.join(',')))
  Object.entries(e.surfaces).forEach(([t, s]) => { const got = [...(r.surfaces[Number(t)] || [])].sort().join(''); note('alap', 'felszín', got === s.split('').sort().join(''), e, `${t}:${s}`, got) })
  e.types.forEach(t => note('alap', 'művelet', r.types.includes(t), e, t, r.types.join(',')))
  Object.entries(e.qty).forEach(([k, q]) => { note('alap', 'anyag', k in r.qty, e, k, Object.keys(r.qty).join(',')); note('alap', 'mennyiség', Math.abs((r.qty[k] ?? -1) - q) < 1e-6, e, `${k}=${q}`, `${k}=${r.qty[k]}`) })
  if (!OLD) {
    r.types.filter(t => !e.types.includes(t)).forEach(t => wrong.push({ id: e.id, text: e.text, what: `művelet: ${t}`, group: 'alap' }))
    Object.keys(r.qty).filter(k => !(k in e.qty)).forEach(k => wrong.push({ id: e.id, text: e.text, what: `anyag: ${k}`, group: 'alap' }))
  }
}
// v2.19b: az életszerű csoport a kezelés teljes láncán (előfeldolgozás, pontosítás, státusz-mondatok, tételek, javaslatok, fogállapot)
if (!OLD) for (const e of life) {
  const f = lfFacts(e.text, { items, types, vocab, statusDict: DEFAULT_STATUS_DICT })
  const has = (c: string, v: string) => (f[c] || []).includes(v)
  ;(e.facts.fogszám || []).forEach(t => note('életszerű', 'fogszám', has('fogszám', t), e, t, (f.fogszám || []).join(',')))
  const sf = (l?: string[]) => { const m: Record<string, string> = {}; (l || []).forEach(x => { const n = x.slice(0, 2); m[n] = [...(m[n] || ''), x.slice(2)].sort().join('') }); return m }
  const ws = sf(e.facts.felszín), gs = sf(f.felszín)
  Object.entries(ws).forEach(([t, s]) => note('életszerű', 'felszín', gs[t] === s, e, `${t}:${s}`, gs[t] || ''))
  ;[...(e.facts.elvégzett || []), ...(e.facts.javaslat || []).map(x => 'javaslat ' + x)].forEach(x => { const j = x.startsWith('javaslat '); const v = j ? x.slice(9) : x; note('életszerű', 'művelet', has(j ? 'javaslat' : 'elvégzett', v), e, x, [...(f.elvégzett || []), ...(f.javaslat || []).map(y => 'javaslat ' + y)].join(',')) })
  ;(e.facts.anyag || []).forEach(k => note('életszerű', 'anyag', has('anyag', k), e, k, (f.anyag || []).join(',')))
  ;(e.facts.mennyiség || []).forEach(k => note('életszerű', 'mennyiség', has('mennyiség', k), e, k, (f.mennyiség || []).join(',')))
  ;(e.facts.állapot || []).forEach(k => note('életszerű', 'állapot', has('állapot', k), e, k, (f.állapot || []).join(',')))
  lfVerdict(e.facts, f, e.absent).wrong.forEach(w => wrong.push({ id: e.id, text: e.text, what: w, group: 'életszerű' }))
}
const pct = (c: Cnt) => c.total ? Math.round(c.ok / c.total * 1000) / 10 : 100
const sum = (m: Record<string, Cnt>) => CATS.reduce((a, c) => ({ total: a.total + m[c]!.total, ok: a.ok + m[c]!.ok }), { total: 0, ok: 0 })
const all = sum(cat)
const usedCats = CATS.filter(c => cat[c]!.total > 0)
const res = {
  examples: set.length + (OLD ? 0 : life.length), checks: all.total, total: pct(all), byCat: Object.fromEntries(usedCats.map(c => [c, pct(cat[c]!)])),
  groups: Object.fromEntries(Object.entries(grp).map(([g, m]) => [g, { total: pct(sum(m)), checks: sum(m).total, byCat: Object.fromEntries(CATS.filter(c => m[c]!.total).map(c => [c, pct(m[c]!)])) }])),
  wrong: wrong.length, wrongByGroup: { alap: wrong.filter(w => w.group === 'alap').length, 'életszerű': wrong.filter(w => w.group === 'életszerű').length },
  at: new Date().toISOString(), mode: OLD ? 'régi értelmező (v2.2)' : 'teljes lánc (v2.3) + életszerű csoport (v2.19b)',
}
const dir = new URL('../app/data/', import.meta.url).pathname
mkdirSync(dir, { recursive: true })
const BASE = dir + 'accuracy-baseline.json'
if (process.argv.includes('--baseline')) { writeFileSync(BASE, JSON.stringify(res, null, 2)); console.log('Alap mentve:', JSON.stringify({ total: res.total, byCat: res.byCat, groups: res.groups, wrong: res.wrong })); process.exit(0) }
const prev = existsSync(BASE) ? JSON.parse(readFileSync(BASE, 'utf8')) : null
const out = { ...res, prev: prev ? { total: prev.total, byCat: prev.byCat, examples: prev.examples, mode: prev.mode, wrong: prev.wrong, groups: prev.groups } : null, worse: [] as string[] }
// a romlás kategóriánként (az előző alapban szereplő kategóriákra), csoportonként is; a téves adatok számának növekedése is romlás
if (prev) {
  usedCats.forEach(c => { if (prev.byCat[c] !== undefined && prev.byCat[c] - (res.byCat as Record<string, number>)[c]! > 2) out.worse.push(c) })
  Object.entries(res.groups).forEach(([g, v]) => Object.entries(v.byCat).forEach(([c, p]) => { const pp = prev.groups?.[g]?.byCat?.[c]; if (pp !== undefined && pp - (p as number) > 2 && !out.worse.includes(`${g}: ${c}`)) out.worse.push(`${g}: ${c}`) }))
  if (typeof prev.wrong === 'number' && res.wrong > prev.wrong) out.worse.push(`téves adat (${prev.wrong} → ${res.wrong})`)
}
if (!OLD) writeFileSync(dir + 'accuracy.json', JSON.stringify(out, null, 2))
console.log(`Tesztkészlet: ${res.examples} példa, ${res.checks} ellenőrzött elem – összesített pontosság: ${res.total}%`)
usedCats.forEach(c => console.log(`  ${c}: ${(res.byCat as Record<string, number>)[c]}%${prev?.byCat?.[c] !== undefined ? ` (előző kiadás: ${prev.byCat[c]}%)` : ''}  [${cat[c]!.ok}/${cat[c]!.total}]`))
Object.entries(res.groups).forEach(([g, v]) => console.log(`  csoport „${g}”: ${v.total}% (${v.checks} elem)${prev?.groups?.[g] ? ` (előző: ${prev.groups[g].total}%)` : ''}`))
console.log(`  téves adat: ${res.wrong} db (alap ${res.wrongByGroup.alap}, életszerű ${res.wrongByGroup['életszerű']})${typeof prev?.wrong === 'number' ? ` (előző kiadás: ${prev.wrong})` : ''}`)
if (bad.length) { console.log(`\nHibás példák (${bad.length}):`); bad.slice(0, 60).forEach(b => console.log(`  [${b.cat}] „${b.text}” – elvárt: ${b.want}, kapott: ${b.got}`)) }
if (wrong.length) { console.log(`\nTéves adatok (${wrong.length}):`); wrong.slice(0, 60).forEach(w => console.log(`  [${w.group}] „${w.text}” – ${w.what}`)) }
if (out.worse.length) { console.log(`\nROMLÁS (>2 pont vagy több téves adat): ${out.worse.join(', ')}`); process.exit(2) }
