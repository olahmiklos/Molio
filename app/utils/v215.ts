// Demó v2.15 – gyűjtő v2.15 hibajavító pontjai (B-076–B-080). Tiszta, tesztelhető függvények:
// – 3. pont (B-078): a fog nélkül tervezett tétel kitöltése a diktált foggal (nem lesz belőle két tétel, dupla díjjal);
// – 4. pont (B-079): a páciensnek küldött változatban a „Kérjük,” csak kérő / felszólító mondat elé kerül;
// – 5. pont (B-080): a szakmai összefoglalóban a felszín csak hivatalos alakban – a saját (laikus, pontatlan) felszínnév jelzése és cseréje.
// Ez a fájl nem importálja a v213c-t (az importálja ezt).
import type { PlannedItem, Surface } from './types'
import type { Pair } from './v27d'
import { surfaceOfficial } from './v214b'
import { SURFACE_ORDER, isFront, isUpper, toothSuffix } from './teeth'

/** a tétel kulcsa (ugyanaz, mint a v27d pairKey-je – a körkörös import elkerülésére itt is) */
const pairKey = (tooth: number | null, typeId: string) => `${tooth ?? 0}:${typeId}`

/* =====================================================================
 * 3. pont (B-078): fog nélkül tervezett tétel + diktált tétel foggal → a tervezett tétel töltődik ki
 * ===================================================================== */
export interface PlanAsk {
  /** a fog nélküli tervezett tétel kulcsa („0:tomes”) */
  key: string
  typeId: string
  /** a diktált fogak (jelöltek) */
  cands: number[]
}
/**
 * A fog nélküli tervezett tételek kitöltése: ha a diktálás ugyanazt a műveletet egy (a tervben még nem szereplő) foggal mondja,
 * a tervezett tétel kapja a fogat (a felszín és a díj a fog szerint) – nem lesz mellette új tétel. Egy jelöltnél magától;
 * több jelöltnél kérdés („A tervezett tömés a 36-os fog?”), a válaszig a tervezett tétel tervezett marad, a diktált tételek
 * „kezelés közben hozzáadva” sorok. A többlet (több elhangzott, mint tervezett) új tétel marad.
 * ans: a megválaszolt kérdések (kulcs → fog; 0 = egyik sem).
 */
export function fillPlan(planItems: readonly PlannedItem[], dictDone: readonly Pair[], o: { rmPairs?: readonly string[]; ans?: Record<string, number>; isBound?: (typeId: string) => boolean } = {}): { plan: PlannedItem[]; asks: PlanAsk[]; filled: Record<string, number> } {
  const rm = new Set(o.rmPairs || [])
  const plan = planItems.map(p => ({ ...p, surfaces: [...p.surfaces] }))
  const asks: PlanAsk[] = []
  const filled: Record<string, number> = {}
  const used = new Set<string>()
  plan.forEach((p, i) => {
    const key = pairKey(p.tooth, p.typeId)
    if (p.tooth !== null || rm.has(key) || (o.isBound && !o.isBound(p.typeId))) return
    // a jelöltek: a diktált, foggal mondott azonos művelet – ha az a fog nem szerepel már a tervben ugyanazzal a művelettel, és még nem töltött ki másik tervezett tételt
    const cands = [...new Set(dictDone.filter(d => d.typeId === p.typeId && d.tooth !== null).map(d => d.tooth as number))]
      .filter(n => !plan.some(q => q.tooth === n && q.typeId === p.typeId) && !used.has(`${n}:${p.typeId}`))
      .sort((a, b) => a - b)
    if (!cands.length) return
    const a = o.ans?.[key]
    let n: number | null = null
    if (cands.length === 1) n = cands[0]!
    else if (a !== undefined && (a === 0 || cands.includes(a))) n = a || null
    else asks.push({ key, typeId: p.typeId, cands })
    if (n === null) return
    plan[i] = { ...p, tooth: n }
    filled[key] = n
    used.add(`${n}:${p.typeId}`)
  })
  return { plan, asks, filled }
}
/** a kérdés szövege: „A tervezett tömés a 36-os fog?” */
export function planAskText(a: PlanAsk, typeName: string): string {
  const n = a.cands[0]!
  return `A tervezett ${typeName} a ${n}-${toothSuffix(n)} fog?`
}

/* 4. pont (B-079): a „Kérjük,” csak kérő / felszólító mondat elé – a v214.ts-ben (a páciens-változat átalakítója mellett) */
export { isRequest, politeRequests } from './v214'

/* =====================================================================
 * 5. pont (B-080): a szakmai összefoglalóban a felszín csak hivatalos alakban – saját (laikus) felszínnév jelzése és cseréje
 * ===================================================================== */
