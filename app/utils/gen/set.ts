// Demó v2.26a – gyűjtő v2.26 7. pont: generált diktálási mondatkészlet a lefedettségi lista soraihoz. Tiszta függvények.
// Soronként 3 sablonos + 5 AI-változat; ebből 2 (csak AI) a vizsgakészletbe, a többi (3 sablonos + 3 AI) a fejlesztési tesztkészletbe.
// Az AI-változat elvárt adata a lefedettségi soré; a sablonos mondaté a sor adata a behelyettesített fogszámmal, felszínnel és mennyiséggel.
import { LF_ROWS, lfSetFacts, type LfFacts, type LfRow } from '../lfSet'
import type { SetItem } from '../labSet'
import { GEN_DEV, GEN_NF, GEN_WISE } from './data'

export const GEN_DATE = '2026-12-22'
export const GEN_MODEL = 'claude-sonnet'
export const GEN_TAG = 'generált'
export type GenSource = 'sablon' | 'AI'
export type GenSplit = 'fejl' | 'vizsga'
export interface GenSentence { id: string; lf: string; cat: string; source: GenSource; split: GenSplit; date: string; model?: string; text: string; facts: LfFacts; absent?: LfFacts }

const ONES = ['', 'egyes', 'kettes', 'hármas', 'négyes', 'ötös', 'hatos', 'hetes', 'nyolcas']
const TENS = ['', 'tizen', 'huszon', 'harminc', 'negyven', 'ötven', 'hatvan', 'hetven', 'nyolcvan']
const SUF = ['', 'es', 'es', 'as', 'es', 'ös', 'os', 'es', 'as']
const QUAD = ['', 'jobb felső', 'bal felső', 'bal alsó', 'jobb alsó']
const COUNT = ['', 'egy', 'két', 'három', 'négy', 'öt']
const SURF: [string, string][] = [['O', 'okkluzális'], ['MO', 'meziális okkluzális'], ['MOD', 'MOD']]
/** a k. sablonváltozat fogszáma: a kvadráns lép, a fog helye (és így a fajtája) marad; a tejfog tejfog marad */
export function shiftTooth(n: number, k: number): number {
  const q = Math.floor(n / 10), base = q > 4 ? 5 : 1
  return (base + (q - base + k + 1) % 4) * 10 + n % 10
}
/** a fogszám kimondott alakja: szóval, számjeggyel, illetve (maradó fognál) kvadránssal */
export function sayTooth(n: number, form: number): string {
  const q = Math.floor(n / 10), p = n % 10
  const f = form % 3
  if (f === 1) return `${n}-${SUF[p]}`
  if (f === 2 && q <= 4) return `${QUAD[q]} ${ONES[p]}`
  return TENS[q]! + ONES[p]!
}
/** egy sablonváz k. (0–2) kitöltése a lefedettségi sor adataival */
export function renderTemplate(skeleton: string, row: Pick<LfRow, 'facts' | 'absent'>, k: number): { text: string; facts: LfFacts; absent?: LfFacts } {
  const shifted = skeleton.includes('{t:')
  let surf: string | null = null
  const qty: Record<string, number> = {}
  const text = skeleton.replace(/\{([^{}]*)\}/g, (_m, body: string) => {
    if (body.startsWith('t:')) return sayTooth(shiftTooth(Number(body.slice(2)), k), k)
    if (body.startsWith('s:')) { const s = SURF[k % SURF.length]!; surf = s[0]; return s[1] }
    if (body.startsWith('q:')) { const [, item, n] = body.split(':'); const v = Math.max(1, Number(n) + [0, 1, -1][k % 3]!); qty[item!] = v; return COUNT[v]! }
    const alts = body.split('|')
    return alts[k % alts.length]!
  })
  const tooth = (s: string) => (shifted ? s.replace(/[1-8][1-8]/g, x => String(shiftTooth(Number(x), k))) : s)
  const map = (f: LfFacts): LfFacts => Object.fromEntries(Object.entries(f).map(([c, l]) => {
    let out = l as string[]
    if (c === 'felszín' && surf) out = [...new Set(out.map(x => x.slice(0, 2)))].flatMap(n => [...surf!].map(s => n + s))
    if (c === 'mennyiség') out = out.map(x => { const [id] = x.split('='); return qty[id!] ? `${id}=${qty[id!]}` : x })
    // a fogszám a mező elején vagy a „:” előtt áll; a mérési értékek (tasak-b-3-2-3) nem változnak
    return [c, out.map(x => { const i = x.indexOf(':'); return i < 0 ? tooth(x) : tooth(x.slice(0, i)) + x.slice(i) })]
  }))
  const t = text.charAt(0).toUpperCase() + text.slice(1)
  return { text: t, facts: map(row.facts), ...(row.absent ? { absent: map(row.absent) } : {}) }
}
/** az AI-változat: a sor adatai; a végi „ +” egy további tétel (két tampon) */
export function aiVariant(raw: string, row: Pick<LfRow, 'facts' | 'absent'>): { text: string; facts: LfFacts; absent?: LfFacts } {
  const extra = raw.endsWith(' +')
  const facts: LfFacts = extra ? { ...row.facts, anyag: [...(row.facts.anyag || []), 'tamp'], mennyiség: [...(row.facts.mennyiség || []), 'tamp=2'] } : row.facts
  return { text: extra ? `${raw.slice(0, -2)} Kérek két tampont.` : raw, facts, ...(row.absent ? { absent: row.absent } : {}) }
}
export const lfNo = (id: string) => Number(id.slice(3))
export function genSentence(row: LfRow, source: GenSource, split: GenSplit, no: number, v: { text: string; facts: LfFacts; absent?: LfFacts }, date = GEN_DATE): GenSentence {
  return { id: `gen-${row.id.toLowerCase()}-${source === 'AI' ? 'ai' : 's'}${no}`, lf: row.id, cat: row.cat, source, split, date, ...(source === 'AI' ? { model: GEN_MODEL } : {}), ...v }
}
/** v2.28 2. pont 4.: a bölcsességfog-csoport kategóriája; a sorok azonosítója „BF-01”… (nem lefedettségi sor) */
export const WISE_CAT = 'Bölcsességfog (v2.28)'
export const WISE_DATE = '2026-12-23'
/** v2.28 2. pont 4.: a bölcsességfog-csoport mondatai (sablonvázanként 3 sablonos mondat, a fejlesztési készletben) */
export function wiseSentences(): GenSentence[] {
  return GEN_WISE.flatMap(([skeleton, facts], i) => {
    const row = { id: `BF-${String(i + 1).padStart(2, '0')}`, cat: WISE_CAT } as LfRow
    return [0, 1, 2].map(k => genSentence(row, 'sablon', 'fejl', k + 1, renderTemplate(skeleton, { facts }, k), WISE_DATE))
  })
}
/** v2.29 6. pont 6.: a „nem illő fog” csoport kategóriája; a sorok azonosítója „NF-01”… (nem lefedettségi sor) */
export const NF_CAT = 'Nem illő fog (v2.29)'
export const NF_DATE = '2026-12-26'
/** v2.29 6. pont 6.: a „nem illő fog” csoport mondatai (sablonvázanként 3 sablonos mondat, a fejlesztési készletben) */
export function nfSentences(): GenSentence[] {
  return GEN_NF.flatMap(([skeleton, facts], i) => {
    const row = { id: `NF-${String(i + 1).padStart(2, '0')}`, cat: NF_CAT } as LfRow
    return [0, 1, 2].map(k => genSentence(row, 'sablon', 'fejl', k + 1, renderTemplate(skeleton, { facts }, k), NF_DATE))
  })
}
/** a fejlesztési készlet: soronként 3 sablonos + 3 AI; v2.28: a végén a bölcsességfog-csoport; v2.29: utána a „nem illő fog” csoport */
export function devSentences(): GenSentence[] {
  return [...lfDevSentences(), ...wiseSentences(), ...nfSentences()]
}
function lfDevSentences(): GenSentence[] {
  return LF_ROWS.flatMap(row => {
    const d = GEN_DEV[lfNo(row.id)]
    if (!d) return []
    const [skeleton, ...ai] = d
    return [
      ...[0, 1, 2].map(k => genSentence(row, 'sablon', 'fejl', k + 1, renderTemplate(skeleton, row, k))),
      ...ai.map((a, k) => genSentence(row, 'AI', 'fejl', k + 1, aiVariant(a, row))),
    ]
  })
}
/** a fejlesztési készlet a Diktálás-labor tesztkészlet-formátumában (hang nélkül). Nincs `lf` mező: a generált halmaz nem keveredik a lefedettség-összesítőbe */
export function genItems(version: string, now = new Date().toISOString()): SetItem[] {
  return devSentences().map(s => ({
    id: s.id, createdAt: now, ref: s.text, kind: 'sajat' as const, secNo: null, expected: lfSetFacts(s.facts),
    tags: ['hang nélkül', GEN_TAG, `${GEN_TAG}: ${s.source === 'AI' ? 'ai' : 'sablon'}`],
    quality: { level: '–', speechRatio: 0, peak: 0, seconds: 0, speechDb: null, noiseDb: null },
    whisper: s.text, browser: '', hasAudio: false, device: '', version,
    gen: { lf: s.lf, source: s.source, date: s.date, ...(s.model ? { model: s.model } : {}), facts: s.facts },
  }))
}
