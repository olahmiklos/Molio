// Spec v2.6 – tiszta függvények (tesztelhetők):
// 1/2. pont: választás a két felismerő között a megértett fogászati adat alapján;
// 3. pont: szavankénti összefésülés (B) és többszöri futtatás többségi eredménye (C) – a laborban mérhető;
// 4. pont: tartalmi szűrés (csak a rendeléshez kapcsolódó szakaszok; panasz és tanács megmarad);
// 6. pont: el nem hangzott csomag-anyag felajánlása;
// 8. pont: kötött szerkezetű kezelési összefoglaló és az eltérések (szabályalapú) felismerése;
// 9. pont: bizonytalan szavak – csak a fogászati adatban eltérő vagy ismeretlen szó.
import { norm } from './dates'
import { applyBase, baseRules, baseWords } from './dict/base'
import { canonTokens, sameWord, whisperVerdict, type WhisperVerdict } from './dict/quality'

/* ---------- közös: fogászati szavak ---------- */
const SURF = new Set(['mezialis', 'mesialis', 'disztalis', 'distalis', 'okkluzalis', 'occlusalis', 'incizalis', 'incisalis', 'vesztibularis', 'bukkalis', 'buccalis', 'labialis', 'lingualis', 'palatinalis', 'mo', 'mod', 'do', 'mid', 'nyaki'])
const CORE = ['fog', 'fogon', 'fogat', 'tejfog', 'jobb', 'bal', 'felso', 'also', 'fent', 'lent', 'tomes', 'tomtem', 'tomott', 'kompozit', 'extrakcio', 'gyokerkezeles', 'kontroll', 'fogko', 'fogkoeltavolitas', 'polirozas', 'polirpaszta', 'ampulla', 'injekcio', 'szuri', 'erzestelenites', 'tampon', 'gez', 'gezlap', 'korona', 'hid', 'implantatum', 'szuvas', 'hianyzik', 'varrat', 'lenyomat', 'bond', 'savazo', 'guttapercha', 'kofferdam', 'trepanalas', 'preparalas', 'szalszedes', 'ml', 'db', 'adag', 'darab']
let known: Set<string> | null = null
/** a program által ismert fogászati szavak (alapszótár, kanonikus alakok, felszínek) */
export function dentalWords(): Set<string> {
  if (known) return known
  const s = new Set<string>(CORE)
  SURF.forEach(w => s.add(w))
  baseRules().forEach(([a, b]) => { a.split(' ').forEach(w => w.length >= 3 && s.add(w)); b.split(' ').forEach(w => w.length >= 3 && s.add(w)) })
  baseWords().forEach(b => s.add(b.word))
  known = s
  return s
}
const isTooth = (k: string) => /^([1-4][1-8]|[5-8][1-5])$/.test(k)
const isDentalWord = (k: string, extra?: (w: string) => boolean) => {
  if (k.length < 2) return false
  const D = dentalWords()
  if (D.has(k)) return true
  if (k.length >= 5) for (const w of D) if (w.length >= 5 && (k.startsWith(w.slice(0, Math.max(5, w.length - 2))))) return true
  return !!extra?.(k)
}

/** hány fogászati adatot ért meg a program a szövegből (fogszám, felszín, művelet, anyag, mennyiség), és hány szó ismeretlen benne */
export function dentalScore(text: string, extra?: (w: string) => boolean): { hits: number; unknown: number; score: number } {
  const t = applyBase(norm(text)).text
  const toks = canonTokens(t)
  let hits = 0, unknown = 0
  toks.forEach((k, i) => {
    if (isTooth(k)) { hits++; return }
    if (/^\d+(\.\d+)?$/.test(k)) { if (isDentalWord(toks[i + 1] || '', extra) || isDentalWord(toks[i - 1] || '', extra)) hits++; return }
    if (SURF.has(k) || isDentalWord(k, extra)) { hits++; return }
    if (k.length >= 5) unknown++
  })
  return { hits, unknown, score: hits - unknown * 0.5 }
}

