// Szabályalapú szövegértelmezés (1.0 verzió, specifikáció 2.2.1, 2.2.6, 2.2.7)
// A referencia-implementáció a 07_Demo/index.html; ez a modul annak szabályait követi,
// kiegészítve a v1.9 specifikáció szerinti tejfog-, szóbeli fogjelölés- és fogfelszín-felismeréssel.
import { BRIDGE_FIX_TOK, isMatAdj } from './v224'
import { norm } from './dates'
import { activeSynonyms, applySynonyms } from './codesets'
import type { Dentition, Item, StatusDef, Surface, SurfaceMap, TreatmentType } from './types'
import { allTeeth, dentitionOf, isPrimary, toothRange, validTooth } from './teeth'
import { decodeDecimal } from './dict/numbers'
import { wordNumber } from './v210'
import { dropVariantBase, resolveForTooth } from './v219'
import { fittingTooth, fitsToothScope, toothScopeOf } from './toothScope'
import { compositeShade, futureTokens, rewriteContext, rewriteV220, SHADE_TOK, shadeOfTok } from './v220'
import { bridgeKin, bridgeSpan, fillName, isSurgical, sutureIn, sutureItem, sutureType, tempCrownType, existingSuture } from './v222'
import { bridgeAbutments, futureLead, longTempCrown, PREP_TOK, TEMP_BRIDGE_TOK } from './v223'
import { NEG_STOP, NEG_TOK, OLD_FILL_MARK, PERFECT_TOK, rewriteAllWisdom, rewritePerfect, rewriteRemoval, rewriteRootSteps, isRootSentence, rootStepsOf, rootTempClose } from './v219b'

export const NUMW: Record<string, number> = {
  egy: 1, egyet: 1, ket: 2, ketto: 2, kettot: 2, harom: 3, harmat: 3, negy: 4, negyet: 4, ot: 5, otot: 5, hat: 6, hatot: 6, het: 7, hetet: 7,
  nyolc: 8, nyolcat: 8, kilenc: 9, kilencet: 9, tiz: 10, tizet: 10, tizenegy: 11, tizenket: 12, tizenketto: 12, tizenot: 15, husz: 20, huszat: 20, harminc: 30,
}

/** a mondat- és tagmondathatár „|” lesz; ezen túl a program nem keres számot */
export function tokenize(text: string): string[] {
  return tokenizeX(text).toks.slice()
}
/** v2.19b: a tokenizálás részletei – mondathatárok (a „|” közül melyik mondatvég), a tagadott (maszkolt) tokenek, a maszkolás előtti tokenek */
export interface TokInfo { toks: string[]; raw: string[]; sentEnd: Set<number>; neg: Set<number> }
const TOK_CACHE = new Map<string, TokInfo>()
const SYN_ID = new WeakMap<object, number>()
let SYN_ID_N = 0
/** töltelékszavak, amelyek tokenként kimaradnak (v2.19b 6. pont 3.: „ugye”, „izé”) */
const DROP_TOK = new Set(['ugye', 'ize', 'izet', 'oo', 'ooo'])
export function tokenizeX(text: string): TokInfo {
  // a gyorsítótár kulcsa a hatályos szinonimatáblát is azonosítja (a kódtáblák szerkesztése után nem marad régi tokenizálás)
  const syn = activeSynonyms()
  let sid = SYN_ID.get(syn); if (sid === undefined) { sid = SYN_ID_N++; SYN_ID.set(syn, sid) }
  const ck = `${sid}:${syn.length}:${syn.map(x => x.from + '>' + x.to).join('|').length}\u0000${String(text || '')}`
  const key = String(text || '')
  const hit = TOK_CACHE.get(ck); if (hit) return hit
  // v2.19b (gyűjtő v2.19 4., 7., 8., 9. pont): szöveg-oldali átírások a szinonimák előtt – az eltávolítás tárgya, a gyökérkezelés lépései,
  // a befejezett / igekötős alak, „mind a négy bölcsességfog”
  const pre = rewriteAllWisdom(rewritePerfect(rewriteRootSteps(rewriteRemoval(rewriteV220(norm(key))))))
  const sentEnd = new Set<number>()
  // v2.20 (gyűjtő v2.20 4–5. pont, B-094–B-106): a mondatkörnyezet (fogszín, tágítóméret, gyökérnév, alábélelés, ragasztás, cirkon híd) a szinonimák után
  const raw0 = rewriteContext(applySynonyms(pre))
    // v2.11 2. pont (e): fogtartomány kötőjellel / nagykötőjellel („14–16 híd”) → „14 tol 16 ig”
    .replace(/(?<![\d,.])(\d{2})\s*[-–—]\s*(\d{2})(?![\d])(?!\s*[-–]?\s*(?:os|es|as|ig|tol|tal)\b)/g, (m, a: string, b: string) => (validTooth(+a) && validTooth(+b) ? `${a} tol ${b} ig` : m))
    // v2.19b: a mondatvég („.”, „!”, „?”, „;”) külön jelölve (a felsorolás csak a mondaton belül, vesszővel köt össze)
    .replace(/[.!?;,:\n]+/g, (m: string) => (/[.!?;\n]/.test(m) ? ' || ' : ' | '))
    .replace(/(\d)([a-z])/g, '$1 $2')
    .replace(/([a-z])(\d)/g, '$1 $2')
    .split(/[^a-z0-9|]+/)
    .filter(t => !!t && !DROP_TOK.has(t))
  const raw: string[] = []
  // az egymást követő elválasztók (pl. a kiszűrt töltelékszó helyén: „46-oson, , MOD”) egy határrá olvadnak
  raw0.forEach(t => {
    const sep = t === '|' || t === '||'
    if (sep && raw[raw.length - 1] === '|') { if (t === '||') sentEnd.add(raw.length - 1); return }
    if (t === '||') { sentEnd.add(raw.length); raw.push('|') } else raw.push(t)
  })
  const neg = negationMask(raw)
  let toks = raw.map((t, i) => (neg.has(i) ? NEG_TOK : t))
  // v2.19b 6. pont: távirati diktálás – fogszám + felszín + tömőanyag „tömés” szó nélkül is tömés
  const ins = telegraphic(toks, sentEnd)
  if (ins.length) {
    const out: string[] = [], rout: string[] = [], se = new Set<number>(), ng = new Set<number>()
    toks.forEach((t, i) => { if (sentEnd.has(i)) se.add(out.length); if (neg.has(i)) ng.add(out.length); out.push(t); rout.push(raw[i]!); const a = ins.find(x => x.after === i); if (a) { out.push(a.tok); rout.push(a.tok) } })
    toks = out
    const info: TokInfo = { toks, raw: rout, sentEnd: se, neg: ng }
    cacheTok(ck, info); return info
  }
  const info: TokInfo = { toks, raw, sentEnd, neg }
  cacheTok(ck, info)
  return info
}
const cacheTok = (k: string, v: TokInfo) => { if (TOK_CACHE.size > 800) TOK_CACHE.clear(); TOK_CACHE.set(k, v) }

/* ---------- v2.19b (gyűjtő v2.19 3. pont, B-092): tagadás – a tagadott mondatrész műveletei / anyagai / állapotai maszkolva ---------- */
const NUMW_TOK = (t: string | undefined) => !!t && (/^\d+$/.test(t) || t.startsWith('qx') || NUMW[t] !== undefined)
/** a tagadó kifejezés hatóköre a saját mondatrészére: „nem” + ige, „nem kellett”, „mégsem”, „elmaradt”, „nem történt”, „… nélkül”;
 * a javító „nem” („Nem, a 37-es.”, „Három, nem, négy tampon.”, „nem 3, hanem 5”) nem tagadás. A fogszám nem maszkolódik. */
function negationMask(toks: string[]): Set<number> {
  const out = new Set<number>()
  if (!toks.some(t => t === 'nem' || t === 'megsem' || t.startsWith('elmarad') || t.startsWith('nelkul'))) return out
  const teeth = new Set<number>(); findTeeth(toks).forEach(m => { for (let k = m.start; k <= m.end; k++) teeth.add(k) })
  // szakaszok: a „|” és a hatókört lezáró szavak („csak”, „hanem”, „de” …) között
  const segs: [number, number][] = []
  let a = 0
  for (let i = 0; i <= toks.length; i++) {
    if (i === toks.length || toks[i] === '|' || NEG_STOP.has(toks[i]!)) { if (i > a) segs.push([a, i - 1]); a = toks[i] === '|' ? i + 1 : i }
  }
  const mask = (from: number, to: number, keep: number) => { for (let k = from; k <= to; k++) if (k !== keep && !teeth.has(k) && toks[k] !== '|') out.add(k) }
  for (const [s, e] of segs) {
    for (let k = s; k <= e; k++) {
      const t = toks[k]!
      if (t === 'nem' || t === 'megsem') {
        const nx = toks[k + 1]
        if (k + 1 > e || !nx || nx === '|' || NUMW_TOK(nx) || teeth.has(k + 1) || nx === 'csak' || nx === 'is' || isMatAdj(nx)) continue
        if ((nx === 'a' || nx === 'az') && (teeth.has(k + 2) || NUMW_TOK(toks[k + 2]))) continue
        mask(s, e, k); break
      }
      if (t.startsWith('elmarad')) { mask(s, e, k); break }
      if (t.startsWith('nelkul')) { let b = k - 1; while (b >= s && b >= k - 2 && !teeth.has(b)) { out.add(b); b-- } }
    }
  }
  return out
}

/* ---------- v2.19b (gyűjtő v2.19 6. pont): távirati diktálás ---------- */
const FILL_MAT = /^(kompozit|gradia|uvegionomer|glasionomer|glasszionomer|ionomer|amalgam|kompomer)/
/** a mondatban álló, kezelést jelentő szó (ekkor nem kell a „tömés” beillesztése) */
const OP_WORD = /^(tom|ideiglenes|gyoker|koron|huz|kihuz|extrak|csap|hid|inlay|onlay|betet|felepit|barazdazar|lezar|zar|polir|fogko|depural|rontgen|rtg|lenyomat|cementez|varr|implant|kontroll|konzult|preparal|csiszol|trepan|csatorn|feher|kuret|regi)/
const SURF_TOK = /^(mezi|mesi|diszt|dist|okklu|occlu|inciz|incis|veszt|vest|bukk|bucc|labial|lingv|lingu|palat)/
/** „Fog harminchat, MO, kompozit.” → a tömőanyag után „tomes”; „Fog harminchat, MO.” (anyag és „tömés” szó nélkül) → „tomesq” (⚠ megerősítéssel) */
function telegraphic(toks: string[], sentEnd: Set<number>): { after: number; tok: string }[] {
  const out: { after: number; tok: string }[] = []
  if (!toks.some(t => FILL_MAT.test(t) || /^[modvbli]{2,5}$/.test(t) || SURF_TOK.test(t))) return out
  const ms = findTeeth(toks)
  let a = 0
  for (let i = 0; i <= toks.length; i++) {
    if (i < toks.length && !sentEnd.has(i)) continue
    const b = i - 1
    const inS = ms.filter(m => m.start >= a && m.start <= b)
    const idx = new Set<number>(); inS.forEach(m => { for (let k = m.start; k <= m.end; k++) idx.add(k) })
    const words = []; for (let k = a; k <= b; k++) if (toks[k] !== '|' && !idx.has(k)) words.push(k)
    const surf = inS.some(m => m.abbr?.length) || words.some(k => SURF_TOK.test(toks[k]!) || (/^[modvbl]{2,5}$/.test(toks[k]!) && !['db', 'ml', 'dl'].includes(toks[k]!)))
    const op = words.some(k => OP_WORD.test(toks[k]!) || toks[k] === NEG_TOK)
    if (inS.length && surf && !op) {
      const mat = words.filter(k => FILL_MAT.test(toks[k]!))
      if (mat.length) out.push({ after: mat[mat.length - 1]!, tok: 'tomes' })
      // anyag és „tömés” szó nélkül csak a rágófelszínt érintő (M / O / D) felszínnel, más szó nélkül – a bukkális / lingvális (parodontális mérés) nem
      else if ((inS.some(m => m.abbr?.length) || words.some(k => /^(mezi|mesi|diszt|dist|okklu|occlu|inciz|incis)/.test(toks[k]!))) && words.every(k => /^(a|az|fog|foga|fogon|es|jo|na|szoval|meg|is|[modi]{2,5})$/.test(toks[k]!) || /^(mezi|mesi|diszt|dist|okklu|occlu|inciz|incis)/.test(toks[k]!))) out.push({ after: Math.max(...inS.map(m => m.end), ...words), tok: 'tomesq' })
    }
    a = i + 1
  }
  return out
}
/** v2.19b 6. pont 6., 8. pont 2.: a kimondott „tömés” szó nélkül / befejezett alakból következtetett tételek tokenjei (⚠ megerősítéssel) */
export const INFERRED_TOK = (t: string) => t === 'tomesq' || PERFECT_TOK.test(t)

export function kwPartMatch(tok: string | undefined, part: string) {
  if (!tok || !part) return false
  if (part.endsWith('*')) return tok.startsWith(part.slice(0, -1))
  if (part.length >= 5) return tok.startsWith(part)
  return tok === part
}
/** több szavas kulcsszó is lehet; a visszatérési érték az illeszkedő szavak száma */
export function kwMatchAt(toks: string[], i: number, kw: string) {
  const parts = norm(kw).trim().split(/\s+/)
  for (let k = 0; k < parts.length; k++) if (!kwPartMatch(toks[i + k], parts[k]!)) return 0
  return parts.length
}
export const anyKw = (toks: string[], i: number, list?: string[]) => (list || []).some(kw => kwMatchAt(toks, i, kw) > 0)

export function numVal(tok: string | undefined): number | null {
  if (!tok) return null
  if (/^\d+$/.test(tok)) return parseInt(tok, 10)
  if (tok.startsWith('qx')) return decodeDecimal(tok)
  return NUMW[tok] ?? null
}

/* ---------- Fogszám-felismerés ---------- */
const ORD = ['egyes', 'kettes', 'harmas', 'negyes', 'otos', 'hatos', 'hetes', 'nyolcas']
const TENS = ['tizen', 'huszon', 'harminc', 'negyven', 'otven', 'hatvan', 'hetven', 'nyolcvan']
const ROMAN: Record<string, number> = { i: 1, ii: 2, iii: 3, iv: 4, v: 5 }
const SUFFIX_RE = /^(os|es|as|ast|est|ost|osre|esre|asra|osra|osnal|esnel|asnal|osat|eset|asat|oson|esen|ason|on|en|an|tol|tal|ig|estol|ostol|astol|estul|ostul|astul|esig|osig|asig|osbol|esbol|asbol|osrol|esrol|asrol|oshoz|eshez|ashoz|osnak|esnek|asnak)$/

