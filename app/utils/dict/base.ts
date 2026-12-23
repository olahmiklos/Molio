// Diktálási alapszótár (spec v2.3, 4. pont): szleng / köznyelvi kifejezés → hivatalos elnevezés.
// A táblázat sorai (SZ-001…SZ-132) betöltéskor szinonimaszabályokká válnak; a demóban mind a 132 sor működik, ellenőrzési állapot nélkül.
// v2.19a: + a díjlista 97 új tétele (SZ-133…SZ-229, „fogorvosi ellenőrzés: nincs”).
import { norm } from '../dates'
import { BASE_RAW } from './baseData'
import { CATALOG_ROWS } from '../catalog219'
import { FDI_TEETH, numberWord } from './numbers'
import { lev, phon, similarity } from './similar'
import { fixSibilant } from '../v219b'
import { V06_CODES, V06_NEW } from './baseData06'

/** v2.26a (gyűjtő v2.26 6. pont): + NEAK fogászati kód, BNO-kód, forrás (F-nnn), megfeleltetés megjegyzése (a táblázat K–N oszlopa) */
export interface BaseRow { id: string; cat: string; forms: string[]; official: string; code: string; note: string; neak?: string; bno?: string; src?: string; map?: string }

/** v2.19a (gyűjtő v2.19 11. pont 6.): a díjlista új tételei „Művelet” sorként (SZ-133-tól), „fogorvosi ellenőrzés: nincs” jelöléssel.
 * A sor kódja a díjlista-kód (a CANON-ban nincs), ezért átírást nem végez: ismert kifejezés és szakszó (a felismerést a kezeléstípus kulcsszavai végzik). */
export const V219_CHECK_NOTE = 'fogorvosi ellenőrzés: nincs'
function v219Rows(start: number): BaseRow[] {
  return CATALOG_ROWS.filter(r => !r[8]).map((r, k) => {
    const [code, name, , , , , , kw] = r
    const paren = (name.match(/\(([^)]*)\)/)?.[1] || '').split(/\s*[/,]\s*/).filter(x => x && !/^pl\./.test(x))
    const forms = [...new Set([name.replace(/\s*\([^)]*\)/g, '').toLowerCase(), ...paren.map(x => x.toLowerCase())])]
    return { id: `SZ-${start + k}`, cat: 'Művelet', forms, official: name, code, note: `v2.19 11. pont – ${V219_CHECK_NOTE}; diktálási kulcsszavak: ${kw.join(', ')}` }
  })
}
const RAW_ROWS: BaseRow[] = BASE_RAW.split('\n').map(l => {
  const [id, cat, forms, official, code, note] = l.split('|')
  return { id: id!, cat: cat!, forms: forms!.split(';').map(x => x.trim()).filter(Boolean), official: official!, code: code!, note: note || '' }
})
/** v2.19b (gyűjtő v2.19 7. pont 1., 5.): a gyökérkezelés lépései és a „kontroll röntgen” – „fogorvosi ellenőrzés: nincs” jelöléssel (SZ-230-tól).
 * A sor kódja a díjlista-kód / anyagkód (a CANON-ban nincs), ezért átírást nem végez: az értelmezést a tokenizáló szabályai adják (v219b.ts). */
const V219B_RAW: [string, string, string, string, string][] = [
  ['Művelet', 'gyökértömés; végleges gyökértömés; csatornatömés', 'Végleges gyökértömés', 'GY03', 'a gyökérkezelés lépése, külön díjtétel'],
  ['Művelet', 'trepanálás; trepanáció; csatornafeltárás', 'Gyökérkezelés, első ülés (trepanálás, feltárás)', 'GY01', 'a gyökérkezelés lépése, külön díjtétel (korábban: gyökérkezelés)'],
  ['Művelet', 'csatornatágítás; gépi tágítás', 'Gyökérkezelés (a díj a fogtípusból)', 'GY02', 'a gyökérkezelés lépése; a lépés a tétel részleteként és az összefoglalóban'],
  ['Művelet', 'kalcium-hidroxid betét; gyógyszeres betét', 'Ideiglenes gyógyszeres gyökértömés (betét)', 'GY04', 'a gyökérkezelés lépése, külön díjtétel; anyag: kalcium-hidroxid'],
  ['Anyag', 'kalcium-hidroxid; kalcium-hidroxid paszta', 'Kalcium-hidroxid paszta (gyógyszeres betét)', 'ANYAG_KALCIUMHIDROXID', 'Cooldent minta-anyag, egység: adag'],
  ['Művelet', 'kontroll röntgen; kontrollfelvétel; ellenőrző röntgen', 'Intraorális röntgenfelvétel', 'RTG', 'a „kontroll” itt jelző – nem „Állapotfelmérés, kontroll” tétel'],
  ['Anyag', 'ideiglenes zárás', 'Ideiglenes tömőanyag (felhasználás)', 'ANYAG_IDEIGLENES_ZARAS', 'a gyökérkezelés mellett csak anyagfelhasználás, külön díjas tétel nélkül'],
]
function v219bRows(start: number): BaseRow[] {
  return V219B_RAW.map(([cat, forms, official, code, note], k) => ({ id: `SZ-${start + k}`, cat, forms: forms.split(';').map(x => x.trim()), official, code, note: `v2.19 7. pont – ${V219_CHECK_NOTE}; ${note}` }))
}
const V219A_ROWS = v219Rows(RAW_ROWS.length + 1)
const V04_ROWS: BaseRow[] = [...RAW_ROWS, ...V219A_ROWS, ...v219bRows(RAW_ROWS.length + V219A_ROWS.length + 1)]
/** v2.26a (6. pont): a v0.6 kódoszlopai a meglévő sorokon; a 90 új NEAK-sor (SZ-237–SZ-326) és a 107 BNO-sor (SZ-327–SZ-433).
 * Az új sorok kódja (NEAK_…, BNO_…) a CANON-ban nincs: átírást nem végeznek, a meglévő felismerést nem módosítják. */
