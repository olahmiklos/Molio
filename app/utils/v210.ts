// Demó v2.10 – gyűjtő v2.10 3. pont: kezelési összefoglaló – vegyes megoldás. Tiszta, tesztelhető függvények:
// – a tartalmi szűrő bővítése (gyógyszer / gyógyszer-javaslat, lefolyás, fogszín, egyéb kezelési megjegyzés; kétes mondat → Megjegyzés-jelölt);
// – a szabad szövegű közlések gyűjtése kategóriával (tanács / gyógyszer, lefolyás / megjegyzés, egyéb);
// – számellenőrzés (számjeggyel és szóval írt számok normalizálva) az AI-mondat és a forrásmondat között;
// – laikus szakszó-ellenőrzés (csere laikus megfelelőre, különben átnézésre jelölés);
// – token-mérés (a Workers AI usage-e, különben becslés karakterszámból).
import { norm } from './dates'
import { toSecondPerson } from './v214'
import { unsaidClaims } from './v225'

/* ---------- 2. alpont: a tartalmi szűrő új kulcsszavai (ékezet nélküli, kisbetűs alakban) ---------- */
/** gyakori gyógyszer- és hatóanyagnevek, gyógyszerformák (a fogorvosi gyakorlatban) */
export const MED_KW = ['ibuprofen', 'nurofen', 'paracetamol', 'panadol', 'algopyrin', 'metamizol', 'cataflam', 'diklofenak', 'diclofenac', 'aspirin', 'kalmopyrin', 'no-spa', 'augmentin', 'amoxicillin', 'amoxicilin', 'amoxiclav', 'klindamicin', 'clindamycin', 'dalacin', 'metronidazol', 'klion', 'klorhexidin', 'chlorhexidin', 'corsodyl', 'antibiotikum', 'gyogyszer']
/** B-055: gyógyszerforma – önmagában nem tanács (a „kapszula” a kompozit kiszerelése is), csak gyógyszernév, adagolás vagy szedési ige mellett */
export const MED_FORM_KW = ['tabletta', 'kapszula', 'szirup']
/** a gyógyszer-javaslat igéi: „-t javasoltam / felírtam / rendeltem”, „szedje” */
const MED_VERB = /(?<![a-z])(javasoltam|javaslom|felirtam|felirom|felirok|rendeltem|szedje|szedjen|szedheti|vegye be)(?![a-z])/
/** adagolás: „napi háromszor”, „naponta kétszer”, „8 óránként”, „3x1” */
const DOSE = /(?<![a-z])(napi\s+\S+(szor|szer|x)|naponta|\d+\s*x\s*\d*|\S+\s+orankent|reggel\s+es\s+este)(?![a-z])/
/** a beavatkozás lefolyása és a páciens állapota */
export const COURSE_KW = ['turte', 'viselte', 'lefolyas', 'szovodmeny', 'komplikacio', 'verzett', 'rosszul lett', 'rosszul let', 'elajult', 'ajulas', 'izgatott', 'nyugodt', 'egyuttmukod', 'panaszmentes', 'zavartalan', 'esemenytelen', 'jol volt', 'megnyugodott']
/** egyéb kezelési megjegyzés */
export const NOTE_KW = ['megjegyzes', 'megjegyzem', 'fogszin', 'szinkulcs', 'szinvalaszt', 'allergi', 'terhes', 'kerte', 'keresere']
/** kétes mondat jelzője: a pácienshez / kezeléshez tartozhat, de nem egyértelmű */
const DOUBT_KW = ['paciens', 'beteg', 'kezeles', 'beavatkoz', 'rendeles', 'iny', 'ajk', 'nyelv', 'szajat', 'szaja']
/** fogszín: A1–D4 (VITA klasszikus színkulcs), az eredeti (nagybetűs) szövegben */
const SHADE = /(?<![\p{L}\d])[A-D][1-4](?:[.,]5)?(?![\p{L}\d])/u

const has = (n: string, kws: string[]) => kws.some(k => (k.includes(' ') || k.includes('-') ? n.includes(k) : new RegExp(`(?<![a-z])${k}`).test(n)))
/** B-055: gyógyszernév, vagy gyógyszerforma adagolással / szedési igével (ékezet nélküli, kisbetűs szövegen) */
export const medNamed = (n: string) => has(n, MED_KW) || (has(n, MED_FORM_KW) && (DOSE.test(n) || MED_VERB.test(n)))
export type FreeKind = 'med' | 'course' | 'shade' | 'note' | 'doubt' | null
/** egy mondat szabad közlés-fajtája (null: egyik sem) */
export function freeKind(sentence: string): FreeKind {
  const n = norm(sentence)
  if (medNamed(n) || (MED_VERB.test(n) && (DOSE.test(n) || /[a-z]{4,}t\s+(javasoltam|javaslom|felirtam|rendeltem)/.test(n))) || (/(?<![a-z])szedje/.test(n))) return 'med'
  if (has(n, COURSE_KW)) return 'course'
  if (SHADE.test(sentence) || /fogszin|szinkulcs/.test(n)) return 'shade'
  if (has(n, NOTE_KW)) return 'note'
  if (has(n, DOUBT_KW)) return 'doubt'
  return null
}
/** a gyógyszer-javaslat szabályalapon is tanács (2. és 3. alpont) */
export const isMedAdvice = (sentence: string) => freeKind(sentence) === 'med'