export function ordinalOf(tok: string | undefined): number | null {
  if (!tok) return null
  for (let i = 0; i < ORD.length; i++) if (tok.startsWith(ORD[i]!) && tok.length - ORD[i]!.length <= 4) return i + 1
  return null
}
/** „tizenhatos” = 16, „otvenotos” = 55 */
function fdiWord(tok: string): number | null {
  for (let t = 0; t < TENS.length; t++) {
    if (!tok.startsWith(TENS[t]!)) continue
    const u = ordinalOf(tok.slice(TENS[t]!.length))
    if (u) { const n = (t + 1) * 10 + u; return validTooth(n) ? n : null }
  }
  return null
}
const ABBR_MAP: Record<string, Surface> = { m: 'M', o: 'O', d: 'D', v: 'V', b: 'V', l: 'L', i: 'O' }
// v2.20 5. pont 3a.: az önálló B betű csak közvetlenül a fogszám és a tömés között felszín (rewriteV220), máshol nem
const ABBR_BLACK = new Set(['b', 'db', 'ml', 'mi', 'dl', 'ii', 'iii', 'iv', 'v', 'i', 'l'])
function abbrev(tok: string | undefined): Surface[] | null {
  if (!tok || ABBR_BLACK.has(tok) || !/^[modvbli]{1,5}$/.test(tok)) return null
  const out = new Set<Surface>(); for (const c of tok) out.add(ABBR_MAP[c]!)
  return [...out]
}
// v2.19b 9. pont 1.: „lent balra”, „alul jobbra” (és fordított sorrendben) – mint „bal alsó / jobb felső”
const isSide = (t: string | undefined) => (t === 'jobb' || t === 'jobbra' || t === 'jobbrol' || !!t?.startsWith('jobboldal') ? 'R' : t === 'bal' || t === 'balra' || t === 'balrol' || !!t?.startsWith('baloldal') ? 'L' : null)
const isJaw = (t: string | undefined) => (t?.startsWith('felso') || t === 'fent' || t === 'felul' ? 'U' : t?.startsWith('also') || t === 'lent' || t === 'alul' ? 'D' : null)

/** a fogszám utáni rövidítés vessző után is a fogé („fog huszonöt, MO kompozit tömés”) – de csak többbetűs (MO, MOD, DO), az egybetűs túl félreérthető */
function abbrevAfter(toks: string[], end: number): { ab: Surface[]; end: number } | null {
  const a = abbrev(toks[end + 1]); if (a) return { ab: a, end: end + 1 }
  if (toks[end + 1] === '|' && (toks[end + 2] || '').length >= 2) { const b = abbrev(toks[end + 2]); if (b) return { ab: b, end: end + 2 } }
  // v2.19b 6. pont 3.: töltelékszó a vessző után („a 36-os, az MO, kompozit”)
  if (toks[end + 1] === '|' && /^(az|a|ugye|szoval|na|jo)$/.test(toks[end + 2] || '') && (toks[end + 3] || '').length >= 2) { const b = abbrev(toks[end + 3]); if (b) return { ab: b, end: end + 3 } }
  return null
}
export interface ToothMention { n: number; start: number; end: number; abbr?: Surface[] }

/* v2.7 4. pont: rag nélküli fogszám („fog 36”, „fog harminchat”, „36 fog”) */
/** a „fog” szó és ragozott alakjai (nem a „fogkő”, „foghúzás” stb.) */
const FOG_WORD = /^(?:tej)?fog(?:a|at|on|nal|ra|rol|hoz|ban|ba|bol|nak|ig|rul)?$/
export const isFogWord = (t: string | undefined) => !!t && FOG_WORD.test(t)
const CARD_UNITS: Record<string, number> = { egy: 1, ket: 2, ketto: 2, harom: 3, negy: 4, ot: 5, hat: 6, het: 7, nyolc: 8 }
/** rag nélküli számnév fogszámként: „harminchat” = 36 (csak érvényes FDI-szám) */
export function cardinalTooth(tok: string | undefined): number | null {
  if (!tok) return null
  for (let t = 0; t < TENS.length; t++) {
    if (!tok.startsWith(TENS[t]!)) continue
    const u = CARD_UNITS[tok.slice(TENS[t]!.length)]
    if (u) { const n = (t + 1) * 10 + u; return validTooth(n) ? n : null }
  }
  return null
}
/** v2.11 2. pont (e): „tizennégytől” = 14 (-tól), „tizenhatig” = 16 (-ig) */
export function rangeCardinal(tok: string | undefined): { n: number; from: boolean; to: boolean } | null {
  if (!tok) return null
  const m = /^(.+?)(tol|tal|tul|ig)$/.exec(tok); if (!m) return null
  const n = cardinalTooth(m[1]!); if (!n) return null
  return { n, from: m[2] !== 'ig', to: m[2] === 'ig' }
}
/** mértékegység, időtartam, pénz a szám után – ilyenkor a szám nem fogszám */
const UNIT_AFTER = /^(?:ml|db|darab\w*|adag\w*|ampull\w*|kapszul\w*|tampon\w*|perc\w*|ora\w*|nap\w*|het|hetet|heten|hettel|honap\w*|ev|eve|evet|even|ezer\w*|forint\w*|ft|szazalek\w*|szor|szer|x|mg|g|cm|mm|mulva)$/
const MONTHS = /^(januar|februar|marcius|aprilis|majus|junius|julius|augusztus|szeptember|oktober|november|december)/
/** a rag nélküli, „fog” szó nélküli szám („36, okkluzális tömés”) környezete: a saját mondatrésze; ha ott egyedül áll, a következő mondatrész is */
export interface BareToothCtx { types?: TreatmentType[]; items?: Item[] }
function bareToothOk(toks: string[], i: number, ctx: BareToothCtx): boolean {
  const nx = toks[i + 1], pv = toks[i - 1]
  if ((nx && nx !== '|' && UNIT_AFTER.test(nx)) || (pv && (MONTHS.test(pv) || /^\d+$/.test(pv) || pv.startsWith('qx')))) return false
  let a = i; while (a > 0 && toks[a - 1] !== '|') a--
  let b = i; while (b < toks.length - 1 && toks[b + 1] !== '|') b++
  // B-040: a mondatvégi elválasztó után nincs több szó („25.” → ['25', '|']) – a vizsgált szakasz nem lóghat túl a szövegen
  if (a === i && b === i && toks[i + 1] === '|' && i + 2 < toks.length) { b = i + 2; while (b < toks.length - 1 && toks[b + 1] !== '|') b++ }
  let op = false
  for (let k = a; k <= b; k++) {
    if (k === i || toks[k] === '|') continue
    if (ctx.items?.some(it => (it.kw || []).some(kw => kwMatchAt(toks, k, kw) > 0))) return false
    if (UNIT_AFTER.test(toks[k]!) && numVal(toks[k - 1]) !== null) return false
    if (surfaceWord(toks, k) || (k === i + 1 && abbrev(toks[k])) || ctx.types?.some(t => anyKw(toks, k, t.kw))) op = true
  }
  return op
}

/* ---------- v2.25 (gyűjtő v2.25 5. pont 3., B-139): a szám minden alakja egyenértékű ---------- */
const CARD_SUF = /^(?:|re|ra|nel|nal|en|on|et|ot|at|hez|hoz|bol|rol)$/
/** „hét”, „hétnél” → 7 (1–8) */
export function cardPos(tok: string | undefined): number | null {
  if (!tok) return null
  for (const [w, n] of Object.entries(CARD_UNITS)) if (w !== 'ket' && tok.startsWith(w) && CARD_SUF.test(tok.slice(w.length)) && !(w === 'egy' && tok === 'egyen')) return n
  return null
}
/** közvetlenül előtte teljes kvadráns áll (oldal és állcsont) */
function afterQuadrant(toks: string[], i: number): boolean {
  let side = false, jaw = false
  for (let j = i - 1; j >= Math.max(0, i - 3); j--) {
    if (isSide(toks[j])) side = true; else if (isJaw(toks[j])) jaw = true; else if (!/^(?:a|az|fog|oldalon|oldali)$/.test(toks[j]!)) break
    if (side && jaw) return true
  }
  return false
}
/** a szám után mértékegység vagy anyag áll – mennyiség, nem pozíció („jobb alsó, két ampulla”) */
const countAfter = (toks: string[], i: number, items?: Item[]) => {
  const nx = toks[i + 1]; if (!nx || nx === '|') return false
  return UNIT_AFTER.test(nx) || /^(?:mulva|napos|hetes|csatorna|reteg|gez|tampon|ampull|karpul|injekc|tu$|csucs)/.test(nx) || !!items?.some(it => (it.kw || []).some(kw => !/^(?:kompozit|gradia|uvegion|ionomer|ideiglenes|flow|folyekony)/.test(norm(kw)) && kwMatchAt(toks, i + 1, kw) > 0))
}

/** a szövegben elhangzó fogak (FDI-szám, „tizenhatos”, „jobb felső hatos”, „bal alsó római hármas”, „tejfog”) */
export function findTeeth(toks: string[], opts: { wisdomAll?: boolean; ctx?: BareToothCtx; /** v2.19b: tejfogazatú (gyermek) páciens – a betűjel „tejfog” szó nélkül is */ primary?: boolean } = {}): ToothMention[] {
  const out: ToothMention[] = []
  const used = new Set<number>()
  for (let i = 0; i < toks.length; i++) {
    const tk = toks[i]!
    if (tk === '|' || used.has(i)) continue
    // 1) számjegyes FDI: „36-os”, „36 os fog”, „46-osra”, „13-tól”, „36 MO”
    let digitUnit: number | null = null
    if (/^\d+$/.test(tk)) {
      const n = parseInt(tk, 10)
      // B-029: számjeggyel mondott pozíció a kvadráns után („jobb felső 6-os”, „tejfog jobb felső 4-es”) – lent, a 3) pontban
      if (!validTooth(n) && n >= 1 && n <= 8 && tk.length === 1) digitUnit = n
      else if (!validTooth(n)) continue
    }
    if (/^\d+$/.test(tk) && digitUnit === null) {
      const n = parseInt(tk, 10)
      const nx = toks[i + 1] || '', nx2 = toks[i + 2] || ''
      // v2.11b 9. pont 2.: mértékegység előtt a szám nem fogszám („munkahossz 21 mm”, „huszonegy milliméter”)
      if (/^(mm|millimeter\w*|milli|cm|centimeter\w*)$/.test(nx)) continue
      let end = -1
      if (SUFFIX_RE.test(nx)) end = i + 1
      else if (isFogWord(nx)) end = i + 1
      else if (abbrev(nx)) end = i
      // v2.20: „37 A3 kompozit tömés” – a fogszín előtti kétjegyű szám fogszám
      else if (SHADE_TOK.test(nx)) end = i
      // v2.7 4. pont: „fog 36” (a „fog” szó előtte), illetve „36, okkluzális tömés” (művelet / felszín mellett, anyag és mértékegység nélkül)
      else if (isFogWord(toks[i - 1]) || (opts.ctx && bareToothOk(toks, i, opts.ctx))) end = i
      if (end < 0) continue
      if (end === i + 1 && isFogWord(nx2)) end = i + 2
      const ab = abbrev(toks[end + 1]) || (end === i ? abbrev(nx) : null)
      if (ab) end = end === i ? i + 1 : end + 1
      else { const aa = abbrevAfter(toks, end); if (aa) { out.push({ n, start: i, end: aa.end, abbr: aa.ab }); for (let k = i; k <= aa.end; k++) used.add(k); continue } }
      out.push({ n, start: i, end, abbr: ab || undefined })
      for (let k = i; k <= end; k++) used.add(k)
      continue
    }
    // 2) szóval mondott FDI-szám: „tizenhatos”, „harminchatost”
    const fw = /^(mm|millimeter\w*|milli|cm|centimeter\w*)$/.test(toks[i + 1] || '') ? null : fdiWord(tk)
    if (fw) {
      let end = i
      // v2.19b: csak a „fog” szó (és ragozott alakjai) – a „fogkő…”, „foghúzás” nem a fogszám része („a negyvenhatoson fogkő van”)
      if (isFogWord(toks[i + 1]) || /^(tej)?fogak/.test(toks[i + 1] || '')) end = i + 1
      const ab = abbrev(toks[end + 1]); if (ab) end++
      else { const aa = abbrevAfter(toks, end); if (aa) { out.push({ n: fw, start: i, end: aa.end, abbr: aa.ab }); for (let k = i; k <= aa.end; k++) used.add(k); continue } }
      out.push({ n: fw, start: i, end, abbr: ab || undefined })
      for (let k = i; k <= end; k++) used.add(k)
      continue
    }
    // 2/b) v2.11 2. pont (e): fogtartomány számnévvel – „tizennégytől tizenhatig” (csak párban: -tól … -ig)
    const rc = rangeCardinal(tk)
    if (rc && rc.from && toks.slice(i + 1, i + 4).some(t => rangeCardinal(t)?.to || (fdiWord(t) !== null && /ig$/.test(t)))) { out.push({ n: rc.n, start: i, end: i }); used.add(i); continue }
    if (rc && rc.to && toks.slice(Math.max(0, i - 3), i).some(t => rangeCardinal(t)?.from || (fdiWord(t) !== null && /(tol|tal|tul)$/.test(t)))) { out.push({ n: rc.n, start: i, end: i }); used.add(i); continue }
    // 2a) v2.7 4. pont: rag nélküli számnév a „fog” szó mellett: „fog harminchat”, „harminchat fog”
    // v2.25: „harminchét, tömés” – a „fog” szó nélkül is, ugyanazzal a feltétellel, mint a számjegy
    const cw = cardinalTooth(tk)
    if (cw && (isFogWord(toks[i - 1]) || isFogWord(toks[i + 1]) || (opts.ctx && !toks.some(t => /^(?:hianyz|ep$|epek$|szuvas|tomott|gyokerkezelt|retin|lazult|tobbi)/.test(t)) && !countAfter(toks, i, opts.ctx.items) && bareToothOk(toks, i, opts.ctx)))) {
      let end = isFogWord(toks[i + 1]) ? i + 1 : i
      const ab = abbrev(toks[end + 1]); if (ab) end++
      out.push({ n: cw, start: i, end, abbr: ab || undefined })
      for (let k = i; k <= end; k++) used.add(k)
      continue
    }
    // 2b) bölcsességfog: „jobb alsó bölcsességfog” = 48; oldal és állcsont nélkül (csak státusznál) mind a négy: 18, 28, 38, 48
    if (tk.startsWith('bolcsessegfog') || (tk.startsWith('bolcsesseg') && (toks[i + 1] || '').startsWith('fog'))) {
      let side: string | null = null, jaw: string | null = null, first = i
      for (let j = i - 1; j >= Math.max(0, i - 4) && toks[j] !== '|'; j--) {
        const sd = isSide(toks[j]), w = isJaw(toks[j])
        if (sd && !side) { side = sd; first = j } else if (w && !jaw) { jaw = w; first = j } else if (side && jaw) break
      }
      const end = tk.startsWith('bolcsessegfog') ? i : i + 1
      const qs = side && jaw ? [side === 'R' ? (jaw === 'U' ? 1 : 4) : jaw === 'U' ? 2 : 3]
        : side ? (side === 'R' ? [1, 4] : [2, 3]) : jaw ? (jaw === 'U' ? [1, 2] : [4, 3]) : opts.wisdomAll ? [1, 2, 3, 4] : []
      if (qs.length && (side || jaw || opts.wisdomAll)) {
        qs.forEach(q => out.push({ n: q * 10 + 8, start: first, end }))
        for (let k = first; k <= end; k++) used.add(k)
        i = end
        continue
      }
    }
    // 3) oldal + állcsont + sorszám (Zsigmondy-féle szokás): „jobb felső hatos”, „felső jobb hatos”, „bal alsó római hármas”
    let ordIdx = -1, unit: number | null = null, roman = false, letter = false
    if (digitUnit !== null) { ordIdx = SUFFIX_RE.test(toks[i + 1] || '') ? i + 1 : i; unit = digitUnit }
    else if (tk === 'romai' && ordinalOf(toks[i + 1])) { ordIdx = i + 1; unit = ordinalOf(toks[i + 1]); roman = true }
    else if (ROMAN[tk] && SUFFIX_RE.test(toks[i + 1] || '')) { ordIdx = i + 1; unit = ROMAN[tk]!; roman = true }
    // v2.19b 9. pont 2.: a tejfog betűjele (A–E) a kvadráns után, a „tejfog” szó mellett (vagy tejfogazatú páciensnél): „jobb alsó D tejfog” = 84
    else if (/^[a-e]$/.test(tk) && ((toks[i + 1] || '').startsWith('tejfog') || (opts.primary && tk !== 'a' && !ordinalOf(toks[i + 1])))) { ordIdx = i; unit = 'abcde'.indexOf(tk) + 1; roman = true; letter = true }
    else if (ordinalOf(tk)) { ordIdx = i; unit = ordinalOf(tk) }
    // v2.25 5. pont 3. (B-139): a közvetlenül a kvadráns után mondott tőszámnév is pozíció („bal lent hét” = 37), mértékegység és anyag előtt nem
    else if (cardPos(tk) && afterQuadrant(toks, i) && !countAfter(toks, i, opts.ctx?.items)) { ordIdx = i; unit = cardPos(tk) }
    if (unit === null) continue
    if (digitUnit !== null && ordIdx === i && countAfter(toks, i, opts.ctx?.items)) continue
    let side: string | null = null, jaw: string | null = null, first = i
    for (let j = i - 1; j >= Math.max(0, i - 4) && toks[j] !== '|'; j--) {
      const s = isSide(toks[j]), w = isJaw(toks[j])
      if (s && !side) { side = s; first = j } else if (w && !jaw) { jaw = w; first = j } else if (side && jaw) break
    }
    // v2.19b 9. pont 1.: a kvadráns a sorszám után is („kivettem a nyolcast alul balra”)
    let after = -1
    if ((!side || !jaw) && !letter && digitUnit === null) {
      let s2 = side, w2 = jaw
      for (let j = ordIdx + 1; j <= ordIdx + 3 && j < toks.length && toks[j] !== '|'; j++) {
        const s = isSide(toks[j]), w = isJaw(toks[j])
        if (s && !s2) { s2 = s; after = j } else if (w && !w2) { w2 = w; after = j } else if (!s && !w && toks[j] !== 'a') break
      }
      if (s2 && w2) { side = s2; jaw = w2 } else after = -1
    }
    if (!side || !jaw) continue
    let end = Math.max(ordIdx, after)
    let primary = roman
    for (let k = ordIdx + 1; k <= ordIdx + 2 && k < toks.length; k++) if (toks[k]!.startsWith('tejfog')) { primary = true; end = Math.max(end, k); break }
    // B-029: a „tejfog” a kvadráns előtt, akár vesszővel elválasztva („Tejfog, jobb felső 4-es”)
    if (!primary) { let k = first - 1; if (toks[k] === '|') k--; if (k >= 0 && k >= first - 3 && toks[k]!.startsWith('tejfog')) { primary = true; first = k } }
    if (!primary && (isFogWord(toks[end + 1]) || /^fogak/.test(toks[end + 1] || ''))) end++
    let q = side === 'R' ? (jaw === 'U' ? 1 : 4) : jaw === 'U' ? 2 : 3
    if (primary) { if (unit > 5) continue; q += 4 }
    const n = q * 10 + unit
    if (!validTooth(n)) continue
    // v2.19b: a kvadránssal mondott fog utáni felszín-rövidítés is a fogé („Bal alsó hatos, MOD.”)
    const qa = abbrev(toks[end + 1]) ? { ab: abbrev(toks[end + 1])!, end: end + 1 } : abbrevAfter(toks, end)
    if (qa) { out.push({ n, start: first, end: qa.end, abbr: qa.ab }); for (let k = first; k <= qa.end; k++) used.add(k); i = qa.end; continue }
    out.push({ n, start: first, end })
    for (let k = first; k <= end; k++) used.add(k)
    i = end
  }
  return out.sort((a, b) => a.start - b.start)
}

