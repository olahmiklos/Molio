// Demó v2.10 – gyűjtő v2.10 2. pont: a diktálási lefedettségi lista (LF-001–LF-028) a Diktálás-labor tesztkészletébe (szöveges, „hang nélkül” tételek)
// és a lefedettség-összesítő (✓ / részben / ✗ / téves darabszám és arány, kategóriánként és fejlesztési körönként). Tiszta, tesztelhető függvények.
// Forrás: Molio_diktalasi_lefedettseg (Google Sheets: Összesítő + Lefedettség lap); a „jelenlegi eredmény” oszlop a v2.9 (a60e217) állapota.
// v2.11a (gyűjtő v2.11 2. pont): a v2.10 helyőrző azonosítói a végleges kezeléstípus- / anyag- / állapot-azonosítókra cserélve
// (pl. panoramarontgen → opg, uvegionomer → gic, korona-rogzites → cementezes); LF-010: a fluoridlakk fluoridálás is (2. pont (d)); LF-027 a (e) körbe került.
import type { Item, StatusDef, TreatmentType } from './types'
import type { SetFacts, SetItem } from './labSet'
import { analyze, analyzeItems, analyzeStatus } from './parser'
import { preprocess } from './dict/pipeline'
import type { Vocab } from './dict/vocab'
import { contentFilter } from './v26'
import { freeStatements, type FreeCat } from './v210'
import { rangePairKey, treatStatus } from './v211'
import { anesthFacts, diagnoses, eventSentences, extraKinds, infoFacts } from './v211b'

/** a lefedettség értékelésének kategóriái (a labor fogászati adat-kategóriáinál bővebb: elvégzett ↔ javasolt, diagnózis, összefoglaló / jegyzet) */
export const LF_CATS = ['fogszám', 'felszín', 'elvégzett', 'javaslat', 'anyag', 'mennyiség', 'állapot', 'diagnózis', 'összefoglaló'] as const
export type LfCat = typeof LF_CATS[number]
export type LfFacts = Partial<Record<LfCat, string[]>>
export type LfVerdict = '✓' | 'részben' | '✗' | 'téves'
export const LF_VERDICTS: LfVerdict[] = ['✓', 'részben', '✗', 'téves']
export interface LfRow { id: string; cat: string; text: string; expect: string; target: string; baseline: LfVerdict; baselineNote: string; round: string; facts: LfFacts }
/** a tesztkészlet-tételhez csatolt lefedettségi adatok */
export interface LfMeta { id: string; cat: string; expect: string; target: string; round: string; baseline: LfVerdict; facts: LfFacts }