const withCodes = (r: BaseRow): BaseRow => { const c = V06_CODES[r.id]; return c ? { ...r, ...(c[0] ? { neak: c[0] } : {}), ...(c[1] ? { bno: c[1] } : {}), ...(c[2] ? { src: c[2] } : {}), ...(c[3] ? { map: c[3] } : {}) } : r }
const NEW_ROWS: BaseRow[] = V06_NEW.map(([id, cat, forms, official, code, note, neak, bno, src, map]) => ({ id, cat, forms: forms.split(';').map(x => x.trim()).filter(Boolean), official, code, note, ...(neak ? { neak } : {}), ...(bno ? { bno } : {}), ...(src ? { src } : {}), ...(map ? { map } : {}) }))
/** v2.27b (gyűjtő v2.27 3. pont 6.): a jóváhagyott négy új alak (2026-12-23) – „fogorvosi ellenőrzés: nincs”; a „Calxyl” a fogorvosi átnézésnél ellenőrizendő.
 * Az átírást a v227b.ts végzi (a rövid „OP”, „CT” az általános szabályokból kimaradna) – a sorok kódja a díjlista-kód / meglévő kód. */
export const V227B_ROWS: BaseRow[] = ([
  ['Művelet', 'OP', 'Panorámaröntgen (OPG)', 'VD09', 'rövidítés, önálló szóként'],
  ['Művelet', 'CT', 'CBCT (3D) felvétel', 'VD11', 'fogászatban a CT = CBCT'],
  ['Művelet', 'szutúra', 'Sebvarrás', 'VARRAS', 'latin eredetű szakszó (sutura)'],
  ['Művelet', 'Calxyl; Calxyl betét', 'Ideiglenes gyógyszeres gyökértömés (kalcium-hidroxid betét)', 'GY04', 'márkanév – fogorvosi átnézésnél ellenőrizendő'],
] as const).map(([cat, forms, official, code, note], k) => ({ id: `SZ-${434 + k}`, cat, forms: forms.split(';').map(x => x.trim()), official, code, note: `v2.27 3. pont – ${V219_CHECK_NOTE}; ${note}` }))
export const BASE_ROWS: BaseRow[] = [...V04_ROWS.map(withCodes), ...NEW_ROWS, ...V227B_ROWS]
export const BASE_VERSION = { version: 'v0.7', date: '2026. 12. 23.', rows: BASE_ROWS.length }
export const BNO_CAT = 'Diagnózis (BNO)'
/** a v0.6-tal érkezett sor (SZ-237-től): a kódtáblában megjelenik; diktálási kulcsszó csak a 3b szerinti NEAK-sor */
export const isV06New = (r: Pick<BaseRow, 'id'>) => r.id >= 'SZ-237' && r.id < 'SZ-434'
export const isBnoRow = (r: Pick<BaseRow, 'cat'>) => r.cat === BNO_CAT
/** a kód(ok) listája: „TA 102 / TA 103” → ['TA 102', 'TA 103']; „K0000 / K0810” → ['K0000', 'K0810'] */
export const codeList = (v?: string) => (v || '').split('/').map(x => x.trim()).filter(Boolean)
/** BNO-kód kijelzése: K0210 → K02.1 (a NEAK-törzs 5 karakteres alakjából) */
export const bnoDot = (c: string) => (/^[A-Z]\d{4}$/.test(c) ? `${c.slice(0, 3)}.${c.slice(3, 4)}${c[4] === '0' ? '' : c[4]}` : c)
const phrase = (s: string) => norm(s).replace(/\([^)]*\)/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim()
const hasPhrase = (a: string, b: string) => !!a && !!b && (' ' + b + ' ').includes(' ' + a + ' ')
/** 3b. diktálással felismert kör: a 90 új NEAK-sorból az, amelynek hivatalos neve a kezelési díjlista egy tételének nevét tartalmazza (vagy fordítva),
 * illetve a lefedettségi lista egy mondatában elhangzik. Adatból számolva: a díjlista (a rendelő kezeléstípusai) változásával a kör is változik. */
export function dictNeakRows(feeNames: string[], coverage: string[] = []): Set<string> {
  const fees = feeNames.map(phrase).filter(x => x.length >= 6), cov = coverage.map(phrase)
  return new Set(NEW_ROWS.filter(r => r.neak && !isBnoRow(r)).filter(r => { const n = phrase(r.official); return fees.some(f => hasPhrase(f, n) || hasPhrase(n, f)) || cov.some(c => hasPhrase(n, c)) }).map(r => r.id))
}
/** a díjlista alapértéke (ha a hívó nem ad át kezeléstípusokat): a Cooldent minta-díjlista */
const DEFAULT_FEES = CATALOG_ROWS.map(r => r[1])