/* ---------- B-050: érvénytelen (nem FDI) fogszám – számjeggyel és szóval ---------- */
export interface InvalidTooth { n: number; start: number; end: number }
const TENS_W = ['tizen', 'huszon', 'harminc', 'negyven', 'otven', 'hatvan', 'hetven', 'nyolcvan']
/**
 * a „fog” szó mellett vagy fogszám-raggal mondott, de nem létező fogszám: „fog 29”, „19-es”, „59-es fog”, „fog tizenkilenc”,
 * „tizenkilences”, „huszonkilenc fog”. A kerek tízes (húsz, harminc) és a mértékegység előtti szám nem számít.
 */
export function invalidTeeth(toks: string[]): InvalidTooth[] {
  const out: InvalidTooth[] = []
  toks.forEach((t, i) => {
    const nx = toks[i + 1] || '', pv = toks[i - 1] || ''
    if (/^\d{2}$/.test(t)) {
      const n = Number(t); if (n < 11 || n > 89 || validTooth(n)) return
      if (/^(os|es|as|ast|est|ost|osnal|esnel|asnal|oson|esen|ason|fog\w*)$/.test(nx) || /^fog\w{0,3}$/.test(pv)) out.push({ n, start: i, end: i })
      return
    }
    if (!TENS_W.some(w => t.startsWith(w))) return
    const n = wordNumber(t)
    if (n === null || n < 11 || n > 89 || n % 10 === 0 || validTooth(n) || (nx && nx !== '|' && UNIT_AFTER.test(nx))) return
    // rag nélküli számnév csak a „fog” szó mellett; a képzős alak („tizenkilences”) önmagában is fogszám
    if (isFogWord(pv) || isFogWord(nx) || /(?:es|os|as)(?:t|nal|nel|on|en|ra|re|rol|tol|ig)?$/.test(t)) out.push({ n, start: i, end: isFogWord(nx) ? i + 1 : i })
  })
  return out
}

/* ---------- v2.11 2. pont (e): fogtartomány ---------- */
export interface ToothRangeHit { from: number; to: number; teeth: number[]; start: number; end: number }
const isFromTok = (t: string | undefined) => !!t && /(tol|tal|tul)$/.test(t)
const isToTok = (t: string | undefined) => !!t && /ig$/.test(t)
/** „14-től 16-ig”, „tizennégytől tizenhatig”, „a 34-estől a 36-osig”, „14–16” – a tartomány az ív sorrendjében (kvadránson át is: 12–22) */
export function findRanges(toks: string[], mentions: ToothMention[]): ToothRangeHit[] {
  const out: ToothRangeHit[] = []
  for (let k = 0; k + 1 < mentions.length; k++) {
    const m = mentions[k]!, nx = mentions[k + 1]!
    if (!isFromTok(toks[m.end]) || !isToTok(toks[nx.end])) continue
    const between = toks.slice(m.end + 1, nx.start)
    if (between.length > 2 || between.includes('|')) continue
    const r = toothRange(m.n, nx.n); if (!r || r.length < 2) continue
    const teeth = toothRangeOrdered(m.n, nx.n, r)
    out.push({ from: m.n, to: nx.n, teeth, start: m.start, end: nx.end }); k++
  }
  return out
}
const toothRangeOrdered = (a: number, _b: number, r: number[]) => (r[0] === a ? r : [...r].reverse())

/* ---------- v2.19b (gyűjtő v2.19 5. pont): felsorolt fogak ---------- */
const LIST_FILL = /^(a|az|es|meg|valamint|illetve|is|fog|foga|fogon|fogak|fogakon|tejfog)$/
/**
 * a felsorolások: a mondaton belül vesszővel elválasztott, csak fogszámot tartalmazó mondatrészek és az őket követő mondatrész fogai,
 * illetve az egy mondatrészben („és”-sel) együtt említett fogak – a közös művelet / felszín / állapot mindegyiké
 */
export function listGroups(toks: string[], mentions: ToothMention[], sentEnd: Set<number>): ToothMention[][] {
  const out: ToothMention[][] = []
  let cur: ToothMention[] = [], prevOnly = false, from = 0
  const close = () => { if (cur.length) out.push(cur); cur = [] }
  for (let i = 0; i <= toks.length; i++) {
    if (i < toks.length && toks[i] !== '|') continue
    const ms = mentions.filter(m => m.start >= from && m.start < i)
    if (ms.length) {
      const idx = new Set<number>(); ms.forEach(m => { for (let k = m.start; k <= m.end; k++) idx.add(k) })
      let only = true
      for (let k = from + futureLead(toks, from, ms[0]!.start); k < i; k++) if (!idx.has(k) && !LIST_FILL.test(toks[k]!)) { only = false; break }
      const sepBefore = from - 1
      // a pontosító mondatrész („Fog 21, nem a 22-es, tömés”) nem felsorolás
      const corr = toks.slice(from, i).some(t => /^(nem|hanem|helyett|vagyis|azaz|helyesen|megsem|megis)$/.test(t))
      if (cur.length && prevOnly && !corr && !sentEnd.has(sepBefore)) cur.push(...ms)
      else { close(); cur = [...ms] }
      prevOnly = only
      if (!only) close()
    } else if (i > from) { close(); prevOnly = false }
    from = i + 1
  }
  close()
  return out
}

/* ---------- v2.11: kezeléstípus kulcsszava a szóhatáron (notAfter / notBefore) ---------- */
/** a típus ponton illeszkedő legjobb kulcsszava (szóhossz, betűhossz), a notAfter / notBefore feltétellel; a kikapcsolt csoport tétele nem illeszkedik (v2.19a) */
function typeKwAt(toks: string[], i: number, t: TreatmentType): { sp: number; sc: number } {
  if (t.off) return { sp: 0, sc: 0 }
  let sp = 0, sc = 0
  for (const kw of t.kw || []) { const s = kwMatchAt(toks, i, kw); if (!s) continue; const c = norm(kw).replace(/[*\s]/g, '').length; if (c > sc) { sc = c; sp = s } }
  if (!sp) return { sp: 0, sc: 0 }
  if (t.notAfter && i > 0 && anyKw(toks, i - 1, t.notAfter)) return { sp: 0, sc: 0 }
  if (t.notBefore && anyKw(toks, i + sp, t.notBefore)) return { sp: 0, sc: 0 }
  return { sp, sc }
}
export function typeHitAt(toks: string[], i: number, types: TreatmentType[]): TreatmentType[] {
  const hits = types.filter(t => typeKwAt(toks, i, t).sp > 0)
  if (hits.length === 0 || !types.some(t => t.v219)) return hits
  // v2.19a (gyűjtő v2.19 11. pont 6.): a díjlista új tételeinél a konkrétabb (hosszabb, a szót lefedő) kulcsszó nyer – „korona eltávolítása”
  // nem koronaelőkészítés, „ideiglenes gyökértömés” nem végleges gyökértömés. Csak ha az egyik fél új tétel: a meglévő típusok egymás közti viselkedése változatlan.
  return hits.filter(t => {
    const mine = typeKwAt(toks, i, t).sc
    for (let j = Math.max(0, i - 3); j <= i; j++) for (const u of types) {
      if (u === t || !(u.v219 || t.v219)) continue
      const b = typeKwAt(toks, j, u)
      if (b.sp && j + b.sp > i && b.sc > mine && (b.sp > 1 || j === i)) return false
    }
    return true
  })
}
/** a ponton illeszkedő leghosszabb kezeléstípus-kulcsszó hossza és szóhossza (az anyag-kulcsszóval való összevetéshez) */
function typeKwScore(toks: string[], i: number, types: TreatmentType[]): { sc: number; span: number } {
  let best = { sc: 0, span: 0 }
  typeHitAt(toks, i, types).forEach(t => (t.kw || []).forEach(kw => { const sp = kwMatchAt(toks, i, kw); if (sp) { const sc = norm(kw).replace(/[*\s]/g, '').length; if (sc > best.sc) best = { sc, span: sp } } }))
  return best
}

/* ---------- Fogfelszínek ---------- */
const SURF_STEMS: [string, Surface][] = [
  ['mezi', 'M'], ['mesi', 'M'], ['diszt', 'D'], ['dist', 'D'],
  ['okklu', 'O'], ['occlu', 'O'], ['inciz', 'O'], ['incis', 'O'], ['metszoel', 'O'], ['ragofel', 'O'],
  ['veszt', 'V'], ['vest', 'V'], ['bukk', 'V'], ['bucc', 'V'], ['labial', 'V'],
  ['lingv', 'L'], ['lingu', 'L'], ['palat', 'L'], ['oralis', 'L'], ['oralisan', 'L'],
]
function surfaceWord(toks: string[], i: number): { s: Surface; span: number } | null {
  const t = toks[i]
  if (!t) return null
  if (t === 'rago' && /^(felsz|felul)/.test(toks[i + 1] || '')) return { s: 'O', span: 2 }
  for (const [stem, s] of SURF_STEMS) if (t.startsWith(stem)) return { s, span: 1 }
  return null
}

export interface ParseResult {
  teeth: number[]
  surfaces: SurfaceMap
  orphanSurfaces: Surface[]
  types: string[]
  /** a diktált teljes mennyiség anyagonként */
  qty: Record<string, number>
  /** „még / plusz N”, amikor előtte nem hangzott el szám: a csomag szerinti mennyiséghez adandó többlet */
  rel: Record<string, number>
  offDentition: number[]
  /** B-041: a művelet jelzőjeként említett anyag („kompozit tömés”) – mennyiség nélkül, a qty-be nem kerül (a kezelés anyagát a csomag adja) */
  typeMat?: string[]
  /** v2.20 (B-105): a következő alkalomra mondott anyagok (ma nem fogynak) */
  nextMats?: string[]
}

/** mennyiségjelző és töltelékszavak a szám és az anyagnév között */
const FILLER = new Set(['darab', 'darabot', 'db', 'adag', 'adagot', 'par', 'part', 'ml', 'kerek', 'kell', 'kellett', 'hasznaltam', 'hasznaltunk', 'ment', 'fogyott', 'el', 'ebbol', 'abbol', 'osszesen', 'kb', 'korulbelul', 'kerem', 'felhasznaltam', 'tettem', 'bele', 'rament', 'elment', 'szoval'])
const REL_WORDS = new Set(['meg', 'plusz', 'pluszban', 'tovabbi', 'ujabb'])
/** az anyagnév után álló szám csak akkor mennyiség, ha mértékegység, ige vagy tagmondatvég követi */
const afterNumOk = (t: string | undefined) => !t || t === '|' || FILLER.has(t) || REL_WORDS.has(t) || /^(ot|et|at|ast|est|ost)$/.test(t)

interface ParseCtx { types: TreatmentType[]; items: Item[] }