/* ---------- 3. alpont: szabad szövegű közlések gyűjtése ---------- */
export type FreeCat = 'tanacs' | 'lefolyas' | 'egyeb'
export const FREE_CAT_LABEL: Record<FreeCat, string> = { tanacs: 'tanács / gyógyszer', lefolyas: 'lefolyás / megjegyzés', egyeb: 'egyéb' }
export interface FreeStmt { id: string; text: string; cat: FreeCat; /** 4b: kétes – Megjegyzés-jelölt */ doubtful: boolean }
/** rövid, stabil azonosító a mondat normalizált szövegéből (a törlés / átírás újraszámoláskor is a mondathoz kötődik) */
export function stmtId(text: string): string {
  let h = 5381
  for (const c of norm(text).replace(/\s+/g, ' ').trim()) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0
  return 'free:' + h.toString(36)
}
/**
 * a megtartott mondatokból azok, amelyekből az értelmező nem nyert ki tényt (fog / kezelés / anyag / állapot / javaslat), és nem panasz – kategóriával.
 * `hasFacts`: a hívó értelmezése (ugyanaz, mint a kezelés feldolgozása); `advice`: a tartalmi szűrő tanács-mondatai.
 */
export function freeStatements(kept: string[], o: { hasFacts: (s: string) => boolean; complaints: string[]; advice: string[] }): FreeStmt[] {
  const out: FreeStmt[] = [], seen = new Set<string>()
  for (const s of kept) {
    if (o.complaints.includes(s) || o.hasFacts(s)) continue
    const k = freeKind(s)
    const isAdv = o.advice.includes(s) || k === 'med'
    if (!isAdv && !k) continue
    const cat: FreeCat = isAdv ? 'tanacs' : k === 'shade' ? 'egyeb' : 'lefolyas'
    const id = stmtId(s); if (seen.has(id)) continue
    seen.add(id)
    out.push({ id, text: s.trim(), cat, doubtful: !isAdv && k === 'doubt' })
  }
  return out
}
/** a szabad közlés sora az összefoglalóban */
export const freeSection = (c: FreeCat) => (c === 'tanacs' ? 'Tanács a páciensnek' : 'Megjegyzés')

/* ---------- 4. alpont: számellenőrzés (számjegy és szóval írt szám normalizálva) ---------- */
const UNITS: [string, number][] = [['nulla', 0], ['egy', 1], ['ketto', 2], ['ket', 2], ['harom', 3], ['harm', 3], ['negy', 4], ['ot', 5], ['hat', 6], ['het', 7], ['nyolc', 8], ['kilenc', 9]]
const TENS: [string, number][] = [['tizen', 10], ['tiz', 10], ['huszon', 20], ['husz', 20], ['harminc', 30], ['negyven', 40], ['otven', 50], ['hatvan', 60], ['hetven', 70], ['nyolcvan', 80], ['kilencven', 90]]
/** a számszó után megengedett végződések (rag, -szor, sorszám, melléknévképző) */
const SUFFIX = /^(|t|ot|et|at|os|es|as|osat|eset|asat|szor|szer|szoros|szeres|tol|ig|an|en|on|ad|ed|odik|edik|adik|ik|ra|re|nal|nel|bol|ben|ban|al|el|mal|mel|ast|est|ost|adszor|edszer|odszor)$/
/** gyakori szavak, amelyek számszóval kezdődnek, de nem számok */
const NOT_NUM = new Set(['egyen', 'egyeb', 'egyebkent', 'egyutt', 'egyszeru', 'egyes', 'hatas', 'hatasa', 'hatasos', 'hatar', 'hetfo', 'hete', 'otthon', 'harmonia', 'ketseg', 'ketes', 'negyzet', 'hatra', 'hatul', 'hatso', 'egyeni', 'tizedes'])
/** egy (ékezet nélküli) szóból a szám, ha számszó (harminchat, tizennégytől, háromszor, kettő), különben null */
export function wordNumber(w: string): number | null {
  if (NOT_NUM.has(w) || w.startsWith('egyutt') || w.startsWith('hatar') || w.startsWith('hatas') || w.startsWith('egyeb')) return null
  if (/^szaz/.test(w) && SUFFIX.test(w.slice(4))) return 100
  for (const [t, tv] of TENS) {
    if (!w.startsWith(t)) continue
    const rest = w.slice(t.length)
    if (SUFFIX.test(rest)) return tv
    if (t.endsWith('en') || t.endsWith('on') || t === 'harminc' || t.endsWith('ven') || t.endsWith('van')) {
      for (const [u, uv] of UNITS) if (uv > 0 && rest.startsWith(u) && SUFFIX.test(rest.slice(u.length))) return tv + uv
    }
  }
  for (const [u, uv] of UNITS) {
    if (!w.startsWith(u)) continue
    const rest = w.slice(u.length)
    if (u === 'harm' && !/^(at|adik|adszor|an)$/.test(rest)) continue
    if (SUFFIX.test(rest)) return uv
  }
  return null
}
/** a szövegben szereplő számok (számjeggyel: 36, 1,7, 3x; szóval: harminchat, háromszor) – fél / másfél is */
export function numbersIn(text: string): number[] {
  const out: number[] = []
  const t = norm(text)
  for (const m of t.matchAll(/\d+(?:[.,]\d+)?/g)) out.push(Number(m[0].replace(',', '.')))
  for (const w of t.replace(/\d+(?:[.,]\d+)?/g, ' ').split(/[^a-z]+/).filter(Boolean)) {
    if (w === 'masfel') { out.push(1.5); continue }
    const v = wordNumber(w); if (v !== null) out.push(v)
  }
  return out
}
export interface NumCheck { ok: boolean; ai: number[]; src: number[]; missing: number[] }
/** az AI-mondat minden száma szerepel-e a forrásmondatban (számjeggyel vagy szóval) */
export function numberCheck(aiText: string, source: string): NumCheck {
  const ai = numbersIn(aiText), src = numbersIn(source)
  const missing = [...new Set(ai.filter(x => !src.includes(x)))]
  return { ok: !missing.length, ai, src, missing }
}