/** a szótár sorának kódja → az értelmezőben (kulcsszavak, kódkészletek) már ismert alak; ahol nincs, a sor csak „ismert kifejezés”, tételt nem hoz létre a demó katalógusában */
const CANON: Record<string, string> = {
  // fogszám-pozíciók
  x1: 'egyes', x2: 'kettes', x3: 'harmas', x4: 'negyes', x5: 'otos', x6: 'hatos', x7: 'hetes', x8: 'nyolcas',
  // felszínek
  M: 'mezialis', D: 'disztalis', O: 'okkluzalis', I: 'okkluzalis', B: 'bukkalis', V: 'vesztibularis', L: 'lingualis', P: 'palatinalis',
  // fogállapotok
  HIANYZIK: 'hianyzik', EXTRAHALVA: 'extrahalt', SZUVAS: 'szuvas', TOMOTT: 'tomott', KORONA: 'koronas', IMPLANTATUM: 'implantatum', HID: 'hidtag', GYOKERMARADVANY: 'gyokermaradvany',
  GYOKERKEZELT: 'gyokerkezelt', EP: 'ep', MOZGATHATO: 'mozgathato', RETINEALT: 'retinealt', TOROTT: 'torott',
  // műveletek
  EXTRAKCIO: 'extrakcio', TOMES: 'tomtem', TOMES_KOMPOZIT: 'kompozit tomes', GYOKERKEZELES: 'gyokerkezeles', TREPANACIO: 'trepanaltam', FOGKO_ELTAVOLITAS: 'fogkoeltavolitas',
  ERZESTELENITES: 'erzestelenites', KONTROLL: 'kontroll', ALLAPOTFELMERES: 'allapotfelmeres', PREPARALAS: 'preparalas', VARRAS: 'varrtam', VARRATSZEDES: 'szalszedes',
  // anyagok
  ANYAG_ERZESTELENITO: 'ampulla', ANYAG_TAMPON: 'tampon', ANYAG_GEZ: 'gezlap', ANYAG_POLIRPASZTA: 'polirpaszta', ANYAG_KOMPOZIT: 'kompozit', ANYAG_BONDING: 'bond', ANYAG_SAVAZO: 'savazo',
  ANYAG_TAGITO: 'reszelo', ANYAG_GUTTAPERCHA: 'guttapercha', ANYAG_NAOCL: 'hipoklorit', ANYAG_LENYOMAT: 'lenyomat', ANYAG_IDEIGLENES: 'ideiglenes', ANYAG_VARROFONAL: 'varrofonal',
  ANYAG_KESZTYU: 'kesztyu', ANYAG_NYALSZIVO: 'nyalszivo',
}
/** kétértelmű vagy túl rövid / köznapi alak: nem íródik át csendben (kontextus vagy ⚠ dönt) */
const NO_AUTO = new Set(['kivettem', 'leszedtem', 'tu', 'tut', 'sav', 'dam', 'tej', 'ep', 'rago', 'laza', 'csavar', 'mod', 'ment', 'na', 'akkor', 'par', 'fel', 'kicsit', 'ek', 'fonal', 'lakk', 'felul', 'alul', 'hipo', 'file', 'fajl', 'gutta', 'mo', 'felvetel', 'szuri', 'injekcio', 'ragaszto', 'tomes', 'tomtem', 'huzas', 'plomba', 'sapka',
  // v2.18 (B-089): a „státuszfelvétel” / „státusz” a státuszfelvétel szóbeli jelzése (és a Státuszfelvétel tétel) – nem íródik át „állapotfelmérés”-re
  'statuszfelvetel', 'statusz felvetel', 'statusz'])
/** köznapi, de egyértelműen leképezhető alakok pótlása (a NO_AUTO miatt kimaradt fontos szinonimák) */
const EXTRA: [string, string][] = [['szuri', 'ampulla'], ['suri', 'ampulla'], ['injekcio', 'ampulla'], ['plomba', 'tomott'], ['sapka', 'koronas'], ['sapkas', 'koronas'], ['hipo', 'hipoklorit'], ['gutta', 'guttapercha'],
  ['jobb fent', 'jobb felso'], ['jobb lent', 'jobb also'], ['bal fent', 'bal felso'], ['bal lent', 'bal also'], ['meziookkluzalis', 'mezialis okkluzalis'], ['disztookkluzalis', 'disztalis okkluzalis'],
  ['mezio okkluzalis', 'mezialis okkluzalis'], ['diszto okkluzalis', 'disztalis okkluzalis'], ['meziookkluzodisztalis', 'mezialis okkluzalis disztalis'], ['em o de', 'mod'], ['em o', 'mo'], ['de o', 'do'], ['emode', 'mod'], ['emo', 'mo'],
  ['kerem', 'kerek'], ['kesztyut', 'kesztyu']]