/** v2.20 4. pont 9.: a diktált fogszínek (a korona / híd / héj mondatáé csak a saját mondatában érvényes) */
interface ShadeHit { i: number; shade: string; sent: number; prosth: boolean; sentOf: number[]; /** v2.25 (B-136): a fog szakasza (a legutóbb említett fog sorszáma) */ sec: number; secOf: number[] }
function shadeMentions(toks: string[], sentEnd: Set<number>, mentions: ToothMention[] = []): ShadeHit[] {
  if (!toks.some(t => SHADE_TOK.test(t))) return []
  const sentOf: number[] = []; let s = 0
  toks.forEach((_, i) => { sentOf[i] = s; if (sentEnd.has(i)) s++ })
  const secOf = toks.map((_, i) => mentions.filter(m => m.start <= i).length)
  return toks.flatMap((t, i) => { const shade = shadeOfTok(t); return shade ? [{ i, shade, sec: secOf[i]!, secOf, sent: sentOf[i]!, prosth: toks.some((w, k) => sentOf[k] === sentOf[i] && /^(koron|hid|hej|veneer|inlay|onlay)/.test(w)), sentOf }] : [] })
}
/** az i. tokenhez tartozó fogszín: a mondatban a legközelebbi; ha ott nincs, a szöveg egyetlen (nem koronához mondott) fogszíne */
function shadeNear(l: ShadeHit[], i: number): string | null {
  if (!l.length) return null
  const same = l.filter(h => h.sent === h.sentOf[i]).sort((a, b) => Math.abs(a.i - i) - Math.abs(b.i - i))
  if (same[0] && same[0].sec === same[0].secOf[i]) return same[0].shade
  // v2.25 (B-136): külön mondatban is a saját fog szakaszának színe („16-os tömés. Kompozit. A3-as fogszín. 24-es tömés. Gradia A2.”)
  const own = l.filter(h => !h.prosth && h.secOf[i]! > 0 && h.sec === h.secOf[i]).sort((a, b) => Math.abs(a.i - i) - Math.abs(b.i - i))
  if (own[0]) return own[0].shade
  if (same[0]) return same[0].shade
  const free = [...new Set(l.filter(h => !h.prosth).map(h => h.shade))]
  return free.length === 1 ? free[0]! : null
}
/** a diktált kezelési szöveg értelmezése */
export function analyze(text: string, st: ParseCtx, opts: { dentition?: Dentition } = {}): ParseResult {
  const tx = tokenizeX(text)
  const toks = tx.toks.slice()
  const mentions = findTeeth(toks, { ctx: st, primary: opts.dentition === 'primary' })
  const teeth = new Set<number>(mentions.map(m => m.n))
  findRanges(toks, mentions).forEach(r => r.teeth.forEach(n => teeth.add(n)))
  const toothIdx = new Set<number>()
  mentions.forEach(m => { for (let k = m.start; k <= m.end; k++) toothIdx.add(k) })
  const types = new Set<string>(), qty: Record<string, number> = {}, typeMat = new Set<string>(), bareSec: Record<string, Set<number>> = {}, last: Record<string, { end: number; def: boolean }> = {}

  // fogfelszínek: rövidítés a fogszám után („36 MO”), vagy felszínnév a tagmondatban;
  // ha a tagmondatban nincs fog, a legutóbb említett foghoz tartozik („a rágófelszínen is tömünk”)
  const surfaces: Record<number, Set<Surface>> = {}
  const addS = (n: number, s: Surface) => { (surfaces[n] = surfaces[n] || new Set()).add(s) }
  mentions.forEach(m => m.abbr?.forEach(s => addS(m.n, s)))
  const clauseOf: number[] = []; let c = 0
  toks.forEach((t, i) => { if (t === '|') c++; clauseOf[i] = c })
  const orphan = new Set<Surface>()
  // v2.19b (gyűjtő v2.19 5. pont): felsorolt fogak („36, 37 okkluzális tömés”, „a 36-os és a 37-es fogon okkluzális …”) – a közös felszín mindegyiké,
  // kivéve ha fogonként külön felszín hangzott el („36 MO, 37 DO”)
  const groups = listGroups(toks, mentions, tx.sentEnd)
  const groupOf = (m: ToothMention) => groups.find(g => g.includes(m))
  for (let i = 0; i < toks.length; i++) {
    if (toothIdx.has(i) || toks[i] === '|') continue
    const sw = surfaceWord(toks, i); if (!sw) continue
    const same = mentions.filter(m => clauseOf[m.start] === clauseOf[i])
    let target: ToothMention | undefined
    if (same.length) target = same.slice().sort((a, b) => Math.abs(a.start - i) - Math.abs(b.start - i) || b.start - a.start)[0]
    else target = mentions.filter(m => m.start < i).pop() || mentions.find(m => m.start > i)
    const g = target ? groupOf(target) : undefined
    if (g && g.length > 1 && target!.start < i) g.filter(m => !m.abbr?.length).forEach(m => addS(m.n, sw.s))
    else if (target) addS(target.n, sw.s); else orphan.add(sw.s)
    i += sw.span - 1
  }
  // „36, 37 MO tömés”: a felsorolás utolsó fogának rövidítése a felsorolás többi (saját felszín nélküli) fogáé is
  groups.forEach(g => { const last = g[g.length - 1]!; if (g.length > 1 && last.abbr?.length && g.slice(0, -1).every(m => !m.abbr?.length)) g.slice(0, -1).forEach(m => last.abbr!.forEach(x => addS(m.n, x))) })

  // kezeléstípusok
  const typeHit = (i: number) => typeHitAt(toks, i, st.types)
  toks.forEach((_, i) => typeHit(i).forEach(t => types.add(t.id)))
  // v2.22 4. pont 2.: a kimondott varrat, szutúra sebvarrás; a varróanyag a felhasznált anyagok között (egyszer)
  const sutId = sutureType(st.types)
  let sutured = false
  if (sutId) for (let a = 0, i = 0; i <= toks.length; i++) {
    if (i < toks.length && toks[i] !== '|') continue
    const b = i - 1, own = a <= b && sutureIn(toks, a, b)
    if (a <= b && !suturesLater(toks, a, b, tx.sentEnd)) {
      if (own) types.add(sutId)
      if (own || toks.slice(a, b + 1).some((_, k) => typeHitAt(toks, a + k, st.types).some(t => t.id === sutId))) sutured = true
    }
    a = i + 1
  }
  dropVariantBase(types, st.types)
  const isTypeKw = (i: number) => typeHit(i).length > 0

  // anyagok: szavanként a leghosszabb (legkonkrétabb) kulcsszó nyer;
  // egy csoport általános eleme kiesik, ha mellette ugyanabból a csoportból konkrét típus hangzik el
  type Hit = { i: number; span: number; it: Item; sc: number; ext?: number }
  const raw: Hit[] = []
  for (let i = 0; i < toks.length; i++) {
    if (toks[i] === '|' || toothIdx.has(i)) continue
    let best: Hit | null = null
    st.items.forEach(it => (it.kw || []).forEach(kw => {
      const sp = kwMatchAt(toks, i, kw)
      if (sp) { const sc = norm(kw).replace(/[*\s]/g, '').length; if (!best || sc > best.sc) best = { i, span: sp, it, sc } }
    }))
    if (best) {
      // v2.11: a hosszabb kezeléstípus-kulcsszó elnyeli az anyagszót („varratszedés” nem varróanyag, „ideiglenes tömés”, „lenyomatvétel”, „cementezés”)
      const tk = typeKwScore(toks, i, st.types)
      if (tk.sc > (best as Hit).sc) { i += Math.max(tk.span, 1) - 1; continue }
      raw.push(best); i += (best as Hit).span - 1
    }
  }
  // v2.23 (B-122): a meglévő varrat ellenőrzéséből („varratok rendben”) nincs anyagfelhasználás
  const sutMat = sutureItem(st.items)
  for (let k = raw.length - 1; k >= 0; k--) if (raw[k]!.it.id === sutMat && existingSuture(toks, raw[k]!.i, j => !toothIdx.has(j) && typeHit(j).some(isSurgical))) raw.splice(k, 1)
  // B-121: az „ideiglenes korona” szava nem ideiglenes tömőanyag (a hosszú távú változatnál sem)
  for (let k = raw.length - 1; k >= 0; k--) if (toks[raw[k]!.i] === 'ideiglenes' && /^koron/.test(toks[raw[k]!.i + 1] || '')) raw.splice(k, 1)
  // v2.20 (B-105): a következő alkalomra mondott anyag ma nem fogy
  const fut = futureTokens(toks, tx.sentEnd), nextMats = new Set<string>()
  for (let k = raw.length - 1; k >= 0; k--) if (fut.has(raw[k]!.i)) { nextMats.add(raw[k]!.it.id); raw.splice(k, 1) }
  // v2.20 4. pont 9.: a kompozit színe a diktált fogszínt követi („Gradia A3” → A3-as kompozit)
  const shades = shadeMentions(toks, tx.sentEnd, mentions)
  const shadeItem = (i: number): Item | null => {
    const sh = shadeNear(shades, i); if (!sh) return null
    return st.items.find(x => compositeShade(x) === sh) || null
  }
  raw.forEach(h => { if (compositeShade(h.it)) h.it = shadeItem(h.i) || h.it })
  const near = (x: Hit, y: Hit) => Math.abs(x.i - y.i) <= 2 && !toks.slice(Math.min(x.i, y.i), Math.max(x.i, y.i)).includes('|')
  const kept = raw.filter(m => !(m.it.generic && raw.some(o => o !== m && !o.it.generic && o.it.group === m.it.group && near(o, m))))
  // a kiesett általános szó (pl. „mepivakain két ampulla”) a konkrét típus említéséhez tartozik
  raw.filter(m => !kept.includes(m)).forEach(m => {
    const o = kept.find(k => !k.it.generic && k.it.group === m.it.group && near(k, m))
    if (o && m.i > o.i) o.ext = Math.max(o.ext || 0, m.i + m.span - 1)
  })
  const keptIdx = new Set<number>(); kept.forEach(m => { for (let k = 0; k < m.span; k++) keptIdx.add(m.i + k) })
  // mennyiség: a kimondott szám az anyag teljes mennyisége („5 darab polírpaszta” = 5, nem a csomag + különbözet);
  // „még / plusz / további N” a csomaghoz ad hozzá; „3 helyett 5” javítás; puszta említés csak akkor 1, ha számot nem mondtak
  const abs: Record<string, number> = {}, rel: Record<string, number> = {}, bare = new Set<string>()
  const stopAt = (j: number) => toks[j] === '|' || toothIdx.has(j) || keptIdx.has(j) || isTypeKw(j)
  const put = (id: string, n: number, relative: boolean) => { if (relative) rel[id] = (rel[id] || 0) + n; else abs[id] = (abs[id] || 0) + n }
  const isRelAt = (j: number) => REL_WORDS.has(toks[j] || '')
  kept.forEach(m => {
    const it = m.it, i = m.i, span = m.span, L = last[it.id]
    const between = L ? toks.slice(L.end + 1, i) : []
    if (L && i - L.end <= 2 && !between.includes('|') && !between.some((_, k) => keptIdx.has(L.end + 1 + k))) {
      // ugyanaz az említés („érzéstelenítés két ampulla”) – ha közben szám hangzik el, az számít
      if (L.def) for (let j = i - 1; j > L.end; j--) { const n = numVal(toks[j]); if (n !== null) { bare.delete(it.id); put(it.id, n, isRelAt(j - 1)); L.def = false; break } }
      L.end = i + span - 1; return
    }
    let q: number | null = null, qAt = -1
    // B-033: „3-6-os injekció”, „3 6-os ampulla”: a képzős (-os / -es / -as) szám az anyag típusa / mérete, a mennyiség az előtte álló szám
    let lim = Math.max(0, i - 3)
    for (let j = i - 1; j >= lim; j--) {
      if (stopAt(j)) break
      const n = numVal(toks[j])
      if (n !== null && /^\d+$/.test(toks[j]!) && j + 1 < i && /^(os|es|as)$/.test(toks[j + 1]!)) { lim = Math.max(0, j - 2); continue }
      if (n !== null) { q = n; qAt = j; break }
    }
    let end = Math.max(i + span - 1, m.ext || 0)
    if (q === null && m.ext) for (let j = i + span; j <= m.ext; j++) { const n = numVal(toks[j]); if (n !== null) { q = n; qAt = j; break } }
    // szám az anyag neve után: „polírpaszta 5 darab”, „polírpasztából ötöt kérek”, „polírpasztát 5-öt”
    if (q === null) {
      for (let j = end + 1; j <= Math.min(toks.length - 1, end + 3); j++) {
        if (stopAt(j)) break
        const n = numVal(toks[j])
        if (n !== null) { if (afterNumOk(toks[j + 1])) { q = n; qAt = j; end = Math.max(end, j) } break }
        if (!FILLER.has(toks[j]!) && !REL_WORDS.has(toks[j]!)) break
      }
    }
    // javítás: „3 polírpaszta helyett 5”, „polírpasztából nem 3, hanem 5”
    for (let j = end + 1; j <= Math.min(toks.length - 2, end + 2); j++) {
      if (toks[j] === 'helyett' || toks[j] === 'hanem') { const n = numVal(toks[j + 1]); if (n !== null) { q = n; qAt = j + 1; end = j + 1 } break }
    }
    let af = end + 1; while (SHADE_TOK.test(toks[af] || '')) af++
    if (q === null && isTypeKw(af)) { typeMat.add(it.id); last[it.id] = { end, def: false }; return } // pl. „kompozit tömés” – csak a kezelést jelzi (B-041: anyagként jelölve, mennyiség nélkül)
    const def = q === null
    if (def) { bare.add(it.id); if (compositeShade(it)) (bareSec[it.id] = bareSec[it.id] || new Set()).add(mentions.filter(x => x.start <= i).length) }
    else put(it.id, q!, isRelAt(qAt - 1) || toks[qAt + 1] === 'pluszban')
    last[it.id] = { end, def }
  })
  // v2.20 4. pont 9.: az anyag nélkül mondott tömésnél is a diktált fogszín szerinti kompozit („46 MO tömés, A3.”)
  if (shades.length) toks.forEach((_, i) => {
    if (fut.has(i) || !typeHit(i).some(t => t.mats.some(m => compositeShade(st.items.find(x => x.id === m.item) || { name: '', kw: [] })))) return
    const it = shadeItem(i); if (it) typeMat.add(it.id)
  })
  // „még N” a már diktált mennyiséghez ad hozzá; ha előtte nem mondtak számot, a csomag szerintihez
  const relPkg: Record<string, number> = {}
  Object.entries(abs).forEach(([id, n]) => { qty[id] = n + (rel[id] || 0) })
  Object.entries(rel).forEach(([id, n]) => { if (abs[id] === undefined) relPkg[id] = n })
  bare.forEach(id => { if (abs[id] === undefined && rel[id] === undefined) qty[id] = Math.max(1, bareSec[id]?.size || 0) }) // v2.25 (B-136): foganként a saját fogszínű kompozit

  if (sutured) { const id = sutureItem(st.items); if (id && qty[id] === undefined && relPkg[id] === undefined) qty[id] = 1 }

  const sm: SurfaceMap = {}
  Object.entries(surfaces).forEach(([n, set]) => { sm[n] = [...set] })
  const tl = [...teeth].sort((a, b) => a - b)
  return {
    teeth: tl,
    surfaces: sm,
    orphanSurfaces: [...orphan],
    types: [...types],
    qty,
    rel: relPkg,
    offDentition: opts.dentition ? tl.filter(n => dentitionOf(n) !== opts.dentition) : [],
    typeMat: [...typeMat].filter(id => qty[id] === undefined),
    ...(nextMats.size ? { nextMats: [...nextMats] } : {}),
  }
}

