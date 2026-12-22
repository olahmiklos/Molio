// Demó v2.26b – gyűjtő v2.26 5. pont (diktálás-értelmezés, második lépés):
//  2. alpont: hiányzó adat szerinti hangzásos keresés – a nem értett részt a hiányzó adat fajtája szerint hasonlítja (fog: a 32 maradó fog
//     lehetséges kimondásai; kezelés: a kezelések; anyag: az anyagok), hangzás szerint, szóköztől függetlenül. A találat csak kérdés, nem javítás;
//     egyedi félrehallás nem kerül a szótárba.
//  4. alpont: AI-javaslat a nem értett szakaszra – a Worker és a kliens ugyanazzal a szűrővel (B-107: levezethető fog, B-125: a szövegben nyoma van).
import { norm } from './dates'
import { soundKey } from './dict/sound'
import { lev } from './dict/similar'
import { STOP } from './dict/vocab'
import { tokenize } from './parser'
import { opSaid } from './v223'
import { saidMaterials } from './v221'

type OpLike = { id: string; name: string; code?: string; variantOf?: string; kw?: string[]; off?: boolean }
type MatLike = { id: string; name: string; unit?: string; kw?: string[] }

/* ---------- fog: a 32 maradó fog kimondásai ---------- */
const CARD = ['', 'egy', 'ketto', 'harom', 'negy', 'ot', 'hat', 'het', 'nyolc']
const ORD = ['', 'egyes', 'kettes', 'harmas', 'negyes', 'otos', 'hatos', 'hetes', 'nyolcas']
const TENS = ['', 'tizen', 'huszon', 'harminc', 'negyven']
const QUAD: Record<number, string[]> = { 1: ['jobb felso', 'felso jobb', 'jobb fent'], 2: ['bal felso', 'felso bal', 'bal fent'], 3: ['bal also', 'also bal', 'bal lent'], 4: ['jobb also', 'also jobb', 'jobb lent'] }
/** egy maradó fog (11–48) szokásos kimondásai: „harminchat(os)”, „három-hat”, „bal alsó hatos” */
export function toothForms(n: number): string[] {
  const q = Math.floor(n / 10), u = n % 10
  if (q < 1 || q > 4 || u < 1 || u > 8) return []
  return [TENS[q] + CARD[u], TENS[q] + ORD[u], `${CARD[q]} ${CARD[u]}`, ...QUAD[q]!.flatMap(p => [`${p} ${ORD[u]}`, `${p} ${CARD[u]}`])]
}
const TOOTH_KEYS = Array.from({ length: 4 }, (_, q) => Array.from({ length: 8 }, (_, u) => (q + 1) * 10 + u + 1)).flat().map(n => ({ n, keys: [...new Set(toothForms(n).map(soundKey))] }))
const words = (t: string) => norm(t).replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean)
/** a hangzáskulcs hosszához mért tűrés – bővebb, mint a cserénél, mert itt csak kérdés lesz belőle */
const tol = (len: number) => (len < 8 ? 1 : len < 11 ? 2 : 3)
function windows(t: string, max: number, ok: (w: string) => boolean = () => true): { raw: string; key: string }[] {
  const w = words(t), out: { raw: string; key: string }[] = []
  for (let i = 0; i < w.length; i++) for (let s = 1; s <= max && i + s <= w.length; s++) {
    const g = w.slice(i, i + s); if (/\d/.test(g.join('')) || !ok(g[0]!) || !ok(g[g.length - 1]!)) continue
    out.push({ raw: g.join(' '), key: soundKey(g.join('')) })
  }
  return out
}
/** fog: a szakasz 1–4 szavas csoportjai a 32 fog kimondásaihoz (a számjegyes fogszám nem ide tartozik); legjobb 3, távolság szerint */
export function gapTeeth(text: string): number[] {
  const best = new Map<number, number>()
  for (const g of windows(text, 4)) {
    if (g.key.length < 5) continue
    for (const t of TOOTH_KEYS) for (const k of t.keys) {
      let d = lev(g.key, k)
      // toldalékos alak („harminchatoson”): a kimondás hosszáig vágva is
      if (g.key.length > k.length && g.key.length - k.length <= 3) d = Math.min(d, lev(g.key.slice(0, k.length), k) + 0.5)
      if (d <= Math.min(2, tol(k.length) - 1) && (best.get(t.n) ?? 99) > d) best.set(t.n, d)
    }
  }
  const l = [...best.entries()].sort((a, b) => a[1] - b[1] || a[0] - b[0]), lo = l[0]?.[1] ?? 0
  // pontos egyezésnél csak az; különben a legjobb és a legfeljebb eggyel távolabbiak
  return l.filter(e => e[1] <= (lo ? lo + 1 : 0)).slice(0, 3).map(e => e[0])
}
/* ---------- kezelés és anyag ---------- */
const stemOf = (k: string) => norm(k).replace(/\*.*$/, '').replace(/[^a-z ]+/g, ' ').trim()
const GENERIC = /^(?:kezeles|fog|anyag|darab|ules|alkalom|teljes|egyszeru|ideiglenes|vegleges)$/
const keysOf = (name: string, kw: string[] = []) => { const nm = norm(name).replace(/[()]/g, ' ').split(',')[0]!.replace(/[^a-z ]+/g, ' ').replace(/\s+/g, ' ').trim(); return [...new Set([...kw.map(stemOf), nm, ...nm.split(' ').filter(w => w.length >= 7)].filter(k => k.replace(/ /g, '').length >= 5 && !GENERIC.test(k)).map(k => soundKey(k)))] }
const NUMLIKE = ['egy', 'ketto', 'harom', 'negy', 'ot', 'hat', 'het', 'nyolc', 'kilenc', 'tis', 'husz', 'harminc', 'negyfen'].map(soundKey).filter(k => k.length >= 4)
const useful = (w: string) => w.length >= 4 && !STOP.has(w)
/** a szakasz legjobb hangzásbeli egyezése egy névvel / kulcsszóval (szóköztől függetlenül; a ragozott alak a kulcs hosszáig vágva is) */
function score(text: string, keys: string[]): number {
  let best = 99
  for (const g of windows(text, 3, useful)) {
    // rövid szó és számnév-szerű szó („hárof” = három) nem keres
    if (g.key.length < 6 || NUMLIKE.some(n => lev(g.key, n) <= 1)) continue
    for (const k of keys) {
      const lim = tol(k.length)
      let d = lev(g.key, k)
      if (g.key.length > k.length && g.key.length - k.length <= 4) d = Math.min(d, lev(g.key.slice(0, k.length), k))
      if (d <= lim && d < best) best = d
    }
  }
  return best
}
/** kezelés: a nem értett szakasz a kezelésekhez (változat és kikapcsolt típus nélkül); legjobb 2 */
export function gapOps(text: string, types: OpLike[]): string[] {
  return types.filter(t => !t.off && !t.variantOf).map(t => ({ id: t.id, d: score(text, keysOf(t.name, t.kw)) })).filter(x => x.d < 99).sort((a, b) => a.d - b.d).slice(0, 2).map(x => x.id)
}
/** anyag: a nem értett szakasz az anyagokhoz; legjobb 2 */
export function gapItems(text: string, items: MatLike[]): string[] {
  return items.map(i => ({ id: i.id, d: score(text, keysOf(i.name, i.kw)) })).filter(x => x.d < 99).sort((a, b) => a.d - b.d).slice(0, 2).map(x => x.id)
}
/** a szakaszban kimondott mennyiség (számjegy vagy számnév); nincs: 1 */
export function gapQty(text: string): number {
  const m = /(\d+(?:[.,]\d+)?)/.exec(text); if (m) return Number(m[1]!.replace(',', '.')) || 1
  const w = words(text).map(x => (x === 'ket' ? 'ketto' : x)).find(x => CARD.includes(x) && x); return w ? CARD.indexOf(w) : 1
}