/** a végleges alak (kód) szerinti leképezés: [elhangzó alak (ékezet nélkül), kanonikus alak] */
export function baseRules(): [string, string][] {
  const out = new Map<string, string>()
  BASE_ROWS.forEach(r => {
    const to = CANON[r.code]
    if (!to) return
    r.forms.forEach(f => {
      if (/[\[\]]/.test(f)) return
      const from = norm(f).replace(/[-]/g, ' ').replace(/\s+/g, ' ').trim()
      if (!from || from === to || NO_AUTO.has(from) || (from.length < 4 && !from.includes(' '))) return
      // a Fogszám-sorok kódja (x1…) csak a pozíciónevekre vonatkozik
      if (r.cat === 'Fogszám' && !/^x\d$/.test(r.code)) return
      if (r.cat === 'Művelet' && r.code === 'TOMES' && (from === 'tomes' || from === 'tomtem')) return
      // v2.19b 8. pont 2.: a befejezett alak („kihúzva”) kezelésben elvégzett tétel is – az értelmező a vizit fajtája szerint dönt (nem íródik át „extrahált”-ra)
      if (r.code === 'EXTRAHALVA' && /^(kihuzva|extrahalva|ki lett huzva)$/.test(from)) return
      out.set(from, to)
    })
  })
  EXTRA.forEach(([a, b]) => out.set(a, b))
  // a hangfelismerési tévesztések (SZ-118…127) közvetlen javítások
  ;[['polir pasta', 'polirpaszta'], ['polir paszta', 'polirpaszta'], ['polirpasta', 'polirpaszta'], ['extra kcio', 'extrakcio'], ['extra halas', 'extrakcio'], ['trepanal tam', 'trepanaltam'], ['trepanalt am', 'trepanaltam'],
    ['kofer dam', 'kofferdam'], ['koffer dam', 'kofferdam'], ['okkluzialis', 'okkluzalis'], ['okluzalis', 'okkluzalis']].forEach(([a, b]) => out.set(a!, b!))
  return [...out.entries()].sort((a, b) => b[0].length - a[0].length)
}

let compiled: { re: RegExp; map: Map<string, string> } | null = null
function compile() {
  if (compiled) return compiled
  const rules = baseRules()
  const map = new Map(rules)
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+')
  compiled = { re: new RegExp(`(?<![a-z0-9])(?:${rules.map(r => esc(r[0])).join('|')})(?![a-z0-9])`, 'g'), map }
  return compiled
}

/** a fogszámok más formáiban mondott alakjainak egységesítése: „harminc hat os”, „3-6”, „30 6-os”, „tejfog jobb felső négyes” */
export function fuseTeeth(t: string): string {
  const U: Record<string, string> = { egy: 'egyes', ket: 'kettes', ketto: 'kettes', harom: 'harmas', negy: 'negyes', ot: 'otos', hat: 'hatos', het: 'hetes', nyolc: 'nyolcas' }
  const TENS = 'tizen|huszon|harminc|negyven|otven|hatvan|hetven|nyolcvan'
  const UNITS = Object.keys(U).sort((a, b) => b.length - a.length).join('|')
  // „harminc hat os”, „harminc-hat-os”, „harminc hatos” → „harminchatos”
  t = t.replace(new RegExp(`(?<![a-z])(${TENS})[\\s-]*(${UNITS})(?:[\\s-]*(?:os|es|as))?(?![a-z])`, 'g'), (_m, ten: string, u: string) => ten + U[u])
  // „30 6-os” → „36-os”
  t = t.replace(/(?<![\d.,])([1-8])0\s+([1-8])[\s-]*(os|es|as)(?![a-z])/g, '$1$2-$3')
  // „három-hat”, „hármas-hatos” (kötőjellel mondott kvadráns + pozíció)
  const Q: Record<string, number> = { egy: 1, egyes: 1, ket: 2, kettes: 2, harom: 3, harmas: 3, negy: 4, negyes: 4 }
  const P: Record<string, number> = { egy: 1, egyes: 1, ket: 2, kettes: 2, harom: 3, harmas: 3, negy: 4, negyes: 4, ot: 5, otos: 5, hat: 6, hatos: 6, het: 7, hetes: 7, nyolc: 8, nyolcas: 8 }
  t = t.replace(/(?<![a-z-])(egyes|kettes|harmas|negyes|egy|ket|harom|negy)-(egyes|kettes|harmas|negyes|otos|hatos|hetes|nyolcas|egy|ket|harom|negy|ot|hat|het|nyolc)(?:-?(?:os|es|as))?(?![a-z-])/g, (_m, q: string, p: string) => `${Q[q]}${P[p]}-os`)
  // tejfog előre: „tejfog jobb felső négyes”, „jobb felső tej négyes” → „jobb felső négyes tejfog”
  t = t.replace(/tejfog\s+(jobb|bal)\s+(felso|also)\s+([a-z]+)/g, '$1 $2 $3 tejfog').replace(/(jobb|bal)\s+(felso|also)\s+tej\s+([a-z]+)/g, '$1 $2 $3 tejfog')
  return t
}