/* ---------- Fogazati státusz diktálással (2.2.6) ---------- */
export const DEFAULT_STATUS_DICT: StatusDef[] = [
  { id: 'ep', name: 'ép', kw: ['ep', 'epek', 'epp'] },
  { id: 'szuvas', name: 'szuvas', kw: ['szuvas*', 'caries*', 'kariesz*'] },
  { id: 'tomott', name: 'tömött', kw: ['tomott*', 'tomes*'] },
  { id: 'gyokerkezelt', name: 'gyökérkezelt', kw: ['gyokerkezelt*', 'gyokertomott*'] },
  { id: 'korona', name: 'korona', kw: ['koron*'] },
  { id: 'hidtag', name: 'hídtag', kw: ['hidtag*'] },
  { id: 'implantatum', name: 'implantátum', kw: ['implant*'] },
  { id: 'hianyzik', name: 'hiányzik', kw: ['hianyz*', 'nincs meg', 'hianyos*', 'extrahalt*', 'kihuzott*'] },
  { id: 'gyokermaradvany', name: 'gyökérmaradvány', kw: ['gyokermaradvany*', 'radix*'] },
  // v2.11 2. pont (b): lelet / állapot kezelés közben is
  { id: 'torott', name: 'törött / repedt', kw: ['torott*', 'letort*', 'repedt*', 'repedes*', 'frakturalt*'] },
  { id: 'mozgathato', name: 'mozgatható', kw: ['mozgathato*', 'lazult*', 'lotyog*'] },
  { id: 'retinalt', name: 'retineált', kw: ['retinal*', 'retineal*', 'retencios*', 'impaktal*'] },
]

export interface StatusParse {
  teeth: Record<string, string[]>
  unparsed: string[]
  offDentition: number[]
}

/** teljes fogazati státusz értelmezése („16-os hiányzik, 26-os korona, 13-tól 23-ig ép, a többi ép”) */
/** v2.19b 4. pont: az eltávolított korona / régi tömés nem állapot („a régi koronát levettük” – nem „korona”) */
const REMOVED_AFTER = /^(eltavolit|levet|levesz|leved|leszed|kivet|kivesz|kiszed)/
export function analyzeStatus(text: string, dict: StatusDef[], dentition: Dentition, opts: { explicitOnly?: boolean; /** v2.19b: a kezelési diktálásban a művelet kulcsszava nem állapot */ skip?: (toks: string[], i: number) => boolean } = {}): StatusParse {
  // v2.19b 5. pont: a mondaton belül vesszővel felsorolt, csak fogszámos mondatrészek fogai a következő (fogszámos) állapot-mondatrészhez tartoznak
  const segs: { seg: string; first: boolean }[] = []
  String(text || '').split(/[.!?;\n]+/).forEach(sen => sen.split(/[,:]+/).map(x => x.trim()).filter(Boolean).forEach((seg, k) => segs.push({ seg, first: k === 0 })))
  const res: Record<string, Set<string>> = {}
  const unparsed: string[] = []
  const restStates: string[] = []
  const offD = new Set<number>()
  let pending: number[] = [], pendSegs: string[] = []
  for (const { seg, first } of segs) {
    if (first) { pending = []; pendSegs = [] }
    const toks = tokenize(seg).filter(t => t !== '|')
    const ms = findTeeth(toks, { wisdomAll: true })
    const idx = new Set<number>(); ms.forEach(m => { for (let k = m.start; k <= m.end; k++) idx.add(k) })
    const states = new Set<string>()
    for (let i = 0; i < toks.length; i++) {
      if (idx.has(i)) continue
      if (REMOVED_AFTER.test(toks[i + 1] || '') || toks[i - 1] === 'regi' || opts.skip?.(toks, i)) continue
      for (const d of dict) { const sp = Math.max(0, ...d.kw.map(kw => kwMatchAt(toks, i, kw))); if (sp) { states.add(d.id); i += sp - 1; break } }
    }
    const toothOnly = ms.length > 0 && !states.size && toks.every((t, i) => idx.has(i) || LIST_FILL.test(t))
    const carry = pending, carrySegs = pendSegs
    pending = toothOnly ? [...pending, ...ms.map(m => m.n)] : []
    pendSegs = toothOnly ? [...pendSegs, seg] : []
    if (toothOnly) { unparsed.push(seg); continue }
    // tartomány: „13-tól 23-ig” (v2.11: „tizennégytől tizenhatig”, „14–16”, „34-estől 36-osig” is)
    let teeth: number[] = []
    const rgs = findRanges(toks, ms)
    for (let k = 0; k < ms.length; k++) {
      const m = ms[k]!
      const rg = rgs.find(r => r.start === m.start)
      if (rg) { teeth.push(...rg.teeth); k++; continue }
      teeth.push(m.n)
    }
    if (teeth.length && states.size && carry.length) { teeth.unshift(...carry); unparsed.splice(unparsed.length - carrySegs.length, carrySegs.length) }
    teeth = [...new Set(teeth)]
    const rest = toks.some(t => t.startsWith('tobbi') || t === 'maradek' || t.startsWith('maradek'))
    if (!states.size || (!teeth.length && !rest)) { unparsed.push(seg); continue }
    if (rest && !teeth.length) { restStates.push(...states); continue }
    teeth.forEach(n => {
      if (dentitionOf(n) !== dentition) offD.add(n)
      res[n] = res[n] || new Set()
      states.forEach(s => res[n]!.add(s))
    })
  }
  if (restStates.length && !opts.explicitOnly) allTeeth(dentition).forEach(n => { if (!res[n]) res[n] = new Set(restStates) })
  const out: Record<string, string[]> = {}
  Object.entries(res).forEach(([n, s]) => { out[n] = [...s] })
  return { teeth: out, unparsed, offDentition: [...offD] }
}

export const isPrimaryTooth = isPrimary

/* ---------- Kezelési tételek: fog × művelet, javaslatok, oldal-ellentmondás (spec v2.1, 2., 4., 12. pont) ---------- */
export interface ItemPair { tooth: number | null; typeId: string; /** v2.11 2. pont (e): a tartomány fogai (híd: pillérek és köztes tag) */ range?: number[]
  /** v2.20 (B-104): a híd fogai felsorolva („24-es, 26-os híd”) – csak a kimondott fogak, nem tartomány */
  listed?: boolean
  /** v2.22 3. pont: a két kimondott pillér közötti, ki nem mondott (pótolt) fogak – a `range` része */
  pontic?: number[]
  /** B-050: a mondatban érvénytelen fogszám hangzott el (pl. 29) – a tétel fog nélküli, jelölt, nem kerül másik fogra */
  invalid?: number
  /** v2.25: a mondatrészben félbemaradt fogjelölés („bal … gyökérkezelés”) – nem kerülhet magától másik kimondott fogra */
  broken?: boolean
  /** v2.29 6. pont (B-168 általánosítva): a hallott, de a kezelésre a díjlista szerint nem érvényes fog (pl. bölcsességfog-eltávolítás a 36-oson) – a tétel fog nélküli, a „melyik fog?” kérdés mutatja */
  heard?: number
  /** v2.29 6. pont: az elhangzott oldal / állcsont szerint illő fog – a „melyik fog?” kérdésnél előre kijelölve (magától nem kerül tételbe) */
  hint?: number
  /** B-171: „a másik oldalon is” – a tétel fog nélküli (kérdés), a túloldali azonos fog az előjelölés (ha egyetlen fogról szólt az előző rész) */
  side?: number
  /** B-171: a „másik oldal” melyik (előzőleg mondott) fogakra vonatkozik */
  sideOf?: number[]
  /** B-171: a tétel „a másik oldalon is” mondatrészből való (fog nélkül, kérdéssel) */
  other?: boolean }
export interface SuggestPair extends ItemPair { dueDays: number | null; urgent: boolean; /** v2.11 2. pont (c): jövőre utaló kifejezésből (következő teendő) */ next?: boolean; /** v2.24 (B-132): a kész híd rögzítése */ bridgeFix?: boolean }
export interface SideConflict { n: number; said: string; expected: string; key: string }
export interface ItemParse {
  /** elvégzett műveletek: fog × művelet, mondatrészenként szétbontva */
  done: ItemPair[]
  /** „szükséges / javasolt / kell” jelzésű, még el nem végzett műveletek */
  suggested: SuggestPair[]
  /** a diktálásban csak javaslatként szereplő fogak (nem elvégzett kezelés) */
  suggestOnlyTeeth: number[]
  /** az elvégzett (nem javaslat) mondatrészekben szereplő kezeléstípusok */
  doneTypes: string[]
  conflicts: SideConflict[]
  /** v2.22 4. pont 5.: a fogelőkészítésben már benne lévő, ezért külön tételt nem képző típusok */
  absorbed?: string[]
  /** B-176: a gyökérkezelt fogak, amelyeken az ideiglenes zárás / tömés díj nélküli lépés (külön tétel nincs) */
  tempFree?: number[]
}
/** a fog említése a javaslat jelzőszavával: „tömés szükséges”, „javasolt”, „kell”, „indokolt”, „érdemes” */
const SUGGEST_CUES = ['szukseges', 'szukseg', 'javasol', 'javasl', 'kell', 'indokol', 'ajanl', 'erdemes', 'tervez', 'esedekes']
const isCue = (t: string | undefined) => !!t && SUGGEST_CUES.some(c => t.startsWith(c)) && !/^kellett/.test(t)
const RECALL_TYPES = new Set(['kontroll', 'fogko'])
const sideOf = (n: number) => { const q = n >= 51 ? quadrantOf(n) - 4 : quadrantOf(n); return q === 1 || q === 4 ? 'jobb' : 'bal' }
const jawOf = (n: number) => { const q = n >= 51 ? quadrantOf(n) - 4 : quadrantOf(n); return q <= 2 ? 'felső' : 'alsó' }
const quadrantOf = (n: number) => Math.floor(n / 10)

/** v2.11 2. pont (c): jövőre utaló kifejezés a mondatrészben: „… múlva”, „jövő héten / hónapban / évben”, „jövőhéten” */
export function isFuture(toks: string[], from: number, to: number): boolean {
  for (let i = from; i <= to; i++) {
    const t = toks[i] || ''
    if (t === 'mulva') return true
    // v2.19b 8. pont 1.: „következő alkalommal”
    if (t === 'kovetkezo' && /^alkalom/.test(toks[i + 1] || '')) return true
    if (/^jovo(het|honap|ev)/.test(t)) return true
    if (t === 'jovo' && /^(het|honap|ev)/.test(toks[i + 1] || '')) return true
  }
  return false
}
/** a „két héten belül”, „fél éven belül”, „egy hónap múlva”, „jövő héten” határidő napokban */
function dueFrom(toks: string[], from: number, to: number): number | null {
  for (let i = from; i <= to; i++) {
    const jv = toks[i] === 'jovo' ? (toks[i + 1] || '') : (toks[i] || '').startsWith('jovo') ? toks[i]!.slice(4) : null
    if (jv !== null) { if (jv.startsWith('het')) return 7; if (jv.startsWith('honap')) return 30; if (jv.startsWith('ev')) return 365 }
    if (toks[i] === 'fel' && (toks[i + 1] || '').startsWith('ev')) return 182
    const n = numVal(toks[i]); if (n === null) continue
    const u = toks[i + 1] || ''
    if (u.startsWith('het')) return n * 7
    if (u.startsWith('nap')) return n
    if (u.startsWith('honap')) return n * 30
    if (u.startsWith('ev')) return n * 365
  }
  return null
}

/** v2.22: a következő alkalomra / javaslatként mondott mondatrész (ebből ma nincs sebvarrás és varróanyag) */
const suturesLater = (toks: string[], a: number, b: number, sentEnd: Set<number>) => isFuture(toks, a, b) || futureTokens(toks, sentEnd).has(b) || toks.slice(a, b + 1).some(isCue)