/* ---------- 4. alpont: AI-javaslat a nem értett szakaszra ---------- */
export interface GapHint { gap: string; typeId?: string; tooth?: number | null; item?: string; qty?: number }
export const GAP_MAX = 5
/** a kérésbe kerülő nem értett szakaszok (rövidítve, legfeljebb 5) */
export const cleanGaps = (raw: unknown): string[] => (Array.isArray(raw) ? raw : []).map(g => String(g || '').replace(/[…"]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120)).filter(g => g.length > 2).slice(0, GAP_MAX)
/** a prompt kiegészítése: csak a megadott szakaszokra, csak a listákból, csak ha a szakaszban hangzásban is nyoma van */
export const GAP_RULE = 'Ha a kérés „Nem értett szakaszok” listát ad: mindegyikre legfeljebb egy javaslatot adhatsz a "gaps" tömbben ({"i":<a szakasz sorszáma>,"typeId":"..."|null,"tooth":<FDI>|null,"item":"..."|null,"qty":<szám>|null}), KIZÁRÓLAG a kapott listák azonosítóival, és csak akkor, ha a szakasz szavai hangzásban egyértelműen arra utalnak (félrehallott szakszó); különben hagyd ki. Fogszámot csak a szakaszból vagy az elhangzott fogak közül adj. Diagnózist, kezelési javaslatot ne adj.'
export const gapPrompt = (gaps: string[]) => (gaps.length ? `\nNem értett szakaszok: ${gaps.map((g, i) => `${i + 1}) „${g}”`).join('; ')}` : '')
/**
 * a modell gaps-válaszának szűrése (Worker és kliens): a szakasz létezik; a művelet / anyag a listákból való és a szakaszban nyoma van
 * (szó szerint vagy hangzásban – B-125); a fog a levezethető fogak egyike vagy a szakaszból hangzásban következik (B-107).
 */
export function screenGapHints(raw: unknown, gaps: string[], types: OpLike[], items: MatLike[], teeth: number[]): { hints: GapHint[]; dropped: number } {
  const l = Array.isArray(raw) ? raw : [], out: GapHint[] = []
  let dropped = 0
  for (const r of l.slice(0, 2 * GAP_MAX) as Record<string, unknown>[]) {
    if (!r || typeof r !== 'object') { dropped++; continue }
    const i = Number(r.i) - 1, gap = Number.isInteger(i) && gaps[i] !== undefined ? gaps[i]! : gaps.find(g => norm(g) === norm(String(r.gap || '')))
    if (!gap || out.some(h => h.gap === gap)) { dropped++; continue }
    const toks = tokenize(gap), t = typeof r.typeId === 'string' ? types.find(x => x.id === r.typeId) : undefined, it = typeof r.item === 'string' ? items.find(x => x.id === r.item) : undefined
    const opOk = !!t && (opSaid(t as any, toks) || gapOps(gap, [{ ...t, variantOf: undefined, off: false }]).length > 0)
    const matOk = !!it && (saidMaterials([{ item: it.id, qty: gapQty(gap) }], gap, items as any).length > 0 || gapItems(gap, [it]).length > 0)
    const tooth = Number.isInteger(r.tooth) ? Number(r.tooth) : null
    if ((!opOk && !matOk) || (tooth !== null && !teeth.includes(tooth) && !gapTeeth(gap).includes(tooth))) { dropped++; continue }
    out.push({ gap, ...(opOk ? { typeId: t!.id, tooth } : {}), ...(matOk && !opOk ? { item: it!.id, qty: gapQty(gap) } : {}) })
    if (out.length >= GAP_MAX) break
  }
  return { hints: out, dropped }
}