export interface BaseHit { from: string; to: string }
/** „fok” (ragozva: fokon, fokot, foknal) után fogszám: számjegyes FDI-szám (11–48, 51–85), tízes számnév, vagy „jobb / bal felső / alsó” */
const FOK_RE = /(^|[^a-z0-9])fok(?:on|ot|nal|ra)?(\s+)(?=(?:[1-4][1-8]|[5-8][1-5])(?![0-9])|(?:tizen|huszon|harminc|negyven|otven|hatvan|hetven|nyolcvan)|(?:jobb|bal)\s+(?:felso|also|fent|lent))/g
const NUM_TAIL = /(odik|edik|adik|ost|est|ast|os|es|as|ot|et|at|t)$/
/** a hasonlósági küszöb a torzult számnévre (v2.3 10. pont; a mérés után felülvizsgálandó) */
export const FOG_SPLIT_MIN = 0.8
let toothWords: { n: number; w: string }[] | null = null
/** a legközelebbi fogszám-számnév és a megmaradó rag; nincs elég közeli → null */
export function nearestToothWord(rest: string): { n: number; word: string; tail: string; score: number } | null {
  toothWords ??= FDI_TEETH.map(n => ({ n, w: numberWord(n) }))
  const stem = rest.replace(NUM_TAIL, '')
  let best: { n: number; word: string; tail: string; score: number } | null = null
  for (const cand of stem !== rest && stem.length >= 4 ? [rest, stem] : [rest]) {
    for (const t of toothWords) {
      const sc = similarity(cand, t.w)
      if (sc >= FOG_SPLIT_MIN && (!best || sc > best.score)) best = { n: t.n, word: t.w, tail: rest.slice(cand.length), score: sc }
    }
  }
  return best
}
/** v2.8 2. pont: a legközelebbi fogszám-számnevek fogszámonként (csökkenő egyezés szerint) – a kétértelműség felismeréséhez */
export function rankToothWords(rest: string): { n: number; word: string; tail: string; score: number; raw: number }[] {
  toothWords ??= FDI_TEETH.map(n => ({ n, w: numberWord(n) }))
  const stem = rest.replace(NUM_TAIL, '')
  const best = new Map<number, { n: number; word: string; tail: string; score: number; raw: number }>()
  for (const cand of stem !== rest && stem.length >= 4 ? [rest, stem] : [rest]) {
    for (const t of toothWords) {
      const sc = similarity(cand, t.w)
      // betű szerinti (hangzásbeli kiegyenlítés nélküli) egyezés: a „tizenegy” ↔ „tizennégy” hangzásra azonos kulcsát különbözteti meg
      const raw = 1 - lev(cand, t.w) / Math.max(cand.length, t.w.length)
      const b = best.get(t.n)
      if (!b || sc > b.score || (sc === b.score && raw > b.raw)) best.set(t.n, { n: t.n, word: t.w, tail: rest.slice(cand.length), score: sc, raw })
    }
  }
  return [...best.values()].sort((a, b) => b.score - a.score || b.raw - a.raw)
}
/** ha két különböző fogszám egyezése ennyin belül van, a javítás bizonytalan (nem javít, csak jelöl – v2.6 9. pont) */
export const FOG_SPLIT_AMBIG = 0.03
/** a „fog”-gal kezdődő valódi (szak)szavak: ezek maradnak érintetlenül (fogkő, foghúzás, fogsor, fogkefe, fogorvos …) */
const FOG_REAL = /^fog(?:ko|huz|sor|kef|szab|seg|sely|iny|hus|asz|orv|pot|mos|feh|tech|bel|iv|all|az|ad|ak|ja|ai|an|en|in|ol|ra|ro|ho|ba|bo|na|ig|ru|on$|at$|a$)/
/** a tördelt alak egy szava: csak betűkből áll, rövid (legfeljebb 10 betű) */
const SHORT_WORD = /^[a-z]{1,10}$/
export interface SplitHit extends BaseHit { unsure?: boolean }
/**
 * v2.7 2. pont (B-027) + v2.8 2. pont: „fog” + (torzult) számnév szóhatár-javítása, a számnév számjegyre javítva, a rag megmarad.
 * – egybeírt alak: „fogharminshat” → „fog 36”, „fogharminshatos” → „fog 36-os”;
 * – tördelt alak: a „fog”-gal kezdődő vagy ahhoz hangzásra közeli szó („fogar”, „fogarminc”, „fok”) után legfeljebb 3 rövid szó összevontan
 *   (ékezet és szóköz nélkül) vetődik össze a számnevekkel: „fogar minns hatos” → „fog 36-os”, „fog harmint hatos” → „fog 36-os”;
 * – csak érvényes FDI-fogszámra, legalább 80%-os egyezéssel; ha két fogszám közel azonos egyezést ad, nem javít (bizonytalan: unsure).
 */
export function splitFogNumber(text: string): { text: string; hits: SplitHit[] } {
  const hits: SplitHit[] = []
  const parts = text.match(/[a-z0-9]+|[^a-z0-9]+/g) || []
  const isWord = (k: number) => /^[a-z0-9]+$/.test(parts[k] || '')
  const out: string[] = []
  for (let i = 0; i < parts.length; i++) {
    const h = parts[i]!
    if (!isWord(i) || !/^fo[gk]/.test(h)) { out.push(h); continue }
    const exact = h === 'fog' || h === 'fok'
    if (!exact && FOG_REAL.test(h)) { out.push(h); continue }
    const r = exact ? '' : h.slice(3)
    if (/[0-9]/.test(r)) { out.push(h); continue }
    // jelöltek: a fej maradéka + 0…3 következő rövid szó (csak szóköz / kötőjel választhatja el őket)
    let best: { k: number; joined: string; rank: ReturnType<typeof rankToothWords> } | null = null
    let joined = r, words: string[] = []
    for (let k = 0; k <= 3; k++) {
      if (k > 0) {
        const sep = parts[i + 2 * k - 1], w = parts[i + 2 * k]
        if (sep === undefined || w === undefined || !/^[\s-]+$/.test(sep) || !SHORT_WORD.test(w) || /^fo[gk]$/.test(w)) break
        joined += w; words.push(w)
      }
      if (joined.length < 4 || joined.length > 18) continue
      const rank = rankToothWords(joined)
      if (rank[0] && rank[0].score >= FOG_SPLIT_MIN && (!best || rank[0].score > best.rank[0]!.score + 1e-9)) best = { k, joined, rank }
    }
    if (!best) { out.push(h); continue }
    const top = best.rank[0]!, second = best.rank[1]
    // a pontosan kimondott számnév („fog harminchat”, „fog harminc hatos”) nem igényel javítást – az értelmező így is érti
    if (exact && top.score === 1 && (best.joined === top.word || best.joined.replace(NUM_TAIL, '') === top.word)) { out.push(h); continue }
    const from = [h, ...parts.slice(i + 1, i + 2 * best.k + 1)].join('').replace(/\s+/g, ' ')
    if (second && second.score >= top.score - FOG_SPLIT_AMBIG && second.raw >= top.raw - FOG_SPLIT_AMBIG) {
      hits.push({ from, to: `fog ${top.n} / ${second.n}?`, unsure: true })
      out.push(h); continue
    }
    const to = `fog ${top.n}${top.tail ? '-' + top.tail : ''}`
    hits.push({ from, to })
    out.push(to)
    i += 2 * best.k
  }
  return { text: out.join(''), hits }
}