/** a kódtábla szerinti helyes magyar név (ha magyarázat kell) */
export function surfaceHu(n: number, s: Surface): string {
  if (s === 'M') return 'a fogív közepe felé néző'
  if (s === 'D') return 'a fogív vége felé néző'
  if (s === 'O') return isFront(n) ? 'metszőél' : 'rágófelszín'
  if (s === 'V') return isFront(n) ? 'ajak felőli' : 'arc felőli'
  return isUpper(n) ? 'szájpad felőli' : 'nyelv felőli'
}
/** a kódtábla szerinti helyes név magyarázattal: „meziális = a fogív közepe felé néző, okkluzális = rágófelszín” */
export function surfaceGloss(n: number, list: readonly Surface[]): string {
  const off = surfaceOfficial(n, list)
  const words = off.replace(/\s*\(.*\)$/, '').split('-')
  return SURFACE_ORDER.filter(s => list.includes(s)).map((s, i) => `${words[i]} = ${surfaceHu(n, s)}`).join(', ')
}
/** laikus / saját felszín-szavak (a kódtábla helyes nevei – rágó, metsző – nem jeleznek) */
const LAY_ADJ = 'középső|közép|harapó|rágó|elülső|hátsó|oldalsó|belső|külső|felső|alsó|metsző|vágó|nyelvi|arci|ajaki|szájpadi|mellső'
const LAY_OK = new Set(['rágó', 'metsző'])
const LAY_PHRASE = new RegExp(`(?<![\\p{L}])((?:${LAY_ADJ})(?:(?:\\s*,\\s*|\\s+és\\s+|\\s+meg\\s+|\\s*-\\s*)(?:${LAY_ADJ}))*)\\s*-?\\s*(felszín|felület|oldal|él)(\\p{L}*)`, 'giu')
export interface LaySurface { raw: string; start: number; end: number; words: string[]; noun: string; suffix: string; ok: boolean }
/** a szöveg laikus felszínnevei („közép és harapó felszínén”); ok: a kódtábla helyes neve (pl. „rágófelszínén” okkluzálisnál) */
export function laySurfaceTerms(text: string, surf?: Record<number, readonly Surface[]>): LaySurface[] {
  const t = String(text || '').normalize('NFC')
  const allO = Object.values(surf || {}).some(l => l.includes('O'))
  const out: LaySurface[] = []
  for (const m of t.matchAll(LAY_PHRASE)) {
    const words = m[1]!.toLowerCase().split(/\s*,\s*|\s+és\s+|\s+meg\s+|\s*-\s*/u).filter(Boolean)
    const noun = m[2]!.toLowerCase()
    // „rágófelszín” / „metszőél” egyedül: a kódtábla helyes neve (ha a tétel felszíne okkluzális / incizális)
    const ok = words.every(w => LAY_OK.has(w)) && (noun === 'felszín' || noun === 'él') && allO
    out.push({ raw: m[0], start: m.index!, end: m.index! + m[0].length, words, noun, suffix: m[3] || '', ok })
  }
  return out
}
/** a tétel, amelyre a laikus név vonatkozik: a mondatban előtte álló fogszám tétele, különben az egyetlen felszínes tétel */
function itemFor(text: string, at: number, surf: Record<number, readonly Surface[]>): [number, readonly Surface[]] | null {
  const ent = Object.entries(surf).filter(([, l]) => l?.length)
  const sentStart = Math.max(0, text.slice(0, at).search(/[^.!?]*$/))
  const nums = [...text.slice(sentStart, at).matchAll(/\b(\d{2})\b/g)].map(m => Number(m[1]))
  for (let i = nums.length - 1; i >= 0; i--) { const e = ent.find(([n]) => Number(n) === nums[i]); if (e) return [Number(e[0]), e[1]] }
  return ent.length === 1 ? [Number(ent[0]![0]), ent[0]![1]] : null
}
/** jelzés: a felszín mellett a kódtáblától eltérő (saját, laikus) felszínnév áll – a hivatalos alakkal és a helyes magyar névvel */
export function checkLaySurfaces(text: string, surf: Record<number, readonly Surface[]> | undefined): { flags: string[]; terms: string[] } {
  const terms = laySurfaceTerms(text, surf).filter(t => !t.ok)
  const flags = terms.map(t => {
    const it = surf ? itemFor(String(text).normalize('NFC'), t.start, surf) : null
    return `nem hivatalos felszínnév: „${t.raw}”${it ? ` – hivatalos alak: ${surfaceOfficial(it[0], it[1])} (kódtábla: ${surfaceGloss(it[0], it[1])})` : ''}`
  })
  return { flags, terms: terms.map(t => t.raw) }
}
/**
 * Csere: a laikus felszínnév a tételből vett hivatalos alakra, a felszín-szó ragja megmarad
 * („a 36-os fog közép és harapó felszínén (meziális-okkluzális)” → „a 36-os fog meziális-okkluzális (MO) felszínén”);
 * az utána álló zárójeles hivatalos alak / kód nem ismétlődik. Ha nem egyértelmű, melyik tételé, nem cserél (csak jelez).
 */
export function fixLaySurfaces(text: string, surf: Record<number, readonly Surface[]> | undefined): { text: string; fixes: { from: string; to: string }[] } {
  let t = String(text || '').normalize('NFC')
  const fixes: { from: string; to: string }[] = []
  if (!surf || !Object.values(surf).some(l => l?.length)) return { text: t, fixes }
  const terms = laySurfaceTerms(t, surf).filter(x => !x.ok).reverse()
  for (const term of terms) {
    const it = itemFor(t, term.start, surf); if (!it) continue
    const off = surfaceOfficial(it[0], it[1])
    const noun = term.noun === 'él' || term.noun === 'oldal' ? 'felszín' : term.noun
    const suf = term.noun === 'oldal' ? (term.suffix.startsWith('á') ? 'é' + term.suffix.slice(1) : term.suffix) : term.suffix
    const to = `${off} ${noun}${suf}`
    // az utána álló zárójeles magyarázat / kód („(meziális-okkluzális)”, „(MO)”) kimarad
    const after = t.slice(term.end)
    const par = after.match(/^\s*\(([^()]{1,60})\)/)
    const dropPar = par && /^[\p{L}-]+(?:\s*\([A-Z]{1,5}\))?$|^[A-Z]{1,5}$/u.test(par[1]!.trim()) && /ális|áris|^[A-Z]{1,5}$/u.test(par[1]!)
    const end = dropPar ? term.end + par![0].length : term.end
    t = t.slice(0, term.start) + to + t.slice(end)
    fixes.unshift({ from: term.raw + (dropPar ? ' ' + par![0].trim() : ''), to })
  }
  return { text: t, fixes }
}