/* ---------- 6. alpont: laikus változat – szakszó-ellenőrzés ---------- */
/** szakkifejezés → laikus megfelelő (az alapszótár felszín-, művelet-, állapot- és anyagneveiből és a gyakori diagnózisokból válogatva) */
export const LAY_TERMS: [RegExp, string][] = [
  [/extrakci\p{L}*/giu, 'foghúzás'], [/depurálás\p{L}*/giu, 'fogkő-eltávolítás'], [/trepanálás\p{L}*/giu, 'a fog megnyitása'],
  [/okkluzális|occlusalis/giu, 'rágófelszíni'], [/meziális|mesialis/giu, 'elülső oldali'], [/disztális|distalis/giu, 'hátsó oldali'],
  [/vesztibuláris|bukkális|buccalis/giu, 'arc felőli'], [/labiális|labialis/giu, 'ajak felőli'], [/linguális|lingualis/giu, 'nyelv felőli'], [/palatinális|palatinalis/giu, 'szájpadlás felőli'],
  [/incizális|inciziális|incisalis/giu, 'vágóéli'], [/pulpitisz\p{L}*|pulpitis\p{L}*/giu, 'fogbélgyulladás'], [/periapikális|periapicalis/giu, 'gyökércsúcs körüli'],
  [/gingivitisz|gingivitis/giu, 'ínygyulladás'], [/gingiva\p{L}*/giu, 'íny'], [/parodontitisz|parodontitis|periodontitis/giu, 'fogágybetegség'], [/parodontális/giu, 'fogágyi'],
  [/kompozit/giu, 'fogszínű tömőanyag'], [/retineált/giu, 'elő nem tört'], [/intraorális/giu, 'szájon belüli'], [/anesztézi\p{L}*/giu, 'érzéstelenítés'],
  [/kariesz|caries/giu, 'fogszuvasodás'], [/endodonci\p{L}*/giu, 'gyökérkezelés'], [/obturáció\p{L}*/giu, 'tömés'], [/abszcesszus\p{L}*|abscessus/giu, 'tályog'],
  [/radix/giu, 'gyökérmaradvány'], [/profilaxis/giu, 'megelőző kezelés'], [/mobilitás/giu, 'mozgathatóság'],
]
/** cserélhetetlen szakszó: rövidítés, latin kifejezés – a mondat átnézésre jelölődik */
const LAY_FLAG = /(?<![\p{L}])(MOD|MO|DO|MID|OD|NaOCl|CHX|ICDAS|p\.o\.|tbl\.?|i\.m\.|gangraena|alveolitis|apicalis|chronica|acuta|profunda|superficialis|exacerbat\p{L}*|necrosis|nekrózis)(?![\p{L}])/gu
export interface LayCheck { text: string; replaced: [string, string][]; flagged: string[] }
export function layCheck(text: string): LayCheck {
  let t = text
  const replaced: [string, string][] = []
  for (const [re, to] of LAY_TERMS) t = t.replace(re, (m: string) => { replaced.push([m, to]); return to })
  // v2.14 5. pont (B-073): a páciensnek szóló szöveg a pácienst szólítja meg, nem „a beteg”-ről beszél
  t = toSecondPerson(t)
  const flagged = [...new Set([...t.matchAll(LAY_FLAG)].map(m => m[0]))]
  return { text: t, replaced, flagged }
}
/** felszínek laikus leírása („MOD” → „a fog rágófelszínén és két oldalán”) */
export function laySurfaces(s: string[]): string {
  const set = new Set(s.map(x => x.toUpperCase()))
  const top = set.has('O') ? 'rágófelszínén' : set.has('I') ? 'vágóélén' : ''
  const sides = ['M', 'D', 'B', 'L', 'P'].filter(x => set.has(x)).length
  const side = sides === 0 ? '' : sides === 1 ? (set.has('M') ? 'elülső oldalán' : set.has('D') ? 'hátsó oldalán' : set.has('B') ? 'arc felőli oldalán' : set.has('L') ? 'nyelv felőli oldalán' : 'szájpadlás felőli oldalán') : sides === 2 ? 'két oldalán' : `${sides} oldalán`
  if (!top && !side) return ''
  return 'a fog ' + [top, side].filter(Boolean).join(' és ')
}