/* ---------- v2.8 2. pont: a kvadránst jelölő kifejezések torzult alakja („jobbvent”, „jogfemt” → „jobb fent”) ---------- */
const QUAD_WORDS: [string, string][] = [['jobbfent', 'jobb fent'], ['jobblent', 'jobb lent'], ['balfent', 'bal fent'], ['ballent', 'bal lent'], ['jobbfelso', 'jobb felso'], ['jobbalso', 'jobb also'], ['balfelso', 'bal felso'], ['balalso', 'bal also']]
/** a kvadráns-szó hasonlósági küszöbe: alacsonyabb, mert csak a pozíció (hatos, 6-os) előtt javít */
export const QUAD_MIN = 0.7
const POS_WORD = /^(?:egyes|kettes|harmas|negyes|otos|hatos|hetes|nyolcas)[a-z]{0,4}$/
const QUAD_OK = new Set(['jobb', 'bal', 'fent', 'lent', 'felso', 'also', 'felul', 'alul'])
/** hangzásbeli kulcs a kvadráns-szavakhoz: zöngésség-hasonulás az „f” előtt (jobbfent ~ jopfent ~ jokfemt), „v” ~ „f”, „mt” ~ „nt” */
const quadKey = (w: string) => phon(w).replace(/[bpgk]+(?=f)/g, 'b').replace(/v/g, 'f').replace(/mt/g, 'nt')
function nearestQuad(p: string): { to: string; score: number } | null {
  const k = quadKey(p)
  const r = QUAD_WORDS.map(([w, to]) => { const q = quadKey(w); return { to, score: 1 - lev(k, q) / Math.max(k.length, q.length) } }).sort((a, b) => b.score - a.score)
  if (!r[0] || r[0].score < QUAD_MIN || (r[1] && r[1].score >= r[0].score - FOG_SPLIT_AMBIG)) return null
  return r[0]
}
/** a torzult / egybeírt kvadráns-szó javítása, ha utána (vagy egybeírva) pozíció áll: „jobbvent hatos” → „jobb fent hatos”, „jokfemthatos” → „jobb fent hatos” */
export function fixQuadrantWords(text: string): { text: string; hits: BaseHit[] } {
  const hits: BaseHit[] = []
  const parts = text.match(/[a-z0-9]+|[^a-z0-9]+/g) || []
  const out = parts.map((w, i) => {
    if (!/^[a-z]{6,16}$/.test(w) || QUAD_OK.has(w) || POS_WORD.test(w)) return w
    // egybeírt pozíció: „jokfemthatos”
    for (let cut = 6; cut <= w.length - 4; cut++) {
      const rest = w.slice(cut)
      if (!POS_WORD.test(rest)) continue
      const q = nearestQuad(w.slice(0, cut))
      if (q) { const to = `${q.to} ${rest}`; hits.push({ from: w, to }); return to }
    }
    // külön álló pozíció: „jobbvent hatos”, „jobbfent 6-os”
    const sep = parts[i + 1] || '', nx = parts[i + 2] || ''
    if (/^\s+$/.test(sep) && (POS_WORD.test(nx) || /^[1-8]$/.test(nx))) {
      const q = nearestQuad(w)
      if (q) { hits.push({ from: w, to: q.to }); return q.to }
    }
    return w
  })
  return { text: out.join(''), hits }
}