const R = (id: string, cat: string, text: string, expect: string, target: string, baseline: LfVerdict, baselineNote: string, round: string, facts: LfFacts): LfRow => ({ id, cat, text, expect, target, baseline, baselineNote, round, facts })
/** a 28 példamondat (azonosító | kategória | példamondat | elvárt eredmény | hová kerül | jelenlegi eredmény a v2.9-ben | fejlesztési kör) + elvárt adatok */
export const LF_ROWS: LfRow[] = [
  R('LF-001', 'Művelet (kezeléstípussal)', 'Fog harminchat, extrakció.', '36: foghúzás', 'kezelési tétel', '✓', '', '–', { fogszám: ['36'], elvégzett: ['36:huzas'] }),
  R('LF-002', 'Fogszám (kvadránssal)', 'Jobb alsó hatos, gyökérkezelés.', '46: gyökérkezelés', 'kezelési tétel', '✓', '', '–', { fogszám: ['46'], elvégzett: ['46:gyoker'] }),
  R('LF-003', 'Állapot kezelés közben', 'Tejfog hetvenöt, szuvas, tömés.', '75: állapot szuvas; 75: tömés', 'fogállapot + kezelési tétel', 'részben', '75: tömés; a szuvas nem jön ki', '(b)', { fogszám: ['75'], állapot: ['75:szuvas'], elvégzett: ['75:tomes'] }),
  R('LF-004', 'Felszín, anyag, mennyiség', 'Huszonhatos, okkluzális kompozit tömés, két kompozit.', '26 O: tömés; kompozit 2', 'kezelési tétel + anyag', '✓', '', '–', { fogszám: ['26'], felszín: ['26O'], elvégzett: ['26:tomes'], anyag: ['komp'], mennyiség: ['komp=2'] }),
  R('LF-005', 'Anyagváltozat', 'Fog tizenegy, üvegionomer tömés.', '11: tömés, anyag üvegionomer', 'kezelési tétel + anyag', 'részben', 'anyag nélkül', '(d)', { fogszám: ['11'], elvégzett: ['11:tomes'], anyag: ['gic'] }),
  R('LF-006', 'Művelet (kezeléstípus nélkül)', 'Fog harminchat, ideiglenes tömés.', '36: ideiglenes tömés', 'kezelési tétel', 'részben', '36; anyag ideiglenes tömőanyag 1; tétel nincs', '(a)', { fogszám: ['36'], elvégzett: ['36:ideigtomes'] }),
  R('LF-007', 'Művelet (kezeléstípus nélkül)', 'Két ampulla érzéstelenítő, vezetéses érzéstelenítés.', 'vezetéses érzéstelenítés; érzéstelenítő 2', 'kezelési tétel + anyag', 'részben', 'anyag érzéstelenítő 2, tű 1; tétel nincs', '(a)', { elvégzett: ['vezeteses'], anyag: ['amp'], mennyiség: ['amp=2'] }),
  R('LF-008', 'Művelet (kezeléstípus nélkül)', 'Fog harminchat, intraorális röntgen.', '36: intraorális röntgenfelvétel', 'kezelési tétel', 'részben', 'csak 36', '(a)', { fogszám: ['36'], elvégzett: ['36:rtg'] }),
  R('LF-009', 'Művelet (kezeléstípus nélkül)', 'Panorámaröntgen készült.', 'panorámaröntgen (fogtól független)', 'kezelési tétel', '✗', '', '(a)', { elvégzett: ['opg'] }),
  R('LF-010', 'Művelet + anyag', 'Fogkő-eltávolítás, polírozás, fluoridlakk.', 'fogkő-eltávolítás és polírozás; fluoridálás, anyag fluoridlakk', 'kezelési tétel + anyag', 'részben', 'fluoridlakk nem jön ki', '(d)', { elvégzett: ['fogko', 'fluoridalas'], anyag: ['fluorlakk'] }),
  R('LF-011', 'Művelet (kezeléstípus nélkül)', 'Fog tizennégy, lenyomatvétel.', '14: lenyomatvétel', 'kezelési tétel + anyag', 'részben', '14; lenyomatanyag 1; tétel nincs', '(a)', { fogszám: ['14'], elvégzett: ['14:lenyomat'] }),
  R('LF-012', 'Művelet (kezeléstípus nélkül)', 'Fog negyvenhat, varratszedés.', '46: varratszedés', 'kezelési tétel', 'részben', 'csak 46', '(a)', { fogszám: ['46'], elvégzett: ['46:varratszedes'] }),
  R('LF-013', 'Művelet (kezeléstípus nélkül)', 'Fog harminchat, sebvarrás.', '36: sebvarrás', 'kezelési tétel + anyag', 'részben', 'csak 36', '(a)', { fogszám: ['36'], elvégzett: ['36:varras'] }),
  R('LF-014', 'Művelet (kezeléstípus nélkül)', 'Konzultáció.', 'konzultáció (fogtól független)', 'kezelési tétel', '✗', '', '(a)', { elvégzett: ['konzultacio'] }),
  R('LF-015', 'Korona / híd', 'Fog tizenhat, korona rögzítése.', '16: korona rögzítése (cementezés)', 'kezelési tétel + anyag', 'téves', '16: koronaelőkészítés és lenyomatvétel', '(a)', { fogszám: ['16'], elvégzett: ['16:cementezes'] }),
  R('LF-016', 'Állapot kezelés közben', 'Fog huszonegy, törött.', '21: állapot törött / repedt', 'fogállapot', 'részben', 'csak 21', '(b)', { fogszám: ['21'], állapot: ['21:torott'] }),
  R('LF-017', 'Állapot kezelés közben', 'Fog harmincegy, mozgatható.', '31: állapot mozgatható', 'fogállapot', 'részben', 'csak 31', '(b)', { fogszám: ['31'], állapot: ['31:mozgathato'] }),
  R('LF-018', 'Állapot kezelés közben', 'Fog harmincnyolc, retineált.', '38: állapot retineált', 'fogállapot', 'részben', 'csak 38', '(b)', { fogszám: ['38'], állapot: ['38:retinalt'] }),
  R('LF-019', 'Diagnózis', 'Fog harminchat, pulpitisz.', '36: diagnózis pulpitis', 'diagnózis, összefoglaló', 'részben', 'csak 36', 'később', { fogszám: ['36'], diagnózis: ['36:pulpitis'] }),
  R('LF-020', 'Diagnózis', 'Fog harminchat, periapikális elváltozás.', '36: diagnózis periapikális elváltozás', 'diagnózis, összefoglaló', 'részben', 'csak 36', 'később', { fogszám: ['36'], diagnózis: ['36:periapikalis-elvaltozas'] }),
  R('LF-021', 'Parodontológia', 'Fog harminchat, tasakmélység öt milliméter, vérzés.', '36: tasakmélység 5 mm, vérzés', 'parodontális státusz', 'részben', 'csak 36', 'később', { fogszám: ['36'], állapot: ['36:tasakmelyseg-5mm', '36:verzes'] }),
  R('LF-022', 'Fogszín', 'Fogszín A2.', 'fogszín A2', 'kezelési tétel adata, jegyzet', '✗', 'a tartalmi szűrő el is dobja', 'összefoglaló (3. pont)', { összefoglaló: ['egyéb'] }),
  R('LF-023', 'Panasz', 'A páciens hideg-meleg érzékenységre panaszkodik.', 'panasz: hideg-meleg érzékenység', 'jegyzet, összefoglaló', '✓', 'panaszként, összefoglaló „Panasz” sor', 'összefoglaló', { összefoglaló: ['panasz'] }),
  R('LF-024', 'Gyógyszer / utasítás', 'Ibuprofent javasoltam, napi háromszor.', 'gyógyszer-javaslat: ibuprofen, napi 3×', 'jegyzet, összefoglaló, betegtájékoztató', '✗', 'tanácsként nem ismeri fel', 'összefoglaló (3. pont)', { összefoglaló: ['tanács'] }),
  R('LF-025', 'Következő teendő', 'Két hét múlva kontroll.', 'következő teendő: kontroll 14 nap múlva (nem elvégzett)', 'emlékeztető / időpont-javaslat', 'téves', 'elvégzett kontrollként rögzül', '(c)', { javaslat: ['kontroll'] }),
  R('LF-026', 'Javasolt kezelés határidővel', 'A 26-os gyökérkezelése szükséges két héten belül.', 'javaslat: 26 gyökérkezelés, 14 napon belül', 'javasolt kezelés', '✓', '', '–', { fogszám: ['26'], javaslat: ['26:gyoker'] }),
  R('LF-027', 'Korona / híd, fogtartomány', 'Híd tizennégytől tizenhatig.', 'híd 14–16 (pillér 14 és 16, hídtag 15)', 'kezelési tétel, fogállapot', '✗', '', '(e)', { fogszám: ['14', '15', '16'], elvégzett: ['14-16:hid'], állapot: ['15:hidtag'] }),
  R('LF-028', 'Lefolyás / megjegyzés', 'A páciens jól tűrte a beavatkozást.', 'megjegyzés: jól tűrte', 'jegyzet, összefoglaló', '✗', 'a tartalmi szűrő el is dobja', 'összefoglaló (3. pont)', { összefoglaló: ['lefolyás'] }),
  // v2.11b (gyűjtő v2.11 11. pont 7.): új példamondatok – érzéstelenítés részletei, diagnózis, szövődmény, tájékoztatás; „jelenlegi eredmény” = a v2.11a (ea69090) állapota
  R('LF-029', 'Érzéstelenítés', 'Vezetéses érzéstelenítés a negyvenhatoshoz, két ampulla artikain.', 'vezetéses érzéstelenítés (46), artikain 2 ampulla', 'kezelési tétel + anyag, összefoglaló', 'részben', 'tétel és anyag igen; a részletek nem kerülnek az összefoglalóba', 'v2.11b (11. pont)', { fogszám: ['46'], elvégzett: ['vezeteses'], anyag: ['amp'], mennyiség: ['amp=2'], összefoglaló: ['érzéstelenítés'] }),
  R('LF-030', 'Érzéstelenítés', 'Infiltrációs érzéstelenítés a huszonegyes fognál, egy ampulla artikain.', 'infiltrációs érzéstelenítés (21), artikain 1 ampulla', 'anyag, összefoglaló', 'részben', 'anyag igen; a részletek nem kerülnek az összefoglalóba', 'v2.11b (11. pont)', { fogszám: ['21'], anyag: ['amp'], mennyiség: ['amp=1'], összefoglaló: ['érzéstelenítés'] }),
  R('LF-031', 'Diagnózis', 'Fog harminchét, mély szuvasodás.', '37: diagnózis mély szuvasodás (állapot: szuvas)', 'diagnózis, fogállapot, összefoglaló', 'részben', '37: szuvas; diagnózis nincs', 'v2.11b (11. pont)', { fogszám: ['37'], állapot: ['37:szuvas'], diagnózis: ['37:szuvasodas-mely'] }),
  R('LF-032', 'Szövődmény', 'Foghúzás közben letört a gyökércsúcs.', 'foghúzás; megjegyzés (rendkívüli esemény): letört a gyökércsúcs', 'kezelési tétel, összefoglaló', 'részben', 'foghúzás; a szövődmény nem jelölt', 'v2.11b (11. pont)', { elvégzett: ['huzas'], összefoglaló: ['szövődmény'] }),
  R('LF-033', 'Szövődmény', 'A páciens rosszul lett, erősen vérzett.', 'megjegyzés (rendkívüli esemény): rosszul lett, erősen vérzett', 'összefoglaló', '✗', 'csak lefolyásként, szövődményként nem jelölt', 'v2.11b (11. pont)', { összefoglaló: ['szövődmény'] }),
  R('LF-034', 'Tájékoztatás', 'Tájékoztattam a kockázatokról, a páciens beleegyezett.', 'tájékoztatás: a kockázatokról, beleegyezett', 'összefoglaló (Tájékoztatás sor)', '✗', 'a tartalmi szűrő eldobja', 'v2.11b (11. pont)', { összefoglaló: ['tájékoztatás'] }),
]
export const LF_TAG = 'lefedettség'
const FREE_TAG: Record<FreeCat, string> = { tanacs: 'tanács', lefolyas: 'lefolyás', egyeb: 'egyéb' }