/* ---------- 1. pont 2. alpont: okosabb választás a két felismerő között ---------- */
export interface Pick { use: 'whisper' | 'browser'; reason: string; w: number; b: number }
/** ha mindkét szöveg megvan: az, amelyikből több fogászati adatot ért meg a program (kevesebb ismeretlen szóval); egyenlőségnél a Whisper */
export function pickText(whisper: string, browser: string, extra?: (w: string) => boolean): Pick {
  const w = dentalScore(whisper, extra), b = dentalScore(browser, extra)
  if (!browser.trim()) return { use: 'whisper', reason: 'a böngésző szövege nem áll rendelkezésre', w: w.score, b: 0 }
  if (!whisper.trim()) return { use: 'browser', reason: 'a Whisper szövege üres', w: 0, b: b.score }
  if (b.score > w.score) return { use: 'browser', reason: `a böngésző szövegéből több fogászati adat érthető (${b.hits} – ${w.hits}; ismeretlen szó: ${b.unknown} – ${w.unknown})`, w: w.score, b: b.score }
  return { use: 'whisper', reason: `a Whisper szövege ${w.score === b.score ? 'ugyanannyi' : 'több'} fogászati adatot ad (${w.hits} – ${b.hits})`, w: w.score, b: b.score }
}

/* ---------- 3. pont: összefésülés (B) és többszöri futtatás (C) ---------- */
const key = (w: string) => canonTokens(w).join(' ')
/** B: a két szöveg szavanként egymás mellé illesztve (LCS); ahol eltérnek, az a rész marad, amelyből több fogászati adat érthető, különben a Whisperé */
export function mergeWords(whisper: string, browser: string, extra?: (w: string) => boolean): string {
  return mergeWordsInfo(whisper, browser, extra).text
}
/** B, részletesen: az összefésült szöveg és hogy hány szó jött a böngésző szövegéből (a „választás oka” mezőhöz, v2.7 1. pont) */
export function mergeWordsInfo(whisper: string, browser: string, extra?: (w: string) => boolean): { text: string; fromBrowser: number } {
  const W = whisper.split(/\s+/).filter(Boolean), B = browser.split(/\s+/).filter(Boolean)
  if (!B.length) return { text: whisper.trim(), fromBrowser: 0 }
  if (!W.length) return { text: browser.trim(), fromBrowser: B.length }
  let fromBrowser = 0
  const kw = W.map(key), kb = B.map(key)
  const eq = (i: number, j: number) => !!kw[i] && !!kb[j] && (kw[i] === kb[j] || sameWord(kw[i]!, kb[j]!))
  const dp: number[][] = Array.from({ length: W.length + 1 }, () => new Array(B.length + 1).fill(0))
  for (let i = W.length - 1; i >= 0; i--) for (let j = B.length - 1; j >= 0; j--) dp[i]![j] = eq(i, j) ? dp[i + 1]![j + 1]! + 1 : Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!)
  const out: string[] = []
  let i = 0, j = 0, gw: string[] = [], gb: string[] = []
  const flush = () => {
    if (gw.length || gb.length) {
      const sw = dentalScore(gw.join(' '), extra), sb = dentalScore(gb.join(' '), extra)
      if (sb.score > sw.score) { out.push(...gb); fromBrowser += gb.length } else out.push(...gw)
    }
    gw = []; gb = []
  }
  while (i < W.length && j < B.length) {
    if (eq(i, j)) { flush(); out.push(W[i]!); i++; j++ }
    else if (dp[i + 1]![j]! >= dp[i]![j + 1]!) gw.push(W[i++]!)
    else gb.push(B[j++]!)
  }
  while (i < W.length) gw.push(W[i++]!)
  while (j < B.length) gb.push(B[j++]!)
  flush()
  return { text: out.join(' '), fromBrowser }
}
/** C: ugyanannak a felvételnek több átirata → a többségi (a többihez leginkább hasonló) változat; szavanként a többség szerinti szó, ahol a többség egyezik */
export function voteTexts(texts: string[]): string {
  const T = texts.map(t => t.trim()).filter(Boolean)
  if (T.length <= 2) return T[0] || ''
  const sim = (a: string, b: string) => { const A = canonTokens(a), Bt = canonTokens(b); if (!A.length || !Bt.length) return 0; let hit = 0; const used = new Array(Bt.length).fill(false); A.forEach(x => { const k = Bt.findIndex((y, n) => !used[n] && sameWord(x, y)); if (k >= 0) { used[k] = true; hit++ } }); return (2 * hit) / (A.length + Bt.length) }
  let best = 0, bestS = -1
  T.forEach((t, n) => { const s = T.reduce((acc, u, m) => acc + (m === n ? 0 : sim(t, u)), 0); if (s > bestS) { bestS = s; best = n } })
  return T[best]!
}
/** v2.7 1. pont: C = C-átirat (a többihez leginkább hasonló teljes átirat), CS = C-szó (szavankénti többségi szavazás); a mérés dönti el, melyik marad */
export type MergeMethod = 'A' | 'B' | 'C' | 'CS' | 'BC'
export const MERGE_METHODS: Record<MergeMethod, string> = { A: 'A – jobbik szöveg (alap)', B: 'B – szavankénti összefésülés', C: 'C-átirat – többszöri futtatás, a leginkább hasonló átirat', CS: 'C-szó – többszöri futtatás, szavankénti többség', BC: 'B + C (C-átirat + összefésülés)' }
/** többszöri futtatású módszer-e (C-átirat, C-szó, B + C) */
export const isMultiRun = (m?: string) => m === 'C' || m === 'CS' || m === 'BC'
/**
 * C-szó (v2.7 1. pont): a középső (a többihez leginkább hasonló) átirat szavaihoz a többi futtatás szavait illeszti (LCS, eltérésnél 1:1 csere),
 * és minden helyen a többségi szót tartja meg; egyenlőségnél a középső átiraté marad. A középső átirat szerkezete (szószáma) megmarad.
 */
