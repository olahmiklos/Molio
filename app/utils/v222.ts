// Demó v2.22 – B-114–B-118 és a v2.22 gyűjtő 3–4. pontja: a híd pótolt fogai, a kimondott ideiglenes korona és sebvarrás, a korona átadása,
// a törzsadatban nem szereplő tömőanyag, a fölösleges AI-kérdések szűrése, a rövid anyagnév. Tiszta, szabályalapú függvények (új AI-funkció nincs).
import { norm } from './dates'
import { toothRange } from './teeth'
import type { Item, TreatmentType } from './types'
import { rewriteV223 } from './v223'

/* =====================================================================
 * Szöveg-oldali átírások mondatonként (a tokenizálóban, a rewriteContext elején)
 * ===================================================================== */
const KOR = 'koron(?:a|at|aja|ajat|ak|akat)'
const KOR_ADJ = '(?:(?:vegleges|kesz|uj|cirkon[a-z]*|femkeramia|preselt|keramia)\\s+)*'
/** B-115: „korona átadása”, „átadjuk a koronát” = korona rögzítése (az ideiglenes koronáé nem) */
const HAND: RegExp[] = [
  new RegExp(`(?<![a-z])(?<!ideiglenes\\s)${KOR_ADJ}${KOR}\\s+(?:vegleges\\s+)?atad[a-z]*(?!\\s+(?:elott|utan))`, 'g'),
  new RegExp(`(?<![a-z])atad[a-z]*\\s+(?:(?:az?|meg)\\s+)?${KOR_ADJ}${KOR}(?![a-z])`, 'g'),
]
/** 4. pont 1.: az ideiglenes korona felhelyezése, rögzítése az ideiglenes korona része, nem korona-rögzítés */
const TEMP_FIX = /(?<![a-z])ideiglenes\s+koron[a-z]*\s+(?:(?:fel|be|vissza)?(?:helyez|rogzit|ragaszt|cementez)|atad)[a-z]*/g
export const TEMP_CROWN = /(?<![a-z])ideiglenes\s+koron/
/** 3. pont 3.: a kimondott „fogelőkészítés” = preparálás (betét, héj és tömés mellett nem korona) */
const PREP = /(?<![a-z])fog(?:ak)?[\s-]*elokeszit[a-z]*/g
/** az ideiglenes korona levétele korona-eltávolítás, nem új ideiglenes korona */
const TEMP_OFF = /(?<![a-z])ideiglenes\s+koron[a-z]*\s+(?:eltavolit|levet|leved|levesz|leszed|leszered)[a-z]*/g
export function rewriteV222(s0: string): string {
  let s = rewriteV223(s0).replace(TEMP_OFF, 'korona eltavolitasa').replace(TEMP_FIX, 'ideiglenes korona')
  HAND.forEach(re => { s = s.replace(re, 'korona rogzites') })
  if (!/inlay|onlay|(?<![a-z])hej|veneer/.test(s) && (!/(?<![a-z])tom(?:es|t|tem)/.test(s) || /koron|(?<![a-z])hid/.test(s))) s = s.replace(PREP, 'preparalas')
  return s
}

/* =====================================================================
 * 3. pont: a híd két kimondott pillére közötti fogak
 * ===================================================================== */