/* ---------- B-030: „fok” → „fog” a fogszám után is („36 fok”), hőfok / fokozat jelentésnél nem ---------- */
const FOK_AFTER_RE = /(^|[^a-z0-9.,])((?:[1-4][1-8]|[5-8][1-5])(?:-[a-z]+)?)(\s+)fok(?![a-z0-9])/g
const HEAT_AFTER = /^\s*(?:laz|homerseklet|celsius|meleg|hideg|testho|homerseklete)/
const HEAT_BEFORE = /(?:laz|lazas|lazat|homerseklet|testho|celsius|homero)[a-z]*\s*[^.!?;]{0,12}$/
/** fogászati környezet: „fog” szó, kvadráns, művelet vagy felszín a közelben (a puszta „37 fok” hőfok is lehet) */
const DENT_CTX = /(?:^|[^a-z])(?:tej)?fog(?:at|on|nal|ra)?(?![a-z])|tome?s|tomtem|extrakc|kihuz|gyoker|kompozit|mezial|disztal|okkluz|(?:jobb|bal)\s+(?:felso|also|fent|lent)/
function fokAfterTooth(t: string, hits: BaseHit[]): string {
  return t.replace(FOK_AFTER_RE, (m, pre: string, num: string, sp: string, off: number, all: string) => {
    const after = all.slice(off + m.length), before = all.slice(Math.max(0, off - 30), off + pre.length)
    if (HEAT_AFTER.test(after) || HEAT_BEFORE.test(before)) return m
    // a képzős szám („36-os fok”) fogszám; a puszta szám („36 fok”) csak fogászati környezetben
    if (!/-/.test(num) && !DENT_CTX.test(all.slice(Math.max(0, off - 40), off + m.length + 40).replace(/fok(?![a-z])/g, ''))) return m
    hits.push({ from: `${num} fok`, to: `${num} fog` })
    return `${pre}${num}${sp}fog`
  })
}

/* ---------- B-034: a betűnevekkel kimondott felszín („emodét”, „em ó dé” → MOD) ---------- */
const LETTER_NAMES: [string, string][] = [['em', 'm'], ['de', 'd'], ['ve', 'v'], ['be', 'b'], ['el', 'l'], ['o', 'o'], ['i', 'i']]
/** a betűnevek sorozatának betűi („emodet” → mod); nem betűnév-sorozat → null */
/** B-036: az ismétlődő betűk összevonása illesztés előtt („emmódét” → „emodét”, „óó” → „ó”) – nem alakonként felsorolva */
export const collapseRepeats = (s: string) => s.replace(/([a-z])\1+/g, '$1')
export function spelledLetters(s0: string): string | null {
  const s = collapseRepeats(s0)
  const go = (rest: string, acc: string): string | null => {
    if (!rest) return acc
    if (rest === 't' && acc && /[odvbi]$/.test(acc)) return acc // tárgyrag: „emodét”
    for (const [name, l] of LETTER_NAMES) if (rest.startsWith(name)) { const r = go(rest.slice(name.length), acc + l); if (r) return r }
    return null
  }
  const r = go(s, '')
  // csak érvényes felszín-betűk, ismétlés nélkül, legalább két betű; a rágófelszín (O) és a meziális / disztális (M / D) együtt – így a köznapi szavak („ide”, „emel”, „elő”) kimaradnak
  if (!r || r.length < 2 || r.length > 5 || new Set(r).size !== r.length || !r.includes('o') || !/[md]/.test(r)) return null
  return r
}
const NAME_TOKEN_RE = /^(?:em|o|de|ve|be|el|i|det|ot)$/
const NAME_TOKEN = { test: (w: string) => NAME_TOKEN_RE.test(collapseRepeats(w)) }
const SURF_CTX = /(?:^|[^a-z])(?:fog|tejfog|tom|kompozit|felszin|tizen|huszon|harminc|negyven|otven|hatvan|hetven|nyolcvan|[1-8][1-8](?![0-9]))/
/** a betűnevekkel mondott felszín felszínkóddá alakítása – csak fogszám vagy tömés közelében */
export function fixSpelledSurfaces(text: string): { text: string; hits: BaseHit[] } {
  const hits: BaseHit[] = []
  const parts = text.match(/[a-z0-9]+|[^a-z0-9]+/g) || []
  const near = (k: number) => { const pre = parts.slice(Math.max(0, k - 8), k).join(''), post = parts.slice(k + 1, k + 9).join(''); return SURF_CTX.test(pre.slice(-60)) || SURF_CTX.test(post.slice(0, 60)) }
  for (let i = 0; i < parts.length; i++) {
    const w = parts[i]!
    if (!/^[a-z]+$/.test(w)) continue
    // külön írt betűnevek: „em o de”, „em ó dét”
    if (NAME_TOKEN.test(w)) {
      let j = i, joined = w
      while (/^\s+$/.test(parts[j + 1] || '') && NAME_TOKEN.test(parts[j + 2] || '')) { j += 2; joined += parts[j] }
      if (j > i) {
        const l = spelledLetters(joined)
        if (l && near(i)) { hits.push({ from: parts.slice(i, j + 1).join(''), to: l }); parts.splice(i, j - i + 1, l); continue }
      }
    }
    // egybeírt: „emodet”, „emode”, „emo”, „ode”
    if (w.length >= 3) {
      const l = spelledLetters(w)
      if (l && near(i)) { hits.push({ from: w, to: l }); parts[i] = l }
    }
  }
  return { text: parts.join(''), hits }
}
/** B-041: az egybeírt anyag + művelet összetétel („kompozittömés”, „üvegionomertömés”) szétválasztása – csak ismert tömőanyag-előtaggal (a „gyökértömés” stb. marad) */
const MAT_PREFIX = ['kompozit', 'uvegionomer', 'glasszionomer', 'glassionomer', 'ionomer', 'amalgam', 'kompomer', 'ideiglenes', 'vegleges', 'esztetikus', 'feltolto', 'fenyre']
const MAT_COMPOUND_RE = new RegExp(`(?<![a-z0-9])(${MAT_PREFIX.join('|')})(tom(?:es|esek|est|eset|esre|eshez|esnel|esbol|esen|ese|esei|tem|tuk|tunk|tek|ott|ni|unk|juk)?)(?![a-z0-9])`, 'g')
export function splitMaterialCompounds(text: string): { text: string; hits: BaseHit[] } {
  const hits: BaseHit[] = []
  const t = text.replace(MAT_COMPOUND_RE, (m: string, a: string, b: string) => { if (b === 'tom') return m; const to = `${a} ${b}`; hits.push({ from: m, to }); return to })
  return { text: t, hits }
}
/** az alapszótár szabályainak alkalmazása a (kisbetűs, ékezet nélküli) szövegen; visszaadja a változásokat is */
export function applyBase(text: string): { text: string; hits: BaseHit[] } {
  const hits: BaseHit[] = []
  // B-041: egybeírt „kompozittömés” → „kompozit tömés” (a felismerőtől független; a Whisper gyakran egybeírja)
  const mc = splitMaterialCompounds(text); hits.push(...mc.hits); text = mc.text
  // v2.7 2. pont (B-027): szóhatár-javítás az értelmezés előtt
  const sp = splitFogNumber(text); hits.push(...sp.hits.filter(h => !h.unsure))
  // v2.8 2. pont: a kvadráns-szavak torzult alakja („jobbvent hatos” → „jobb fent hatos”)
  const qd = fixQuadrantWords(sp.text); hits.push(...qd.hits)
  // B-034: a betűnevekkel kimondott felszín („emodét” → mod)
  const ss = fixSpelledSurfaces(qd.text); hits.push(...ss.hits)
  // v2.19b 9. pont 4.: a számnév végén sziszegő torzítás („hatosz” → „hatos”)
  const fz = fixSibilant(ss.text); if (fz !== ss.text) hits.push({ from: 'sz', to: 's' })
  let t = ' ' + fuseTeeth(fz) + ' '
  // v2.6 10. pont (SZ-132): a böngésző felismerője a „fog”-ot fogszám előtt „fok”-nak hallja; csak fogszám (számjegy vagy számnév, pozíciónév) előtt javít
  t = t.replace(FOK_RE, (_m, pre: string, sp: string) => { hits.push({ from: 'fok', to: 'fog' }); return pre + 'fog' + sp })
  // B-030: a fogszám UTÁN álló „fok” is („36 fok”, „36-os fok”), a hőfok jelentés („36 fok láz”) kivételével
  t = fokAfterTooth(t, hits)
  const c = compile()
  t = t.replace(c.re, m => { const k = m.replace(/\s+/g, ' ').trim(), to = c.map.get(k); if (to === undefined) return m; hits.push({ from: k, to }); return to })
  return { text: t.trim(), hits }
}