export function voteWords(texts: string[]): string {
  const T = texts.map(t => t.trim()).filter(Boolean)
  if (T.length <= 2) return T[0] || ''
  const center = voteTexts(T)
  const C = center.split(/\s+/).filter(Boolean), kc = C.map(key)
  const cand: string[][] = C.map(w => [w])
  T.filter((_, i) => i !== T.indexOf(center)).forEach(t => {
    const O = t.split(/\s+/).filter(Boolean), ko = O.map(key)
    const eq = (i: number, j: number) => !!kc[i] && !!ko[j] && (kc[i] === ko[j] || sameWord(kc[i]!, ko[j]!))
    const dp: number[][] = Array.from({ length: C.length + 1 }, () => new Array(O.length + 1).fill(0))
    for (let i = C.length - 1; i >= 0; i--) for (let j = O.length - 1; j >= 0; j--) dp[i]![j] = eq(i, j) ? dp[i + 1]![j + 1]! + 1 : Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!)
    let i = 0, j = 0, gc: number[] = [], go: string[] = []
    const flush = () => { if (gc.length && gc.length === go.length) gc.forEach((ci, n) => cand[ci]!.push(go[n]!)); gc = []; go = [] }
    while (i < C.length && j < O.length) {
      if (eq(i, j)) { flush(); cand[i]!.push(O[j]!); i++; j++ }
      else if (dp[i + 1]![j]! >= dp[i]![j + 1]!) gc.push(i++)
      else go.push(O[j++]!)
    }
    while (i < C.length) gc.push(i++)
    while (j < O.length) go.push(O[j++]!)
    flush()
  })
  return cand.map(l => {
    const cnt = new Map<string, { n: number; w: string }>()
    l.forEach(w => { const k = key(w) || w; const c = cnt.get(k); if (c) c.n++; else cnt.set(k, { n: 1, w }) })
    const first = cnt.get(key(l[0]!) || l[0]!)!
    let best = first
    cnt.forEach(c => { if (c.n > best.n) best = c })
    return best.w
  }).join(' ')
}