/** a felsorolt fogak egy fogívben: a teljes hídszakasz (az első kimondott fog felől) és a pótolt, ki nem mondott fogak; más fogívnél null */
export function bridgeSpan(said: number[]): { range: number[]; pontic: number[] } | null {
  let best: number[] | null = null
  for (const a of said) for (const b of said) { const r = toothRange(a, b); if (!r) return null; if (!best || r.length > best.length) best = r }
  if (!best) return null
  const pontic = best.filter(n => !said.includes(n))
  return { range: best[best.length - 1] === said[0] ? [...best].reverse() : best, pontic }
}
/** a híd hídtagjai: a pótolt fogak; tartománynál és hézagmentes felsorolásnál a két szélső közötti fogak */
export const ponticOf = (p: { range?: number[]; pontic?: number[] }): number[] => (p.pontic?.length ? p.pontic : (p.range || []).slice(1, -1))
const listHu = (l: number[]) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} és ${l[l.length - 1]}` : `${l[0]}`)
/** „3 tag: pillér 24 és 26, hídtag 25” */
export function spanRoles(p: { range?: number[]; pontic?: number[] }): string {
  const r = p.range!, pn = ponticOf(p)
  return `${r.length} tag: pillér ${listHu(r.filter(n => !pn.includes(n)))}${pn.length ? ', hídtag ' + pn.join(', ') : ''}`
}

/* =====================================================================
 * 4. pont 2–3.: a kimondott varrat / szutúra = sebvarrás
 * ===================================================================== */
const SUTURE = /^(?:meg|le|el|vissza)?varr(?:at(?:ot|ok|okat|tal|okkal|ra|os)?|as(?:t|sal|a|at|ara)?|tam|tuk|tunk|va|juk|om|unk|ni)$/
/** a meglévő varratról szóló mondatrész: szedés, eltávolítás, ellenőrzés, állapot */
const SUTURE_STOP = /^(?:varratszed|szalszed|szed|kiszed|eltav|levet|leved|levesz|kivet|kivesz|kived|rendben|ep$|epek|jol$|gyogyul|tart|megtart|helyen|megvan|ellenor|kontroll|laza|kilazul|meglazul|kies|hianyz|szakad|elszakad|regi|korabbi|elozo|marad|helyukon|helyukre|intakt|megfelel|stabil|szep|allapot|utan|utani)/
/** a mondatrészben a most elvégzett varrás hangzott-e el (a tagadott szó már maszkolt) */
export function sutureIn(toks: string[], from: number, to: number): boolean {
  let hit = false
  for (let i = from; i <= to; i++) { if (SUTURE_STOP.test(toks[i]!)) return false; if (SUTURE.test(toks[i]!)) hit = true }
  return hit && !sutureChecked(toks, from, to)
}
/** v2.23 (B-122): „Varratok: rendben” – a puszta „varratok” után az állapot külön mondatrészben */
const sutureChecked = (toks: string[], from: number, to: number) => toks[to] === 'varratok' && toks.slice(from, to).every(t => /^(?:az?|kontroll|ellenorzes)$/.test(t)) && toks[to + 1] === '|' && SUTURE_STOP.test(toks[to + 2] || '')
/** v2.23 (B-122): a mondatrész a meglévő varrat ellenőrzéséről, szedéséről szól – nem fogy varróanyag (a most végzett szájsebészeti művelet mondatrészében igen) */
export function existingSuture(toks: string[], i: number, surgical: (k: number) => boolean): boolean {
  if (/^varrat(?:ellenor|kontroll|vizsgal)/.test(toks[i] || '')) return true
  // az alapszótár a „varrat” szót „varrtam”-ra írja
  if (!/^varr/.test(toks[i] || '')) return false
  let a = i, b = i
  while (a > 0 && toks[a - 1] !== '|') a--
  while (b < toks.length - 1 && toks[b + 1] !== '|') b++
  const c = toks.slice(a, b + 1)
  if (!c.some(t => SUTURE_STOP.test(t))) return sutureChecked(toks, a, b)
  return c.some(t => /^utani?$/.test(t)) || !c.some((_t, k) => surgical(a + k))
}
const byCode = (types: TreatmentType[], id: string, code: string) => types.find(t => (t.id === id || t.code === code) && !t.off)?.id
export const sutureType = (types: TreatmentType[]) => byCode(types, 'varras', 'SS10')
/** a híd mondatában a korábbi mondatrész végén álló fog („Elkészült a 24-es, 26-os híd”) is pillér, ha ott más fogra szóló művelet nem hangzott el */
export const bridgeKin = (t: TreatmentType) => t.group === 'KO' || !t.toothBound
export const tempCrownType = (types: TreatmentType[]) => byCode(types, 'ko07', 'KO07')
export const sutureItem = (items: Item[]) => items.find(i => (i.kw || []).includes('varrat*'))?.id
/** szájsebészeti / implantációs tétel – a fogszám nélkül mondott varrat ezé */
export const isSurgical = (t: TreatmentType | undefined) => !!t && (['SS', 'IN', 'IM'].includes(t.group || '') || t.statusAfter === 'hianyzik' || t.statusAfter === 'implantatum')

/* =====================================================================
 * B-116: az alapszótárban ismert, de a törzsadatban nem szereplő tömőanyag
 * ===================================================================== */
export const FILL_NEW: [RegExp, string][] = [[/^amalgam/, 'Amalgám'], [/^kompomer/, 'Kompomer']]
export const fillName = (w: string) => FILL_NEW.find(([re]) => re.test(w))?.[1]
export const FILL_HINT = 'A díjlistán nincs ilyen tömés: a tétel kompozit tömésként szerepel – ellenőrizd.'

/* =====================================================================
 * B-117: mikor fölösleges az AI-eltérés kérdése
 * ===================================================================== */
type Pair = { tooth: number | null; typeId: string }
const MATERIAL = /cirkon|femkeramia|preselt/
const flat = (s: string) => norm(s).replace(/fem[\s-]+keramia/g, 'femkeramia')
export interface QuietCtx<R extends Pair> {
  types: TreatmentType[]
  rule: R[]
  /** a diktált szöveg */
  text: string
  /** a szabály tétele szó szerint elhangzott */
  literal: (r: R) => boolean
  /** azonos fog, illetve ugyanannak a hídnak a tagja */
  same: (a: Pair, b: Pair) => boolean
  /** az AI is megtalálta a hidat */
  aiSpan: boolean
}
/** az AI-tétel, amelyről nem kell kérdezni: a kimondott tételekben már benne van, vagy a kimondottnak mond ellent */
export function coveredAi<R extends Pair>(i: Pair, c: QuietCtx<R>): boolean {
  const T = (id: string) => c.types.find(t => t.id === id), t = T(i.typeId), txt = flat(c.text)
  const here = c.rule.filter(r => c.same(i, r)), said = here.filter(c.literal)
  // lenyomatvétel: a fogelőkészítés és a híd része
  if (i.typeId === 'lenyomat' && (i.tooth === null ? c.rule : here).some(r => r.typeId !== 'lenyomat' && T(r.typeId)?.group === 'KO' && T(r.typeId)!.mats.some(m => m.item === 'leny'))) return true
  // kimondott anyagú híd / korona mellett a másik anyagú változat
  const mt = MATERIAL.exec(flat(t?.name || ''))?.[0]
  if (mt && said.some(r => { const m = MATERIAL.exec(flat(T(r.typeId)?.name || ''))?.[0]; return !!m && m !== mt && txt.includes(m) && !!T(r.typeId)?.span === !!t?.span })) return true
  // a híd tagjára adott, ki nem mondott fogelőkészítés, ha a hidat az AI is megtalálta
  if (i.typeId === 'korona' && c.aiSpan && here.some(r => T(r.typeId)?.span) && !/elokesz|csiszol|preparal/.test(txt)) return true
  // a kimondott végleges gyökértömés / gyógyszeres betét mellett a ki nem mondott gyökérkezelés, első ülés
  const code = (r: Pair) => T(r.typeId)?.code || '', own = said.filter(r => r.tooth === i.tooth)
  if (t?.code === 'GY01' && own.some(r => code(r) === 'GY03')) return true
  return (t?.code === 'GY01' || t?.id === 'gyoker') && own.some(r => ['GY03', 'GY04'].includes(code(r))) && !/gyokerkezel|gyokercsatorn|trepan|elso ules/.test(txt)
}

/* =====================================================================
 * B-118: érthető rövid anyagnév
 * ===================================================================== */
/** jelző a név elején („Sebészi”, „Felületi”, „Titán”) – önmagában nem anyagnév */
const ADJ = /(?:[iíóőúű]|ás|és|os|es|ös|ós|ony|ény)$|^(?:titán|nitril)$/i
/** „Sebészi varróanyag 4-0, felszívódó” → „Sebészi varróanyag”; „Kompozit tömőanyag, univerzális (A2)” → „Kompozit” */
export function shortMatName(name: string): string {
  const ws = name.split(/\s*[,(–]/)[0]!.trim().split(/\s+/)
  let k = 1
  while (k < ws.length && ADJ.test(ws[k - 1]!) && /^\p{L}/u.test(ws[k]!)) k++
  return ws.slice(0, k).join(' ') || name
}