/* ---------- 8. alpont: tokenszám ---------- */
export interface TokenUse { in: number; out: number; exact: boolean }
/** a Workers AI usage-e (prompt_tokens / completion_tokens), különben becslés karakterszámból (kb. 4 karakter / token), jelölve */
export function tokenUse(usage: unknown, inChars: number, outChars: number): TokenUse {
  const u = usage as { prompt_tokens?: unknown; completion_tokens?: unknown } | null
  if (u && typeof u.prompt_tokens === 'number' && typeof u.completion_tokens === 'number') return { in: u.prompt_tokens, out: u.completion_tokens, exact: true }
  return { in: Math.ceil(inChars / 4), out: Math.ceil(outChars / 4), exact: false }
}

/* ---------- 4–5. alpont: a szabad sor szövege és jelölése ---------- */
export type FreeMark = 'ai' | 'raw' | 'doubt' | 'event' | 'corr'
export interface FreeLine { id: string; section: string; text: string; mark: FreeMark; src: string; cat: FreeCat; check?: NumCheck; lay: string | null; layFlag: string[] }
/**
 * a szabad közlés sora: AI-mondat, ha van és a számellenőrzésen átmegy (✦ AI-javaslat); különben a forrásmondat szó szerint („nem feldolgozott diktálás”);
 * kétes mondat: Megjegyzés-jelölt. A laikus szöveg: az AI laikus mondata (szám- és szakszó-ellenőrzéssel), AI nélkül a forrásmondat szakszó-cserével; ha cserélhetetlen szakszó marad, `layFlag` (nem kerül be automatikusan).
 */
export function freeLine(f: FreeStmt, ai?: { text?: string; lay?: string }): FreeLine {
  const section = freeSection(f.cat)
  let text = f.text, mark: FreeMark = f.doubtful ? 'doubt' : 'raw', check: NumCheck | undefined
  if (ai?.text?.trim()) {
    check = numberCheck(ai.text, f.text)
    // v2.25 (B-134): a forrásmondatban nem szereplő állítás (tájékoztatás, beleegyezés …) nem kerülhet be
    if (unsaidClaims(ai.text, f.text).length) check = { ...check, ok: false }
    if (check.ok) { text = ai.text.trim(); if (!f.doubtful) mark = 'ai' }
  }
  let lay: string | null = null, layFlag: string[] = []
  const aiLay = ai?.lay?.trim()
  if (aiLay && numberCheck(aiLay, f.text).ok && !unsaidClaims(aiLay, f.text).length) { const c = layCheck(aiLay); lay = c.text; layFlag = c.flagged }
  else {
    const c = layCheck(f.text)
    // AI nélkül a szakszót tartalmazó szabad mondat nem kerül automatikusan a laikus változatba (jelölve felajánlódik)
    lay = c.text; layFlag = c.replaced.length || c.flagged.length ? [...c.replaced.map(r => r[0]), ...c.flagged] : []
  }
  return { id: f.id, section, text, mark, src: f.text, cat: f.cat, check, lay, layFlag }
}
/** a laikus változatba alapból bekerül-e: tanács igen (ha nincs átnézendő szakszó), a többi csak a kapcsolóval; a kényszerített (orvos engedte) mindig */
export function layIncluded(l: Pick<FreeLine, 'cat' | 'layFlag'>, o: { otherOn: boolean; forced: boolean }): boolean {
  if (o.forced) return true
  if (l.layFlag.length) return false
  return l.cat === 'tanacs' || o.otherOn
}