/* ---------- v2.7 1. pont (B-023, B-024): a módszer a tartalékra váltás előtt fut ---------- */
/** a C módszer futtatásainak száma: legalább 2, alapértelmezetten 3, legfeljebb 5 */
export const C_RUNS_MIN = 2, C_RUNS_DEFAULT = 3, C_RUNS_MAX = 5
export const clampRuns = (n: number | undefined) => Math.min(C_RUNS_MAX, Math.max(C_RUNS_MIN, Math.round(n || C_RUNS_DEFAULT)))
export interface Decision {
  /** a Whisper szövege, amelyet az értelmetlenség-vizsgálat minősít (C-nél a futtatások többségi átirata – mindig csak Whisper-szöveg) */
  whisper: string
  /** a módszer kimenete (A: a választott szöveg; B: összefésült; C: a választott átirat; B+C: a C eredményének összefésülése a böngészőével) */
  methodOut: string
  /** a választás oka – mindig kitöltve */
  pick: string
  verdict: WhisperVerdict
  /** a nyers Whisper-szöveg értelmetlen, és lenne böngészős szöveg: tartalékkal a böngészőé lett volna / lett a végső */
  wouldFallback: boolean
  /** a tartalékra váltás ténylegesen felülírta a módszer kimenetét */
  overridden: boolean
  /** B, B+C: hány szó jött a böngésző szövegéből */
  fromBrowser: number | null
  text: string
  recognizer: 'whisper' | 'browser' | 'none'
  differs: boolean
}
/**
 * a végső szöveg kiválasztása (v2.7 1. pont, felhasználói döntés 2026-11-30): előbb mindig elkészül a módszer kimenete;
 * az értelmetlenség-vizsgálat a Whisper nyers szövegét minősíti (nem a módszer kimenetét); a tartalékra váltás csak bekapcsolva írja felül a módszert
 * (a main ágon és a diktálás ablakban be van kapcsolva, a laborban alapból ki).
 */