/** B-148: visszautaló szavak – a korábban mondott fogra vonatkoznak, nem „nem értett” szövegrészek */
const ANAPHOR = /^(ugyan(itt|ott|ezen|azon|erre|arra)|itt|ott|ezen|azon|rajta|erre|arra|szinten|meg|is|mind(ket|harom|egyik)\w*)$/
/** B-148: félrehallott fogjelölésre utaló nem értett szó: torzult oldalszó (jobb…/bal…) vagy pozíciószóra végződő torzult szám */
const TOOTHLIKE = /^(?:jobb|bal)[a-z]+$|[a-z]+(?:egyes|kettes|harmas|negyes|otos|hatos|hetes|nyolcas)$/
/** v2.28 2. pont: a bölcsességfog szava (az alapszótár a „bölcsességfog” szót „nyolcas”-ra írja) – lexikai elv: a szó a kezelés neve, nem fogjelölés */
const WISE_WORD_RE = /^(?:bolcsesseg|nyolcas)/
/** v2.28 2. pont: a bölcsességfog-eltávolítás tételt hozó igéi (szigorúbb: a „lenyomatot vettünk” nem eltávolítás) */
const WISE_TAKE_RE = /eltavolit|huz|extrak|^exo$|^kivet|^kivesz|^kiszed|^kioperal|mutet/
/** B-173: ideiglenes tömés (a kulcsszava szerint) */
export const isTempFill = (t: { kw?: string[] } | undefined) => !!t?.kw?.some(k => /^ideiglenes(?:en)? (?:tom|zar|lezar)/.test(k))
/** B-171: „a másik oldalon (is)”, „a túloldalon”, „a szemközti oldalon”, „az ellenoldalon” – a mondatrész az előzőleg mondott fog túloldali párjáról szól */
function otherSideAt(toks: string[], from: number, to: number): boolean {
  for (let i = from; i <= to; i++) {
    const t = toks[i] || ''
    if (/^(?:tuloldal|ellenoldal|szemkozti?oldal)/.test(t)) return true
    if (/^(?:masik|szemkozti|ellentetes|tulso)$/.test(t) && /^oldal/.test(toks[i + 1] || '')) return true
  }
  return false
}
/** B-171: a túloldali azonos fog (36 → 46, 16 → 26; tejfognál 75 → 85) */
export function mirrorTooth(n: number): number { const q = Math.floor(n / 10), m: Record<number, number> = { 1: 2, 2: 1, 3: 4, 4: 3, 5: 6, 6: 5, 7: 8, 8: 7 }; return (m[q] ?? q) * 10 + (n % 10) }
export function analyzeItems(text: string, st: ParseCtx, opts: { dentition?: Dentition; /** v2.22: a tervezett típusok – ezek nem olvadnak be más tételbe */ planned?: string[]; /** B-148: a diktálás nem értett szavai (preprocess.unknown) */ unknown?: string[]; /** B-172: a nyers szövegben a „bölcsességfog” szó hangzott el (nem a „nyolcas”) */ wiseSaid?: boolean } = {}): ItemParse {
  const tx = tokenizeX(text)
  const toks = tx.toks.slice()
  const found = findTeeth(toks, { ctx: st, primary: opts.dentition === 'primary' })
  // B-168 (v2.29 2. pont 4.): „Bal felső hatos bölcsességfog” – az alapszótár a szót „nyolcas”-ra írja, így a fogjelölés kétszer olvasható (26 és 28);
  // a pozíciószó után közvetlenül álló „nyolcas” itt a bölcsességfog szava, nem fogjelölés – a nyolcas a kérdés előjelölése lesz
  const wiseHint = new Map<number, number>()
  const mentions = found.filter(m => {
    if (m.n % 10 !== 8 || !WISE_WORD_RE.test(toks[m.end]!)) return true
    const pos = found.find(o => o !== m && o.start === m.start && o.end === m.end - 1 && o.n % 10 !== 8 && Math.floor(o.n / 10) === Math.floor(m.n / 10))
    if (!pos) return true
    wiseHint.set(pos.n, m.n)
    return false
  })
  const ranges = findRanges(toks, mentions)
  const typeHit = (i: number) => typeHitAt(toks, i, st.types)
  const spanType = (id: string) => !!st.types.find(t => t.id === id)?.span
  const toothIdx = new Set<number>(); mentions.forEach(m => { for (let k = m.start; k <= m.end; k++) toothIdx.add(k) })
  const bound = (id: string) => !!st.types.find(t => t.id === id)?.toothBound
  /** v2.29 6. pont: a díjlista érvényességi adata – milyen fogra érvényes a kezelés (üres: nincs korlátozás) */
  const scopeOfId = (id: string) => toothScopeOf(st.types, id)

  const isWise = (t: TreatmentType | undefined) => !!t && !!(t.kw?.includes('bolcsessegfog*') || st.types.find(u => u.id === t.variantOf)?.kw?.includes('bolcsessegfog*'))
  // v2.29 6. pont 4.: a B-166 és a v2.28 2. pont 2. mondatszerkezethez igazított szétválasztása („A 36-os foghúzás és bölcsességfog eltávolítása”,
  // „Bölcsességfog eltávolítása és a 36-os foghúzás”) kivezetve – a közös záróellenőrzés (díjlista: toothScope) a nem illő fogra kerülő tételt
  // fog nélkülivé teszi, bármilyen kötőszóval és sorrendben

  // v2.19b 5. pont: a felsorolás (vesszővel / „és”-sel, mondaton belül) fogai a közös műveletet mind megkapják
  const groups = listGroups(toks, mentions, tx.sentEnd)
  // mondatrészek (a „|” a határ)
  const clauses: { from: number; to: number }[] = []
  let from = 0
  for (let i = 0; i <= toks.length; i++) if (i === toks.length || toks[i] === '|') { if (i > from) clauses.push({ from, to: i - 1 }); from = i + 1 }

  const fut = futureTokens(toks, tx.sentEnd)
  const clauseHasType = (cl: { from: number; to: number }) => { for (let i = cl.from; i <= cl.to; i++) if (!toothIdx.has(i) && typeHit(i).length) return true; return false }
  const done: ItemPair[] = [], suggested: SuggestPair[] = []
  const doneTypes = new Set<string>(), doneTeeth = new Set<number>(), allTeeth = new Set<number>(mentions.map(m => m.n))
  let current: number[] = []
  // B-160: a current fog melyik mondatban hangzott el (a mondathatárok a tx.sentEnd „|” jelei)
  let curSent = -1
  const sentEnds = [...tx.sentEnd].sort((a, b) => a - b)
  const sentOf = (i: number) => sentEnds.filter(e => e < i).length
  // B-050: az érvénytelen fogszámú mondatrész után a fog nélküli kezelés nem kerül a korábban / később említett fogra
  const invalid = invalidTeeth(toks)
  let curInvalid: number | null = null
  let lastSug: SuggestPair[] = []
  // v2.22 4. pont: sebvarrás (a fogszám nélkül mondott varrat a legutóbbi szájsebészeti tétel fogáé), ideiglenes korona
  const sutId = sutureType(st.types), tempId = tempCrownType(st.types)
  let lastSurg: number[] = [], tempOpen = false
  /** jövőre mondott mondatrész; v2.23 (B-120): a jövőre mondott felsorolás („Két hét múlva a 16-os, 17-es tömés”) további mondatrészei is */
  const futAt = (c: { from: number; to: number }) => isFuture(toks, c.from, c.to) || fut.has(c.to)
    || groups.some(g => g.some(m => m.start >= c.from && m.start <= c.to) && clauses.some(p => p.to < c.from && g.some(m => m.start >= p.from && m.start <= p.to) && isFuture(toks, p.from, p.to)))
  /** v2.23 (B-124): a híd mondatrésze előtti, megszakítás nélküli előkészítések fogai (egy hídhoz tartozók), különben null */
  const preppedFor = (ci: number, future: boolean): number[] | null => {
    const back: number[] = [], other: number[] = []
    for (let k = ci - 1; k >= 0; k--) {
      const c = clauses[k]!, ms = mentions.filter(m => m.start >= c.from && m.start <= c.to), hits: TreatmentType[] = []
      if (!future && futAt(c)) break
      for (let i = c.from; i <= c.to; i++) if (!toothIdx.has(i)) hits.push(...typeHit(i))
      if (!hits.length) { other.push(...ms.map(m => m.n)); continue }
      // más kezelés (tömés, foghúzás, másik híd …) elválasztja
      if (!hits.every(t => t.id === 'korona' || t.id === 'lenyomat' || t.id === tempId || !t.toothBound)) break
      if (!hits.some(t => t.id === 'korona') || !toks.slice(c.from, c.to + 1).some(t => PREP_TOK.test(t))) { other.push(...ms.map(m => m.n)); continue }
      const rg = ranges.find(r => r.start >= c.from && r.start <= c.to)
      const l = rg ? rg.teeth : [...new Set([...groups.filter(g => g.some(m => ms.includes(m))).flat().map(m => m.n), ...ms.map(m => m.n)])]
      back.push(...[...l].reverse())
    }
    const ab = bridgeAbutments(back), span = ab && bridgeSpan(ab)?.range
    return span && other.every(n => span.includes(n) || back.includes(n)) ? ab : null
  }
  /** v2.24 (B-132): a híd rögzítésének fogai – a mondatrészé (tartománynál a két szélső), a mondat elején művelet nélkül felsoroltak, az előkészített pillérek; különben fog nélkül */
  const fixTeeth = (ci: number, future: boolean, own: number[], rng?: ToothRangeHit): number[] => {
    if (rng) return [rng.teeth[0]!, rng.teeth[rng.teeth.length - 1]!]
    if (own.length) return own
    for (let k = ci - 1; k >= 0 && !tx.sentEnd.has(clauses[k]!.to + 1); k--) {
      const p = clauses[k]!, ms = mentions.filter(m => m.start >= p.from && m.start <= p.to)
      if (clauseHasType(p)) break
      if (ms.length) return [...new Set([...groups.filter(g => g.some(m => ms.includes(m))).flat().map(m => m.n), ...ms.map(m => m.n)])]
    }
    return preppedFor(ci, future) || []
  }
  // v2.25 5. pont 1. (B-141): a fogszám nélkül mondott művelet foga csak akkor a korábban mondott fog, ha a mondatrészben nincs félbemaradt fogjelölés („jobb … gyökérkezelés”)
  const brokenTooth = (c: { from: number; to: number }) => toks.slice(c.from, c.to + 1).some(t => !!isSide(t) && t !== 'jobbrol')
  // B-148: ha a műveletet ugyanabban a mondatrészben nem értett szövegrész előzi meg (félrehallott fogszám), a korábban mondott fog
  // (és vele a felszín) nem öröklődik – a program rákérdez; a visszautaló szó („ugyanitt”) nem ilyen
  const unk = new Set((opts.unknown || []).filter(w => !ANAPHOR.test(w) && TOOTHLIKE.test(w)))
  const unknownBefore = (c: { from: number; to: number }) => {
    if (!unk.size) return false
    for (let i = c.from; i <= c.to; i++) { if (!toothIdx.has(i) && typeHit(i).length) return false; if (unk.has(toks[i]!)) return true }
    return false
  }
  /** a művelet után, külön mondatrészben mondott fog („Extrakció, 36-os.”) – csak ha előtte nem hangzott el fog */
  let postposed = false
  const toothAfter = (ci: number, crossSentence = true): number[] => {
    const n = clauses[ci + 1], n2 = clauses[ci + 2]; if (!n) return []
    if (!crossSentence && tx.sentEnd.has(clauses[ci]!.to + 1)) return []
    const ms = mentions.filter(m => m.start >= n.from && m.start <= n.to)
    if (!ms.length || clauseHasType(n)) return []
    if (!postposed && n2 && clauseHasType(n2) && !mentions.some(m => m.start >= n2.from && m.start <= n2.to) && !(clauses[ci + 3] && mentions.some(m => m.start >= clauses[ci + 3]!.from && m.start <= clauses[ci + 3]!.to) && !clauseHasType(clauses[ci + 3]!))) return []
    return [...new Set([...groups.filter(g => g.some(m => ms.includes(m))).flat().map(m => m.n), ...ms.map(m => m.n)])]
  }
  // B-133: a korona / híd rögzítése kimondott fog nélkül csak az ebben a kezelésben koronához előkészített fogé; a ma kihúzott fogra koronai, tömési, gyökérkezelési tétel nem kerül
  const typeOf = (id: string) => st.types.find(t => t.id === id)
  const pulled = new Set<number>(), crowned = new Set<number>(), worked = new Set<number>(), filled = new Set<number>()
  const fitsTooth = (id: string, n: number) => {
    const t = typeOf(id); if (!t) return true
    // B-173: a fog nélkül mondott ideiglenes tömés nem kerül magától arra a fogra, amelyen ebben a kezelésben már végleges tömés készült,
    // ha a kezelésben más fog is van („36 gyökérkezelés, 24 tömés. Ideiglenes tömés.”) – fog nélküli tétel, a program rákérdez
    if (isTempFill(t) && filled.has(n) && [...worked].some(m => m !== n)) return false
    if (t.code === 'KO05') return !pulled.has(n) && (crowned.has(n) || !worked.has(n))
    return !(pulled.has(n) && ['KO', 'TO', 'GY'].includes(t.group || '') && !t.span)
  }
  // v2.29 6. pont (a B-164, B-165 általánosítása): a fog nélkül mondott kezelés csak olyan korábban mondott fogat örököl, amelyre a díjlista szerint
  // érvényes (toothScope); a nem illő fog nem öröklődik – a kezelés fog nélkül jön létre, a program rákérdez.
  // Ami marad (általános elv: a fog annak a kezelésnek a foga, amelynek a mondatrészében elhangzott): ha a fogat a korlátozott kezelés saját
  // mondatrészében mondták ki („A 36-os bölcsességfog eltávolítása, harmadik fokozat.”), a folytatás is azé – a záróellenőrzés a hallott
  // fogszámmal kérdez rá. A bölcsességfog szava (`wiseWords`) azért kell külön, mert az alapszótár a „bölcsességfog” szót „nyolcas”-ra írja,
  // így a fog nélküli mondatrész kezelés nélkül is a bölcsességfogé lehet.
  const wiseWords = new Set<number>()
  clauses.forEach((c, ci) => { for (let i = c.from; i <= c.to; i++) if (!toothIdx.has(i) && (WISE_WORD_RE.test(toks[i]!) || typeHit(i).some(isWise))) { wiseWords.add(ci); break } })
  /** a `current` fogat korlátozott (érvényességi adattal bíró) kezelés mondatrészében mondták ki – a folytatás is azé */
  let saidAsScoped = false
  /** v2.28 2. pont: a díjlista bölcsességfog-alaptétele (SS05) */
  const wiseBase = st.types.find(t => t.kw?.includes('bolcsessegfog*') && !t.variantOf)?.id
  /** v2.28: a mondatok, amelyekben a fokozat nélküli alaptétel a szóból keletkezett, illetve amelyekben kimondott fokozat (változat) volt */
  const injected = new Set<number>(), gradedSent = new Set<number>()
  /** B-171: az utolsó elvégzett kezelés-mondatrész műveletei („… Ugyanez a másik oldalon.”) */
  let lastDone: string[] = []
  clauses.forEach((c, ci) => {
    const rng = ranges.find(r => r.start >= c.from && r.start <= c.to)
    const own = mentions.filter(m => m.start >= c.from && m.start <= c.to)
    // a felsorolás korábbi (csak fogszámos) mondatrészeinek fogai is
    const listed = own.length ? [...new Set(groups.filter(g => g.some(m => own.includes(m))).flat().map(m => m.n))] : []
    const teeth = [...new Set([...listed, ...own.map(m => m.n), ...(rng ? rng.teeth : [])])]
    const bad = invalid.find(m => m.start >= c.from && m.start <= c.to)
    if (teeth.length) curInvalid = null
    else if (bad) { current = []; curInvalid = bad.n }
    const types = new Set<string>()
    for (let i = c.from; i <= c.to; i++) if (!toothIdx.has(i)) typeHit(i).forEach(t => types.add(t.id))
    if (sutId && sutureIn(toks, c.from, c.to) && !isFuture(toks, c.from, c.to) && !fut.has(c.to)) types.add(sutId)
    dropVariantBase(types, st.types)
    // v2.28 2. pont 1.: a fokozat nélkül mondott bölcsességfog-eltávolítás („Bölcsességfog eltávolítása.”, „48-as bölcsességfog eltávolítása.”,
    // „a nyolcast kihúztam”) is bölcsességfog-tétel (az alapszótár a szót „nyolcas”-ra írja, a díjlista alaptétele így nem hangzott el); a fokozatra a program rákérdez
    if (wiseBase && ![...types].some(id => isWise(typeOf(id)))) {
      let word = false, take = false
      // a fogjelölés része („a nyolcast alul balra kivettem” – LF-079: 38 foghúzás) nem ez az eset: az a fog, a kezelése a kimondott művelet
      for (let i = c.from; i <= c.to; i++) if (!toothIdx.has(i)) { if (WISE_WORD_RE.test(toks[i]!)) word = true; if (WISE_TAKE_RE.test(toks[i]!)) take = true }
      // a már bölcsességfog-tételt kapott fog fogszám nélküli ismétlése („A 38-as … harmadik fokozat. Bölcsességfog eltávolítása.”) nem új tétel – jelzés marad (B-163)
      const again = !teeth.length && done.some(d => d.tooth !== null && current.includes(d.tooth) && isWise(typeOf(d.typeId)))
      // a mondatban fog nélkül álló oldal / állcsont szó („Kivettem a nyolcast, alul balra.”) – a „nyolcas” itt fogjelölés (LF-079: 38 foghúzás), nem a bölcsességfog szava
      let a0 = c.from, b0 = c.to
      while (a0 > 0 && !tx.sentEnd.has(a0 - 1)) a0--
      while (b0 < toks.length - 1 && !tx.sentEnd.has(b0 + 1)) b0++
      // v2.29 6. pont 3.: ha a mondatban kimondott fogszám is van („Felső bölcsességfog eltávolítása a 26-oson.”), az oldal / állcsont szó a bölcsességfog
      // jelzője, a „nyolcas” nem fogjelölés – a kezelés felismerhető, a tétel létrejön, és a záróellenőrzés a fogjelölés ellentmondására rákérdez
      const saidTooth = mentions.some(m => m.start >= a0 && m.start <= b0)
      if (!saidTooth) for (let i = a0; i <= b0; i++) if (!toothIdx.has(i) && (isSide(toks[i]) || isJaw(toks[i]))) word = false
      // B-172: „Bal lent bölcsességfog eltávolítása.” – a fogjelölés („bal also nyolcas”) a bölcsességfog szavával együtt adja a 38-ast; más kezelés
      // nem hangzott el, az ige az eltávolításé – a fokozat nélküli bölcsességfog-tétel a kimondott nyolcason (a fokozatra a program rákérdez).
      // Csak ha a „bölcsességfog” szó hangzott el: a „Jobb alsó nyolcas eltávolítása.” (mit távolított el?) változatlanul jelzés marad (B-168)
      const eightWord = !!opts.wiseSaid && !word && take && !types.size && mentions.some(m => m.start >= c.from && m.start <= c.to && m.n < 50 && m.n % 10 === 8 && WISE_WORD_RE.test(toks[m.end]!) && toks.slice(m.end + 1, c.to + 1).some(t => /^eltavolit/.test(t!)))
      if ((word || eightWord) && take && !again) {
        injected.add(sentOf(c.from))
        types.add(wiseBase)
        // az eltávolítás igéje („kihúztam”) itt a bölcsességfogé, nem külön foghúzás – kivéve, ha a mondatrészben más (nem illő) fog is elhangzott:
        // „A 36-os foghúzás és bölcsességfog eltávolítása javasolt.” – a 36-os a foghúzásé, a bölcsességfog-tételt a közös záróellenőrzés (v2.29 6. pont) teszi fog nélkülivé
        if (!teeth.some(n => !fitsToothScope(scopeOfId(wiseBase), n))) types.delete('huzas')
      }
    }
    if ([...types].some(id => !!typeOf(id)?.variantOf && isWise(typeOf(id)))) gradedSent.add(sentOf(c.from))
    // B-171: „A 36-os foghúzás. A másik oldalon is húzás.” – a második tétel nem olvad a 36-osba, és nem kerül magától a túloldali fogra: fog nélküli tétel,
    // „melyik fog?” kérdés, a túloldali azonos fog előjelölve; művelet nélkül („Ugyanez a másik oldalon.”, „A szemközti oldalon is.”) az előző rész műveletei
    const other = !teeth.length && !rng && otherSideAt(toks, c.from, c.to)
    if (other && !types.size && toks.slice(c.from, c.to + 1).some(t => t === 'is' || /^ugyan/.test(t!))) lastDone.forEach(id => types.add(id))
    const sideFrom = other && types.size ? current.filter(n => n < 90) : null
    let cue = false
    for (let i = c.from; i <= c.to; i++) if (isCue(toks[i])) cue = true
    // v2.19b 8. pont 1.: „majd” + főnévi igenév / „később” → javasolt („A 26-ost majd ki kell húzni.”); a „tömés, majd polírozás” (utána) nem
    if (toks.slice(c.from, c.to + 1).includes('majd') && toks.slice(c.from, c.to + 1).some(t => /ni$/.test(t) && t.length > 4 || t === 'kesobb' || /^fog(juk|om|unk)$/.test(t))) cue = true
    // v2.11 2. pont (c): jövőre utaló kifejezés („két hét múlva kontroll”, „jövő héten varratszedés”) – következő teendő, nem elvégzett
    const future = futAt(c)
    if (future) cue = true
    // határidő a mondatrészben vagy a következőben: „javasolt a 36-os gyökérkezelése, két héten belül”
    const hasWithin = (cl: { from: number; to: number }) => toks.slice(cl.from, cl.to + 1).some(t => t.startsWith('belul') || t === 'multa' || t === 'mulva' || t.startsWith('jovo'))
    const dueHere = hasWithin(c) ? dueFrom(toks, c.from, c.to) : null
    const urgent = toks.slice(c.from, c.to + 1).some(t => t.startsWith('surgos') || t === 'mielobb')
    if (!types.size) {
      // csak fog vagy csak határidő/sürgősség – a korábbi javaslathoz tartozhat
      if (dueHere !== null && lastSug.length) lastSug.forEach(p => { if (p.dueDays === null) p.dueDays = dueHere })
      if (urgent && lastSug.length) lastSug.forEach(p => { p.urgent = true })
      if (teeth.length) { current = teeth; curSent = sentOf(c.from); saidAsScoped = wiseWords.has(ci) }
      return
    }
    // v2.24 (B-132): a kész híd rögzítése csak a kimondott (vagy a hídhoz előkészített) fogakra kerül, a húzott fogra nem
    const bridgeFix = toks.slice(c.from, c.to + 1).includes(BRIDGE_FIX_TOK)
    if (!teeth.length && brokenTooth(c)) current = []
    if (!teeth.length && !future && unknownBefore(c)) current = []
    // B-160: az előző mondatból öröklött fog helyett a művelet után, ugyanabban a mondatban mondott fog („Harminchatos, foghúzás. Bölcsességfog
    // eltávolítása, harmadik fokozat, a 48-ason.” – a III. fokozat a 48-asé, nem a 36-osé); a mondaton belül öröklött fog marad
    let curStale = current.length > 0 && curSent < sentOf(c.from)
    // v2.29 6. pont: a mondatrész korlátozott kezelései (díjlista: toothScope) – a nem illő fog nem öröklődik (sem a másik mondatból, sem vesszővel)
    const scopes = [...types].map(scopeOfId).filter((x): x is NonNullable<typeof x> => !!x)
    const fitting = (l: number[]) => l.filter(n => scopes.every(sc => fitsToothScope(sc, n)))
    if (!teeth.length && scopes.length && (curStale || !saidAsScoped)) { current = fitting(current); lastSurg = fitting(lastSurg); curStale = current.length > 0 && curStale }
    if (!sideFrom && !teeth.length && (!current.length || postposed || curStale)) {
      let a = toothAfter(ci, !current.length || postposed)
      // másik mondatból utólag mondott fog csak illő fog lehet (B-164 általánosítva)
      if (scopes.length && a.length && tx.sentEnd.has(clauses[ci]!.to + 1)) a = fitting(a)
      if (a.length) { current = a; curSent = sentOf(c.from); postposed = true; curInvalid = null; saidAsScoped = scopes.length > 0 }
    }
    const target = sideFrom ? [] : bridgeFix ? fixTeeth(ci, future, teeth, rng) : teeth.length ? teeth : current
    const sideMark = sideFrom ? { other: true, sideOf: sideFrom, ...(sideFrom.length === 1 ? { side: mirrorTooth(sideFrom[0]!) } : {}) } : null
    // v2.20 (B-104): a felsorolt fogakra mondott híd egy tétel; v2.22 3. pont: a kimondott pillérek közötti fog pótolt fogként a hídhoz tartozik
    // v2.23 (B-124): a fogszám nélkül mondott híd pillérei az előtte előkészített fogak; B-121: az ideiglenes híd tagjai (a pótolt fog is)
    const tempHere = [tempId, longTempCrown(st.types)].find(id => !!id && types.has(id))
    const tempBridge = !!tempHere && toks.slice(c.from, c.to + 1).includes(TEMP_BRIDGE_TOK)
    const btarget = (!teeth.length && (tempBridge || [...types].some(spanType)) ? preppedFor(ci, future) : null) || [...target]
    if (!rng && own.length && [...types].some(spanType)) for (let k = ci; k > 0; k--) {
      const cur = clauses[k]!, pv = clauses[k - 1]!, tail = mentions.filter(m => m.start >= pv.from && m.end === pv.to), hits: TreatmentType[] = []
      for (let i = pv.from; i <= pv.to; i++) if (!toothIdx.has(i)) hits.push(...typeHit(i))
      if (!tail.length || tx.sentEnd.has(pv.to + 1) || !mentions.some(m => m.start >= cur.from && toks.slice(cur.from, m.start).every(t => LIST_FILL.test(t))) || !hits.every(bridgeKin)) break
      btarget.unshift(...tail.map(m => m.n).filter(n => !btarget.includes(n)))
      if (hits.some(t => t.id === tempId)) tempOpen = true
    }
    const bridge = !rng && btarget.length > 1 ? bridgeSpan(btarget) : null
    const tempTeeth = tempBridge && !rng ? bridge?.range || btarget : null
    const listSpan = !rng && btarget.length > 1 ? bridge?.range || btarget : null
    const pontic = bridge?.pontic.length ? { pontic: bridge.pontic } : {}
    if (teeth.length) { current = teeth; curSent = sentOf(c.from); saidAsScoped = wiseWords.has(ci) || [...types].some(id => !!scopeOfId(id)) }
    const group: SuggestPair[] = []
    types.forEach(id => {
      if (cue) {
        if (RECALL_TYPES.has(id) && !future) return // ismétlődő kontroll: az Emlékeztetők kezeli (spec 8. pont); a „két hét múlva kontroll” következő teendő
        const sp = spanType(id) ? rng?.teeth || listSpan : null
        const ts: (number | null)[] = bound(id) ? (sp ? [sp[0]!] : id === tempHere && tempTeeth?.length ? tempTeeth : teeth.length || bridgeFix ? (target.length ? target : [null]) : target.some(t => fitsTooth(id, t)) ? target.filter(t => fitsTooth(id, t)) : [null]) : [null]
        ts.forEach(t => { const p: SuggestPair = { tooth: t, typeId: id, dueDays: dueHere, urgent, ...(t === null && sideMark ? sideMark : {}), ...(future ? { next: true } : {}), ...(bridgeFix && st.types.find(x => x.id === id)?.code === 'KO05' ? { bridgeFix: true } : {}), ...(sp ? { range: sp, ...(rng ? {} : { listed: true, ...pontic }) } : {}) }; suggested.push(p); group.push(p) })
        ;(teeth.length ? teeth : target).forEach(t => allTeeth.add(t))
      } else {
        doneTypes.add(id)
        // v2.11 2. pont (e): a tartományra vonatkozó tétel (híd) egy tétel a tartomány első fogán, a tartomány fogaival
        if (spanType(id) && rng) { if (!done.some(d => d.typeId === id && d.tooth === rng.teeth[0])) done.push({ tooth: rng.teeth[0]!, typeId: id, range: rng.teeth }); rng.teeth.forEach(t => doneTeeth.add(t)); return }
        if (spanType(id) && listSpan) { if (!done.some(d => d.typeId === id && d.tooth === listSpan[0])) done.push({ tooth: listSpan[0]!, typeId: id, range: listSpan, listed: true, ...pontic }); listSpan.forEach(t => doneTeeth.add(t)); return }
        const tgt = id === tempHere && tempTeeth?.length ? tempTeeth : id === sutId && !teeth.length && lastSurg.length && !target.some(t => lastSurg.includes(t)) ? lastSurg : target
        if (id === tempId && !teeth.length) tempOpen = true
        if (isSurgical(st.types.find(t => t.id === id)) && id !== sutId && target.length) lastSurg = [...target]
        const tg = teeth.length || bridgeFix || tgt !== target ? tgt : tgt.filter(t => fitsTooth(id, t))
        const ts: (number | null)[] = bound(id) ? (tg.length ? tg : [null]) : [null]
        const ty = typeOf(id); ts.forEach(t => { if (!t) return; worked.add(t); if (ty?.statusAfter === 'tomott') filled.add(t); if (ty?.statusAfter === 'hianyzik') pulled.add(t); else if ((ty?.group === 'KO' && ty.code !== 'KO05') || ty?.statusAfter === 'korona') crowned.add(t) })
        const inv = bound(id) && !target.length && curInvalid !== null ? curInvalid : undefined
        ts.forEach(t => { if (!done.some(d => d.tooth === t && d.typeId === id && d.invalid === inv)) done.push({ tooth: t, typeId: id, ...(inv !== undefined ? { invalid: inv } : {}), ...(t === null && sideMark ? sideMark : {}), ...(t === null && bound(id) && !teeth.length && brokenTooth(c) ? { broken: true } : {}) }); if (t) doneTeeth.add(t) })
      }
    })
    if (group.length) lastSug = group
    if (!cue && types.size) lastDone = [...types]
    // a következő mondatrész határidőt adhat
    const next = clauses[ci + 1]
    if (group.length && next && hasWithin(next) && !clauseHasType(next)) {
      const d = dueFrom(toks, next.from, next.to); if (d !== null) group.forEach(p => { if (p.dueDays === null) p.dueDays = d })
    }
  })
  // v2.22 4. pont 2.: a művelet előtt, fogszám nélkül mondott varrat a szájsebészeti tétel fogáé
  if (sutId && lastSurg.length) for (let k = done.length - 1; k >= 0; k--) {
    if (done[k]!.typeId !== sutId || done[k]!.tooth !== null || done[k]!.invalid !== undefined) continue
    done.splice(k, 1, ...lastSurg.filter(t => !done.some(d => d.typeId === sutId && d.tooth === t)).map(t => ({ tooth: t, typeId: sutId })))
  }
  // v2.22 4. pont 1.: a hídhoz mondott ideiglenes korona minden tagra (a pótolt fogra is) egy
  if (tempId) done.filter(d => d.range && d.range.length > 1).forEach(b => {
    const r = b.range!, pn = b.pontic || []
    const mine = done.filter(d => d.typeId === tempId && (d.tooth === null ? d.invalid === undefined : r.includes(d.tooth)))
    if (!mine.length || !(tempOpen || r.every(n => pn.includes(n) || mine.some(m => m.tooth === n)))) return
    mine.filter(m => m.tooth === null).forEach(m => done.splice(done.indexOf(m), 1))
    r.forEach(n => { if (!done.some(d => d.typeId === tempId && d.tooth === n)) done.push({ tooth: n, typeId: tempId }) })
  })
  // v2.22 4. pont 5.: a „Koronához fogelőkészítés és lenyomatvétel” mellett a lenyomatvétel nem külön tétel
  const absorbed: string[] = []
  if (!opts.planned?.includes('lenyomat')) for (const l of [done, suggested] as ItemPair[][]) {
    const prep = new Set(l.filter(d => d.typeId === 'korona').map(d => d.tooth)); if (!prep.size) continue
    for (let k = l.length - 1; k >= 0; k--) if (l[k]!.typeId === 'lenyomat' && (l[k]!.tooth === null || prep.has(l[k]!.tooth))) l.splice(k, 1)
  }
  if (doneTypes.has('lenyomat') && !done.some(d => d.typeId === 'lenyomat')) { doneTypes.delete('lenyomat'); absorbed.push('lenyomat') }
  // fogak, amelyek csak javaslatban szerepelnek
  const mentionedDone = new Set<number>()
  clauses.forEach(c => {
    const teeth = mentions.filter(m => m.start >= c.from && m.start <= c.to).map(m => m.n)
    // v2.23 (B-120): a következő alkalomra / jövőre mondott fog sem mai kezelés
    let isSug = futAt(c), hasType = isSug
    for (let i = c.from; i <= c.to; i++) { if (isCue(toks[i])) isSug = true; if (!toothIdx.has(i) && typeHit(i).length) hasType = true }
    if (!(isSug && hasType) || !teeth.length) teeth.forEach(t => mentionedDone.add(t))
  })
  const suggestOnlyTeeth = [...allTeeth].filter(n => !mentionedDone.has(n) && (suggested.some(s => s.tooth === n) || clauses.some(c => futAt(c) && mentions.some(m => m.n === n && m.start >= c.from && m.start <= c.to))))

  // oldal/állcsont ellentmondás: „bal alsó 48-as” – FDI szerint a 48 a jobb alsó
  const conflicts: SideConflict[] = []
  mentions.forEach(m => {
    let side: string | null = null, jaw: string | null = null
    for (let j = m.start - 1; j >= Math.max(0, m.start - 3) && toks[j] !== '|'; j--) {
      const sd = isSide(toks[j]), w = isJaw(toks[j])
      if (sd && !side) side = sd; else if (w && !jaw) jaw = w; else if (!sd && !w) break
    }
    if (!side && !jaw) return
    const es = sideOf(m.n), ej = jawOf(m.n)
    const said = [side && (side === 'R' ? 'jobb' : 'bal'), jaw && (jaw === 'U' ? 'felső' : 'alsó')].filter(Boolean) as string[]
    const sMis = side && (side === 'R' ? 'jobb' : 'bal') !== es
    const jMis = jaw && (jaw === 'U' ? 'felső' : 'alsó') !== ej
    if (sMis || jMis) conflicts.push({ n: m.n, said: (jaw ? [side && (side === 'R' ? 'jobb' : 'bal'), jaw === 'U' ? 'felső' : 'alsó'] : [said[0]]).filter(Boolean).join(' '), expected: `${es} ${ej}`, key: `${m.n}:${said.join(' ')}` })
  })
  // v2.19a: tejfogszámnál (51–85) a foghúzás „Tejfog eltávolítása”
  ;done.forEach(p => { const id = resolveForTooth(st.types, p.typeId, p.tooth); if (id !== p.typeId) { p.typeId = id; doneTypes.add(id) } })
  suggested.forEach(p => { p.typeId = resolveForTooth(st.types, p.typeId, p.tooth) })
  if (doneTypes.has('huzas') && !done.some(d => d.typeId === 'huzas')) doneTypes.delete('huzas')
  // v2.28: a szóból keletkezett, fog nélküli alaptétel helyett az ugyanabban a mondatban kimondott fokozat (a fogát a fokozat mondatrésze adja:
  // „Bölcsességfog eltávolítása …, harmadik fokozat, a 48-ason.”)
  if (wiseBase && [...injected].some(n => gradedSent.has(n))) for (let k = done.length - 1; k >= 0; k--) if (done[k]!.typeId === wiseBase && done[k]!.tooth === null && done.some(e => isWise(typeOf(e.typeId)) && e.typeId !== wiseBase)) done.splice(k, 1)
  // v2.19a: a kimondott változat (külön mondatrészben is: „bölcsességfog eltávolítása, harmadik fokozat”) az alaptétel helyett
  for (let k = done.length - 1; k >= 0; k--) { const d = done[k]!; if (done.some(e => e !== d && e.tooth === d.tooth && st.types.find(t => t.id === e.typeId)?.variantOf === d.typeId)) { done.splice(k, 1); if (!done.some(e => e.typeId === d.typeId)) doneTypes.delete(d.typeId) } }
  // v2.29 6. pont 2. – közös záróellenőrzés minden tételre (a B-168 általánosítása): ha a hallott fog a díjlista érvényességi adata (toothScope) szerint
  // nem érvényes a kezelésre („A 36-os bölcsességfog eltávolítása”, „Tejfog eltávolítása a 36-oson”, „Kerámia héj az 51-esen”), a tétel fog nélküli,
  // a „melyik fog?” kérdés a hallott fogszámot mutatja; ha az oldal / állcsont elhangzott, az illő fog előjelölt (magától nem kerül be)
  const sideJawOf = (n: number): [string | null, string | null] => {
    const m = mentions.find(v => v.n === n)
    let side: string | null = null, jaw: string | null = null
    if (m) {
      for (let j = m.start - 1; j >= Math.max(0, m.start - 3) && toks[j] !== '|'; j--) { const sd = isSide(toks[j]), w = isJaw(toks[j]); if (sd && !side) side = sd; else if (w && !jaw) jaw = w; else if (!sd && !w) break }
      for (let j = m.start; j <= m.end; j++) { side ||= isSide(toks[j]); jaw ||= isJaw(toks[j]) }
      // a mondatban fogjelölésen kívül mondott oldal / állcsont („Felső bölcsességfog eltávolítása a 26-oson.”)
      if (!side || !jaw) {
        let a0 = m.start, b0 = m.end
        while (a0 > 0 && !tx.sentEnd.has(a0 - 1)) a0--
        while (b0 < toks.length - 1 && !tx.sentEnd.has(b0 + 1)) b0++
        for (let j = a0; j <= b0; j++) if (!toothIdx.has(j)) { side ||= isSide(toks[j]); jaw ||= isJaw(toks[j]) }
      }
    }
    return [side, jaw]
  }
  const hintFor = (scope: NonNullable<ReturnType<typeof scopeOfId>>, n: number): number | undefined => {
    // „Bal felső hatos bölcsességfog” – a pozíciószó utáni „nyolcas” a bölcsességfog szava, az oldal / állcsont szerinti nyolcas
    if (scope === 'wisdom' && wiseHint.has(n)) return wiseHint.get(n)
    const [side, jaw] = sideJawOf(n)
    return fittingTooth(scope, n, side, jaw)
  }
  for (const l of [done, suggested] as ItemPair[][]) for (let k = l.length - 1; k >= 0; k--) {
    const p = l[k]!
    const scope = p.tooth === null ? undefined : scopeOfId(p.typeId)
    if (!scope || fitsToothScope(scope, p.tooth, p.range)) continue
    const heard = p.tooth!, hint = hintFor(scope, heard)
    const same = l.find(e => e !== p && e.tooth === null && e.typeId === p.typeId)
    if (same) { same.heard ??= heard; if (hint !== undefined) same.hint ??= hint; l.splice(k, 1); continue }
    p.tooth = null; p.heard = heard
    delete p.range; delete p.listed; delete p.pontic
    if (hint !== undefined) p.hint = hint
  }
  const free = freeTempFill({ done, doneTypes: [...doneTypes], absorbed }, st.types, namedTempTeeth(text, st), opts.planned)
  return { suggested, suggestOnlyTeeth, conflicts, ...free }
}
/** B-176: a fogszámmal az ideiglenes zárásra / tömésre mondott fogak (a gyökérkezelést is kimondó mondatrész fogszáma a gyökérkezelésé) */
function namedTempTeeth(text: string, st: ParseCtx): number[] {
  return String(text || '').split(/[.!?;,\n]+/).flatMap(c => {
    const n = norm(c)
    if (!/ideiglenes(en)?\s+(le\s+)?((lett|van)\s+)?(le)?(zar|tom)|(le)?zar[a-z]*(\s+le)?\s+ideiglenesen/.test(n) || /gyoker|csatorn|trepan|betet|kalcium/.test(n)) return []
    return findTeeth(tokenize(c), { ctx: st }).map(m => m.n)
  })
}
/** B-176 (v2.19 7. pont): az ugyanabban a kezelésben gyökérkezelt fogra fogszámmal mondott ideiglenes zárás / tömés nem külön díjas tétel – a mondatok
 * sorrendjétől függetlenül. Az előjegyzett (tervezett) ideiglenes tömés tétel marad. */