/** a szótár összes „elhangzó alakja” (normalizált) – az ismert kifejezések halmazához */
export function baseWords(feeNames: string[] = DEFAULT_FEES, coverage: string[] = []): { word: string; label: string; cat: string }[] {
  const out: { word: string; label: string; cat: string }[] = []
  // v2.26a 6. pont 3b: az új sorok közül csak a díjlistán / lefedettségi listán is szereplő NEAK-sor ad diktálási kulcsszót; a BNO-sorok nem (3c: külön felismerő)
  const kw = dictNeakRows(feeNames, coverage)
  BASE_ROWS.filter(r => !isV06New(r) || kw.has(r.id)).forEach(r => r.forms.forEach(f => {
    if (/[\[\]]/.test(f)) return
    norm(f).split(/[^a-z0-9]+/).filter(w => w.length >= 5).forEach(w => out.push({ word: w, label: f, cat: r.cat }))
  }))
  return out
}
export const FILLER_FORMS = new Set(BASE_ROWS.filter(r => r.cat === 'Töltelékszó').flatMap(r => r.forms.map(norm)))

/** a szótár sora átírást végez-e (az értelmezőben ismert alakra képezi), vagy csak „ismert kifejezés” (a demó katalógusában nincs hozzá tétel) */
export function rowActive(r: BaseRow): boolean {
  const m = new Map(baseRules())
  return r.forms.some(f => m.has(norm(f).replace(/-/g, ' ').replace(/\s+/g, ' ').trim())) || ['x1', 'x2', 'x3', 'x4', 'x5', 'x6', 'x7', 'x8'].includes(r.code) || r.cat === 'Töltelékszó' || r.cat === 'Mennyiség' || r.cat === 'Javaslat-jelző' || r.id === 'SZ-005' || r.id === 'SZ-132' || /^SZ-00[1-4]$/.test(r.id)
}

/** v2.26a 6. pont 3c: a fogállapot-sorhoz (SZ-038, -039, -040, -045, -050, -054) rendelt BNO-kód(ok) – az állapot kódja (CANON) szerint */
export function statusBno(status: string): string[] {
  // az állapot azonosítója a fogállapot-szótárban eltérhet a szótár kanonikus alakjától (pl. „retinalt” ↔ „retinealt”): a tő egyezik
  const r = BASE_ROWS.find(x => x.cat === 'Fogállapot' && x.bno && (CANON[x.code] === status || (CANON[x.code] || '').slice(0, 5) === status.slice(0, 5)))
  return codeList(r?.bno)
}
/** BNO-kód → hivatalos név (a BNO-sorokból) */
export function bnoName(code: string): string { return BASE_ROWS.find(r => isBnoRow(r) && r.bno === code)?.official || '' }
export const BNO_ROWS = () => BASE_ROWS.filter(isBnoRow)