export function decideText(o: { runs: string[]; browser: string; method: MergeMethod; seconds: number; fallback: boolean; extra?: (w: string) => boolean }): Decision {
  const runs = o.runs.map(t => (t || '').trim())
  const multi = isMultiRun(o.method) && runs.filter(Boolean).length > 1
  const whisper = multi ? (o.method === 'CS' ? voteWords(runs) : voteTexts(runs)) : (runs[0] || '')
  const browser = (o.browser || '').trim()
  const verdict = whisperVerdict(whisper, browser, o.seconds)
  let methodOut = whisper, pick = '', fromB: number | null = null
  const cInfo = () => { const ok = runs.filter(Boolean); const distinct = new Set(ok.map(t => canonTokens(t).join(' '))).size; return `${runs.length} futtatásból a többihez leginkább hasonló átirat (${distinct} különböző szöveg${ok.length < runs.length ? `, ${runs.length - ok.length} futtatás sikertelen` : ''})` }
  if (o.method === 'A') {
    if (browser) { const pk = pickText(whisper, browser, o.extra); methodOut = pk.use === 'browser' ? browser : whisper; pick = `A: ${pk.reason}` } else pick = 'A: a böngésző szövege nem áll rendelkezésre – a Whisperé'
  } else if (o.method === 'B') {
    if (browser) { const m = mergeWordsInfo(whisper, browser, o.extra); methodOut = m.text; fromB = m.fromBrowser; pick = `B: ${m.fromBrowser} szó a böngészőből, a többi a Whisperből` } else pick = 'B: a böngésző szövege nem áll rendelkezésre – nincs mit összefésülni'
  } else if (o.method === 'C') {
    pick = `C-átirat: ${cInfo()}`
  } else if (o.method === 'CS') {
    const ok = runs.filter(Boolean); pick = `C-szó: ${runs.length} futtatás szavankénti többsége (${new Set(ok.map(t => canonTokens(t).join(' '))).size} különböző szöveg${ok.length < runs.length ? `, ${runs.length - ok.length} futtatás sikertelen` : ''})`
  } else {
    if (browser) { const m = mergeWordsInfo(whisper, browser, o.extra); methodOut = m.text; fromB = m.fromBrowser; pick = `B+C: ${cInfo()}, összefésülve a böngészőével (${m.fromBrowser} szó a böngészőből)` } else pick = `B+C: ${cInfo()}; a böngésző szövege nem áll rendelkezésre`
  }
  const wouldFallback = !verdict.usable && !!browser
  pick += wouldFallback ? `; tartalék ${o.fallback ? 'lett' : 'lett volna'}: ${verdict.reason}` : `; tartalék nem kell (${verdict.reason})`
  if (o.fallback && wouldFallback) {
    return { whisper, methodOut, pick, fromBrowser: fromB, verdict, wouldFallback, overridden: methodOut.trim() !== browser, text: browser, recognizer: 'browser', differs: false }
  }
  const text = methodOut.trim()
  if (!text) return { whisper, methodOut, pick, fromBrowser: fromB, verdict, wouldFallback, overridden: false, text: '', recognizer: 'none', differs: false }
  const fromBrowser = text === browser && text !== whisper.trim()
  const differs = fromBrowser || (o.method === 'B' || o.method === 'BC' ? text !== whisper.trim() : verdict.ratio !== null && verdict.ratio < 0.75)
  return { whisper, methodOut, pick, fromBrowser: fromB, verdict, wouldFallback, overridden: false, text, recognizer: fromBrowser ? 'browser' : 'whisper', differs }
}

/* ---------- 4. pont: tartalmi szűrés ---------- */
export const COMPLAINT_KW = ['faj', 'fajdalm', 'erzekeny', 'verzik', 'verzes', 'duzzad', 'dagad', 'luktet', 'nyomas', 'rag', 'hideg', 'meleg', 'edes', 'kellemetlen', 'gyulladt', 'gennyes', 'panasz']
export const ADVICE_KW = ['ne egyen', 'ne igyon', 'ne dohanyozzon', 'oblitsen', 'oblites', 'vegyen be', 'szedje', 'jojjon vissza', 'jelentkezzen', 'borogas', 'hutse', 'fajdalomcsillapit', 'kerulje', 'ne ragjon', 'oraig', 'napig ne', 'fogmosas', 'fogkefe', 'fogselyem']
export interface FilterResult { text: string; kept: string[]; removed: string[]; complaints: string[]; advice: string[] }
const hasKw = (n: string, kws: string[]) => kws.some(k => k.includes(' ') ? n.includes(k) : new RegExp(`(?<![a-z])${k}`).test(n))
/** a szöveg szakaszokra (mondatokra) bontva; csak a rendeléshez kapcsolódó szakasz marad meg (kezelési adat, panasz, tanács); a többi azonnal eldobódik */
export function contentFilter(text: string, extra?: (w: string) => boolean): FilterResult {
  const parts = String(text || '').split(/(?<=[.!?;])\s+|\n+/).map(s => s.trim()).filter(Boolean)
  const kept: string[] = [], removed: string[] = [], complaints: string[] = [], advice: string[] = []
  parts.forEach(p => {
    const n = norm(p)
    const isC = hasKw(n, COMPLAINT_KW), isA = hasKw(n, ADVICE_KW)
    // óvatos szűrés: a számot tartalmazó szakasz is marad (lehet mennyiség, pl. „Még kettőt kérek.”); a hibás eldobás súlyosabb, mint a felesleges megtartás
    const d = dentalScore(p, extra).hits > 0 || canonTokens(n).some(k => /^\d+(\.\d+)?$/.test(k))
    if (d || isC || isA) { kept.push(p); if (isC && !d) complaints.push(p); if (isA) advice.push(p) } else removed.push(p)
  })
  return { text: kept.join(' '), kept, removed, complaints, advice }
}