function freeTempFill(p: { done: ItemPair[]; doneTypes: string[]; absorbed?: string[] }, types: TreatmentType[], named: number[], planned?: string[]): { done: ItemPair[]; doneTypes: string[]; absorbed?: string[]; tempFree?: number[] } {
  const typeOf = (id: string) => types.find(t => t.id === id)
  // gyökérkezelés, trepanálás és a gyökérkezelés lépései (a GY05 csapberagasztás nem az)
  const isRoot = (id: string) => { const t = typeOf(id); return id === 'gyoker' || (!!t && t.group === 'GY' && t.code !== 'GY05') }
  const roots = new Set(p.done.filter(d => d.tooth !== null && isRoot(d.typeId)).map(d => d.tooth))
  const gone = p.done.filter(d => d.tooth !== null && roots.has(d.tooth) && named.includes(d.tooth) && isTempFill(typeOf(d.typeId)) && !planned?.includes(d.typeId))
  if (!gone.length) return p
  const done = p.done.filter(d => !gone.includes(d))
  const dropped = [...new Set(gone.map(d => d.typeId))].filter(id => !done.some(d => d.typeId === id))
  return { done, doneTypes: p.doneTypes.filter(id => !dropped.includes(id)), absorbed: [...(p.absorbed || []), ...dropped], tempFree: [...new Set(gone.map(d => d.tooth!))] }
}