/** az LF-tétel elvárt adatai a labor fogászati adat-kategóriáiban (fogászati adat %) – a diagnózis és az összefoglaló csak a lefedettségben számít */
export function lfSetFacts(f: LfFacts): SetFacts {
  const typeOf = (x: string) => x.split(':').pop()!
  return {
    fogszám: [...(f.fogszám || [])], felszín: [...(f.felszín || [])],
    művelet: [...new Set([...(f.elvégzett || []), ...(f.javaslat || [])].map(typeOf))],
    anyag: [...(f.anyag || [])], mennyiség: [...(f.mennyiség || [])],
    állapot: (f.állapot || []).map(x => x.replace(':', ': ')),
  }
}
const lfTag = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').slice(0, 30)
/** a lefedettségi mondatok (v2.11b: 34) szöveges tesztkészlet-tételként (hang nélkül; címkék: hang nélkül, lefedettség, LF-azonosító, kategória, fejlesztési kör) */
export function lfItems(version: string, now = new Date().toISOString()): SetItem[] {
  return LF_ROWS.map(r => ({
    id: r.id.toLowerCase(), createdAt: now, ref: r.text, kind: 'sajat' as const, secNo: null, expected: lfSetFacts(r.facts),
    tags: [...new Set(['hang nélkül', LF_TAG, r.id.toLowerCase(), lfTag('kat: ' + r.cat), lfTag('kör: ' + r.round)])],
    quality: { level: '–', speechRatio: 0, peak: 0, seconds: 0, speechDb: null, noiseDb: null },
    whisper: r.text, browser: '', hasAudio: false, device: '', version,
    lf: { id: r.id, cat: r.cat, expect: r.expect, target: r.target, round: r.round, baseline: r.baseline, facts: r.facts },
  }))
}
/** egyszeri, idempotens betöltés: a már bent lévő (azonos azonosítójú) tétel nem duplikálódik és nem íródik felül; a meglévő készlet változatlan */
export function mergeLf(cur: SetItem[], add: SetItem[]): { list: SetItem[]; added: number; skipped: number } {
  const have = new Set(cur.map(x => x.id))
  const nw = add.filter(x => !have.has(x.id))
  return { list: [...cur, ...nw], added: nw.length, skipped: add.length - nw.length }
}