/* ---------- 6. pont: el nem hangzott csomag-anyag ---------- */
export interface PkgRowLite { id: string; st: string; pk: number }
/** a diktált kezelésnél a csomagból el nem hangzott anyag javaslat (nem von le magától); az elfogadott és a némított kivétel */
export function pkgSuggestions(rows: PkgRowLite[], o: { dictated: boolean; accepted: string[]; muted: string[] }): string[] {
  if (!o.dictated) return []
  return rows.filter(r => r.st === 'pkg' && r.pk > 0 && !o.accepted.includes(r.id) && !o.muted.includes(r.id)).map(r => r.id)
}
/** a tanulás küszöbe: 5 alkalomból 5 elvetés (később felülvizsgálandó) */
export const PKG_MUTE_AFTER = 5
export function offerMute(stat: { no: number; yes: number } | undefined): boolean { return !!stat && stat.no >= PKG_MUTE_AFTER && stat.yes === 0 }

/* ---------- 8. pont: kötött szerkezetű összefoglaló ---------- */
export interface SumMat { id: string; name: string; unit: string; group: string; qty: number; usual: number }
export interface Deviation { item: string; text: string; kind: 'more' | 'anesth' | 'bleed' }
/** jelentős eltérés: a szokásos mennyiség legalább másfélszerese, vagy érzéstelenítőből legalább egy egységgel több */
export function deviations(mats: SumMat[]): Deviation[] {
  const out: Deviation[] = []
  mats.forEach(m => {
    if (!(m.usual > 0) || !(m.qty > 0)) return
    const anesth = /erzestelenit/.test(norm(m.group)) || m.unit === 'ampulla'
    const sig = anesth ? m.qty >= m.usual + 1 : m.qty >= m.usual * 1.5
    if (!sig) return
    const bleed = /kotszer|tampon|verzes/.test(norm(m.group + ' ' + m.name))
    const base = `A szokásosnál több ${m.name.split(' (')[0]!.split(',')[0]} (${fmtQ(m.qty)} ${m.unit} a szokásos ${fmtQ(m.usual)} helyett) volt szükséges.`
    out.push({ item: m.id, kind: anesth ? 'anesth' : bleed ? 'bleed' : 'more', text: bleed ? base.replace(/\.$/, ' – erősebb vérzés lehetett.') : base })
  })
  return out
}
const fmtQ = (q: number) => String(Math.round(q * 10) / 10).replace('.', ',')
/** a szokásos mennyiség: az előzmények mediánja, ennek hiányában a csomag szerinti */
export function usualQty(item: string, pkg: number, history: { item: string; qty: number }[]): number {
  const h = history.filter(x => x.item === item).map(x => x.qty).sort((a, b) => a - b)
  if (h.length >= 3) return h[Math.floor(h.length / 2)]!
  return pkg
}
export interface SummaryInput { complaints: string[]; findings: string[]; done: string[]; mats: { name: string; qty: number; unit: string }[]; advice: string[]; next: string[] }
export interface SummaryLine { id: string; section: string; text: string; ai: boolean }
export const SUMMARY_SECTIONS = ['Panasz', 'Lelet / fogállapot', 'Elvégzett kezelés', 'Felhasznált anyagok', 'Tanács a páciensnek', 'Következő lépés / kontroll'] as const
/** a váz a jóváhagyott tételekből, mindig ugyanabban a sorrendben; az eltérés-mondatok jelölve (ai: true) */
export function summarySkeleton(i: SummaryInput, dev: { item: string; text: string }[]): SummaryLine[] {
  const L: SummaryLine[] = []
  const add = (section: string, text: string, ai = false, id = section + ':' + L.length) => L.push({ id, section, text, ai })
  i.complaints.forEach(t => add('Panasz', t))
  i.findings.forEach(t => add('Lelet / fogállapot', t))
  i.done.forEach(t => add('Elvégzett kezelés', t))
  if (i.mats.length) add('Felhasznált anyagok', i.mats.map(m => `${m.name.split(' (')[0]} ${fmtQ(m.qty)} ${m.unit}`).join(', ') + '.')
  dev.forEach(d => add('Felhasznált anyagok', d.text, true, 'dev:' + d.item))
  i.advice.forEach(t => add('Tanács a páciensnek', t))
  i.next.forEach(t => add('Következő lépés / kontroll', t))
  return L
}
/** a véglegesített (jelölés nélküli) szöveg; a törölt sorok kimaradnak */
export function summaryText(lines: SummaryLine[]): string {
  const by = new Map<string, string[]>()
  lines.forEach(l => { if (!l.text.trim()) return; by.set(l.section, [...(by.get(l.section) || []), l.text.trim()]) })
  return SUMMARY_SECTIONS.filter(s => by.has(s)).map(s => `${s}: ${by.get(s)!.join(' ')}`).join('\n')
}