/* =====================================================================
 * v2.19b (gyűjtő v2.19 3., 4., 6., 8. pont): a tagadott, a következtetett és az eltávolított tételek – az előnézethez és az összefoglalóhoz
 * ===================================================================== */
export interface NegPair { tooth: number | null; typeId: string }
export interface NegFacts { pairs: NegPair[]; items: string[] }
/** a fog a mondatrészben, különben a mondaton belül előtte utoljára említett fog */
function toothAt(toks: string[], i: number, mentions: ToothMention[], sentEnd: Set<number>): number[] {
  let a = i; while (a > 0 && toks[a - 1] !== '|') a--
  let b = i; while (b < toks.length - 1 && toks[b + 1] !== '|') b++
  const own = mentions.filter(m => m.start >= a && m.start <= b).map(m => m.n)
  if (own.length) return own
  let s = a; while (s > 0 && !sentEnd.has(s - 1)) s--
  const prev = mentions.filter(m => m.start >= s && m.start < a)
  return prev.length ? [prev[prev.length - 1]!.n] : []
}
/** 3. pont 7–9.: a tagadott (nem történt) műveletek fogonként és a tagadott anyagok – az előnézet áthúzott sorai, a csomag-anyag kivétele, az összefoglaló megjegyzése */
export function negatedFacts(text: string, st: ParseCtx): NegFacts {
  const tx = tokenizeX(text)
  if (!tx.neg.size) return { pairs: [], items: [] }
  const raw = tx.raw, ms = findTeeth(raw, { ctx: st })
  const pairs: NegPair[] = [], items = new Set<string>()
  const idx = [...tx.neg].sort((x, y) => x - y)
  for (const i of idx) {
    const hits = typeHitAt(raw, i, st.types)
    if (hits.length) {
      const ids = dropVariantBase(new Set(hits.map(h => h.id)), st.types)
      ids.forEach(id => {
        const bound = !!st.types.find(t => t.id === id)?.toothBound
        const ts: (number | null)[] = bound ? toothAt(raw, i, ms, tx.sentEnd) : [null]
        ;(ts.length ? ts : [null]).forEach(t => { const tid = resolveForTooth(st.types, id, t); if (!pairs.some(p => p.tooth === t && p.typeId === tid)) pairs.push({ tooth: t, typeId: tid }) })
      })
      continue
    }
    let best: { it: Item; sc: number } | null = null
    st.items.forEach(it => (it.kw || []).forEach(kw => { if (kwMatchAt(raw, i, kw)) { const sc = norm(kw).replace(/[*\s]/g, '').length; if (!best || sc > best.sc) best = { it, sc } } }))
    if (best) items.add((best as { it: Item }).it.id)
  }
  return { pairs, items: [...items] }
}
/** 6. pont 6., 8. pont 2.: a „tömés” szó nélkül (fogszám + felszín) vagy befejezett alakból („kihúzva”) következtetett tételek – ⚠ megerősítéssel */
export function inferredPairs(text: string, st: ParseCtx): (NegPair & { why: 'felszin' | 'befejezett' })[] {
  const tx = tokenizeX(text), toks = tx.toks
  if (!toks.some(INFERRED_TOK)) return []
  const ms = findTeeth(toks, { ctx: st })
  const out: (NegPair & { why: 'felszin' | 'befejezett' })[] = []
  toks.forEach((t, i) => {
    if (!INFERRED_TOK(t)) return
    typeHitAt(toks, i, st.types).forEach(h => {
      const ts = h.toothBound ? toothAt(toks, i, ms, tx.sentEnd) : []
      ;(ts.length ? ts : [null]).forEach(n => { const tid = resolveForTooth(st.types, h.id, n); if (!out.some(p => p.tooth === n && p.typeId === tid)) out.push({ tooth: n, typeId: tid, why: t === 'tomesq' ? 'felszin' : 'befejezett' }) })
    })
  })
  return out
}
/** 4. pont 3.: a régi / ideiglenes tömés eltávolítása – összefoglaló-megjegyzés („36: régi tömés eltávolítva.”), nem tétel */
export function removalNotes(text: string, st: ParseCtx): string[] {
  const tx = tokenizeX(text), toks = tx.toks
  if (!toks.some(t => OLD_FILL_MARK[t])) return []
  const ms = findTeeth(toks, { ctx: st })
  const out: string[] = []
  toks.forEach((t, i) => {
    if (!OLD_FILL_MARK[t]) return
    const ts = toothAt(toks, i, ms, tx.sentEnd)
    const line = `${ts.length ? ts.join(', ') + ': ' : ''}${OLD_FILL_MARK[t]}.`
    if (!out.includes(line)) out.push(ts.length ? line : line.charAt(0).toUpperCase() + line.slice(1))
  })
  return out
}
/** 7. pont 2.: a gyökérkezelés kimondott lépései fogonként (legalább két lépésnél; B-175: az ideiglenes zárás egymagában is, díj nélküli jelölésként) – a tétel részlete és összefoglaló-sor */
export function rootStepLines(text: string, st: ParseCtx, tempFree?: number[]): { tooth: number | null; steps: string[]; text: string }[] {
  const out: { tooth: number | null; steps: string[]; text: string }[] = []
  let root = false, rootTeeth: number[] = []
  const add = (tooth: number | null, steps: string[]) => {
    const prev = out.find(o => o.tooth === tooth)
    if (prev) steps.forEach(x => { if (!prev.steps.includes(x)) prev.steps.push(x) })
    else out.push({ tooth, steps: [...steps], text: '' })
    const o = prev || out[out.length - 1]!
    o.text = `${tooth ? tooth + ': ' : ''}gyökérkezelés lépései: ${o.steps.join(', ')}.`
  }
  String(text || '').split(/(?<=[.!?;])\s+|\n+/).forEach(sen => {
    const n = norm(sen), steps = rootStepsOf(n)
    root = isRootSentence(n, root)
    if (!root) return
    const teethOf = (x: string) => findTeeth(tokenize(x), { ctx: st }).map(m => m.n)
    // a gyökérkezelt fogak: a gyökérkezelést kimondó mondatrész fogai (a többi tétel fogára a jelölés nem kerül át)
    const clauses = sen.split(/[,:]/)
    const named = clauses.flatMap((c, i) => {
      if (!/gyoker|csatorn|trepan/.test(norm(c))) return []
      for (let k = i; k >= 0; k--) { const m = teethOf(clauses[k]!); if (m.length) return m }
      return teethOf(c)
    })
    if (named.length) rootTeeth = [...new Set(named)]
    const teeth = teethOf(sen)
    if (steps.length >= 2) { add(teeth.length ? teeth[teeth.length - 1]! : null, steps); return }
    // B-175: az egylépéses gyökérkezelés ideiglenes zárása; más fogra kimondott zárás nem kerül a gyökérkezelt fogra
    if (!rootTempClose(n)) return
    const own = clauses.filter(c => rootTempClose(norm(c))).flatMap(teethOf)
    if (own.length && rootTeeth.length && !own.some(x => rootTeeth.includes(x))) return
    ;(rootTeeth.length ? rootTeeth : [null]).forEach(tooth => add(tooth, ['ideiglenes zárás']))
  })
  // B-176: a gyökérkezelt fogra külön (fogszámmal, akár másik mondatban vagy előbb) mondott ideiglenes zárás / tömés is lépésként látszik
  ;(tempFree ?? (/ideiglenes/.test(norm(text)) ? analyzeItems(text, st).tempFree : undefined) ?? []).forEach(tooth => add(tooth, ['ideiglenes zárás']))
  return out
}
/** v2.22 (B-116): a törzsadatban alapból nem szereplő, kimondott tömőanyag a tömés fogához – „amalgám” (a tétel megjegyzése és az összefoglaló sora) */
export function fillNotes(text: string, st: ParseCtx): { tooth: number | null; name: string }[] {
  const tx = tokenizeX(text), toks = tx.toks
  if (!toks.some(t => fillName(t))) return []
  const ms = findTeeth(toks, { ctx: st })
  return toks.flatMap((t, i) => { const name = fillName(t); if (!name) return []; const ts = toothAt(toks, i, ms, tx.sentEnd); return (ts.length ? ts : [null]).map(tooth => ({ tooth, name: name.toLowerCase() })) })
}