/* ---------- a kinyert adatok a lefedettség kategóriáiban ---------- */
export interface LfCtx { items: Item[]; types: TreatmentType[]; vocab?: Vocab; statusDict: StatusDef[] }
const pairKey = rangePairKey
export function lfFacts(text: string, c: LfCtx): LfFacts {
  const st = { items: c.items, types: c.types }
  const t = preprocess(text, { vocab: c.vocab, contentFilter: false }).text
  const r = analyze(t, st)
  const ip = analyzeItems(t, st)
  // v2.11 2. pont (b): a kezelési diktálás fogállapotai (leletszó a mondat előző fogára, a híd köztes tagja)
  const stat = treatStatus(t, c.statusDict, st)
  const hasFacts = (s: string) => {
    const u = preprocess(s, { vocab: c.vocab, contentFilter: false }).text
    const a = analyze(u, st)
    return !!(a.teeth.length || a.types.length || Object.keys(a.qty).length || (a.typeMat || []).length || Object.keys(analyzeStatus(u, c.statusDict, 'permanent', { explicitOnly: true }).teeth).length || analyzeItems(u, st).suggested.length)
  }
  const cf = contentFilter(text)
  // v2.11b 11. pont: a tájékoztatás és a diagnózis saját szakaszba kerül (a kezelés összefoglalójával azonosan)
  const free = freeStatements(cf.kept.filter(k => !extraKinds(k).some(x => x === 'info' || x === 'diag')), { hasFacts, complaints: cf.complaints, advice: cf.advice })
  // v2.11b 11. pont: diagnózis fogszámmal, érzéstelenítés részletei, szövődmény, tájékoztatás (a tartalmi szűrőn átment mondatokból)
  const teethOf = (s: string) => analyze(preprocess(s, { vocab: c.vocab, contentFilter: false }).text, st).teeth
  const keptText = cf.kept.join(' ')
  const extra = [...(anesthFacts(keptText, teethOf).length ? ['érzéstelenítés'] : []), ...(eventSentences(keptText).length ? ['szövődmény'] : []), ...(infoFacts(keptText).length ? ['tájékoztatás'] : [])]
  return {
    fogszám: [...r.teeth].map(String),
    felszín: Object.entries(r.surfaces).flatMap(([n, s]) => [...s].map(x => `${n}${x}`)),
    elvégzett: [...new Set(ip.done.map(pairKey))],
    javaslat: [...new Set(ip.suggested.map(pairKey))],
    anyag: [...Object.keys(r.qty), ...(r.typeMat || []).filter(id => r.qty[id] === undefined)],
    mennyiség: Object.entries(r.qty).map(([k, v]) => `${k}=${v}`),
    állapot: Object.entries(stat).flatMap(([n, l]) => l.map(code => `${n}:${code}`)),
    diagnózis: [...new Set(diagnoses(keptText, teethOf).map(d => (d.tooth ? `${d.tooth}:${d.code}` : d.code)))],
    összefoglaló: [...new Set([...(cf.complaints.length ? ['panasz'] : []), ...free.map(f => FREE_TAG[f.cat]), ...extra])],
  }
}
/** a téves eredményt jelző kategóriák: ha ezekben olyan adat jön ki, ami nincs az elvártak között (pl. elvégzettként rögzül a következő teendő) */
const WRONG_CATS: LfCat[] = ['elvégzett', 'javaslat', 'állapot', 'diagnózis']
/** ✓: minden elvárt adat megvan; részben: egy része; ✗: semmi; téves: olyan kezelési / állapot / javaslat adat jött ki, ami nincs az elvártak között */
export function lfVerdict(expected: LfFacts, got: LfFacts): { verdict: LfVerdict; found: number; total: number; missing: string[]; wrong: string[] } {
  const exp = LF_CATS.flatMap(c => (expected[c] || []).map(v => `${c}:${v}`))
  const g = new Set(LF_CATS.flatMap(c => (got[c] || []).map(v => `${c}:${v}`)))
  const missing = exp.filter(x => !g.has(x))
  const wrong = WRONG_CATS.flatMap(c => (got[c] || []).filter(v => !(expected[c] || []).includes(v)).map(v => `${c}:${v}`))
  const found = exp.length - missing.length
  const verdict: LfVerdict = wrong.length ? 'téves' : !missing.length ? '✓' : found ? 'részben' : '✗'
  return { verdict, found, total: exp.length, missing, wrong }
}