/* ---------- 9. pont: bizonytalan szavak – kevesebb téves kiemelés ---------- */
/** csak az a Whisper-szó bizonytalan, amelyben a két felismerő eltér, ÉS fogászati adat (szám, fogszám) vagy a program számára ismeretlen szó;
 * a helyesen felismert, ismert szakszó (pl. „Fog”, „MO”, „kompozit”) nem kap kiemelést pusztán azért, mert a böngésző másképp hallotta */
export function uncertainWords2(whisper: string, browser: string, extra?: (w: string) => boolean): string[] {
  if (!browser.trim()) return []
  const B = canonTokens(applyBase(norm(browser)).text)
  return (whisper || '').split(/\s+/).filter(Boolean).filter(w => {
    const c = canonTokens(applyBase(norm(w)).text)
    if (!c.length || c.every(x => B.some(b => sameWord(b, x)))) return false
    return c.some(x => /^\d+(\.\d+)?$/.test(x) || (x.length >= 3 && !isDentalWord(x, extra) && !STOPW.has(x)))
  })
}
const STOPW = new Set(['egy', 'ket', 'harom', 'negy', 'hat', 'het', 'nyolc', 'kilenc', 'tiz', 'kerek', 'kerem', 'van', 'volt', 'lesz', 'utan', 'elott', 'majd', 'mert', 'hogy', 'akkor', 'meg', 'mar', 'csak', 'nem', 'igen', 'kell', 'ment', 'tettem', 'csinaltam', 'polirozas', 'polirozasa'])

/** 3. pont 2.: a helyesen kinyert fogászati adatok aránya – a felolvasott szöveg fogászati elemei (fogszám, szám, szakszó) közül hány szerepel a feldolgozott (szótáron átvitt) hallott szövegben */
export function dataAccuracy(expected: string, heard: string, extra?: (w: string) => boolean): number | null {
  const tok = (s: string) => canonTokens(applyBase(norm(s)).text).filter(k => isTooth(k) || /^\d+(\.\d+)?$/.test(k) || SURF.has(k) || isDentalWord(k, extra))
  const A = tok(expected), B = tok(heard)
  if (!A.length) return null
  const used = new Array(B.length).fill(false)
  let ok = 0
  A.forEach(a => { const i = B.findIndex((b, k) => !used[k] && sameWord(a, b)); if (i >= 0) { used[i] = true; ok++ } })
  return ok / A.length
}