/* ---------- lefedettség-összesítő ---------- */
export interface Counts { n: number; '✓': number; 'részben': number; '✗': number; 'téves': number }
const zero = (): Counts => ({ n: 0, '✓': 0, 'részben': 0, '✗': 0, 'téves': 0 })
export interface Coverage { all: Counts; byCat: [string, Counts][]; byRound: [string, Counts][] }
export function coverage(rows: { cat: string; round: string; verdict: LfVerdict }[]): Coverage {
  const all = zero(), cat = new Map<string, Counts>(), round = new Map<string, Counts>()
  for (const r of rows) {
    for (const c of [all, cat.get(r.cat) || cat.set(r.cat, zero()).get(r.cat)!, round.get(r.round) || round.set(r.round, zero()).get(r.round)!]) { c.n++; c[r.verdict]++ }
  }
  return { all, byCat: [...cat.entries()], byRound: [...round.entries()] }
}
export const pctOf = (x: number, n: number) => (n ? Math.round(x / n * 100) : 0)
/** „8 / 28 teljesen felismerve (29%)” */
export const coverageHeadline = (c: Counts) => `${c['✓']} / ${c.n} teljesen felismerve (${pctOf(c['✓'], c.n)}%)`
/** a lista „jelenlegi eredmény” oszlopának frissítéséhez: tabulátorral tagolt sorok (LF-azonosító, eredmény, hiányzó, téves) */
export function coverageTsv(rows: { id: string; verdict: LfVerdict; missing: string[]; wrong: string[] }[]): string {
  return ['azonosító\tjelenlegi eredmény\thiányzó\ttéves', ...rows.map(r => `${r.id}\t${r.verdict}\t${r.missing.join(', ')}\t${r.wrong.join(', ')}`)].join('\n')
}
