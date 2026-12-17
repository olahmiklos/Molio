// Spec v2.6 – tiszta függvények (tesztelhetők):
// 1/2. pont: választás a két felismerő között a megértett fogászati adat alapján;
// 3. pont: szavankénti összefésülés (B) – a laborban mérhető (a C módszer a v2.9 gyűjtő 5. pontja szerint megszűnt);
// 4. pont: tartalmi szűrés (csak a rendeléshez kapcsolódó szakaszok; panasz és tanács megmarad);
// 6. pont: el nem hangzott csomag-anyag felajánlása;
// 8. pont: kötött szerkezetű kezelési összefoglaló és az eltérések (szabályalapú) felismerése;
// 9. pont: bizonytalan szavak – csak a fogászati adatban eltérő vagy ismeretlen szó.
import { norm } from './dates'
import { applyBase, baseRules, baseWords } from './dict/base'
import { canonTokens, sameWord, whisperVerdict, type WhisperVerdict } from './dict/quality'
import { factCount, factSummary, lostAgreed, type FactsFn } from './facts'
import { freeKind, medNamed } from './v210'
import { extraKinds } from './v211b'
import { isViewCmd } from './v212c'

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
/** B-035: a szöveg betűszintű megbízhatósága – az ismert (szótári, fogászati, számként értett) szavak betűinek aránya a szöveg összes betűjéhez (0–1) */
export function charReliability(text: string, extra?: (w: string) => boolean): number {
  const toks = canonTokens(applyBase(norm(text)).text)
  const total = toks.reduce((a, k) => a + k.length, 0)
  if (!total) return 0
  return toks.reduce((a, k) => a + (isKnownExact(k, extra) ? k.length : 0), 0) / total
}
const pc = (x: number) => Math.round(x * 100) + '%'
/**
 * ha mindkét szöveg megvan: az, amelyikből több fogászati adat jön ki.
 * B-035: ha a hívó megadja az értelmezést (facts: normalizálás + szóhatár-javítás + értelmező – ugyanaz, mint a további feldolgozás), a ténylegesen kinyert tételek
 * (fogszám, felszín, művelet, anyag, mennyiség) száma dönt, és az ok ezeket sorolja; egyenlőségnél a nagyobb betűszintű megbízhatóságú szöveg nyer.
 * Értelmezés nélkül (régi hívók) a fogászati szavak száma dönt, egyenlőségnél a Whisper.
 */
export function pickText(whisper: string, browser: string, extra?: (w: string) => boolean, facts?: FactsFn): Pick {
  if (!browser.trim()) return { use: 'whisper', reason: 'a böngésző szövege nem áll rendelkezésre', w: 0, b: 0 }
  if (!whisper.trim()) return { use: 'browser', reason: 'a Whisper szövege üres', w: 0, b: 0 }
  if (facts) {
    const fw = facts(whisper), fb = facts(browser), cw = factCount(fw), cb = factCount(fb)
    const det = `böngésző: ${factSummary(fb)}; Whisper: ${factSummary(fw)}`
    if (cb > cw) return { use: 'browser', reason: `a böngésző szövegéből több fogászati adat jön ki (${cb} – ${cw}; ${det})`, w: cw, b: cb }
    if (cw > cb) return { use: 'whisper', reason: `a Whisper szövegéből több fogászati adat jön ki (${cw} – ${cb}; Whisper: ${factSummary(fw)}; böngésző: ${factSummary(fb)})`, w: cw, b: cb }
    const rw = charReliability(whisper, extra), rb = charReliability(browser, extra)
    if (rb > rw) return { use: 'browser', reason: `ugyanannyi fogászati adat (${cw} – ${cb}; ${factSummary(fw)}), a böngésző szövegének betűszintű megbízhatósága nagyobb (${pc(rb)} – ${pc(rw)})`, w: cw, b: cb }
    return { use: 'whisper', reason: `ugyanannyi fogászati adat (${cw} – ${cb}; ${factSummary(fw)}), a Whisper szövegének betűszintű megbízhatósága ${rw === rb ? 'ugyanakkora' : 'nagyobb'} (${pc(rw)} – ${pc(rb)})`, w: cw, b: cb }
  }
  const w = dentalScore(whisper, extra), b = dentalScore(browser, extra)
  if (b.score > w.score) return { use: 'browser', reason: `a böngésző szövegéből több fogászati adat érthető (${b.hits} – ${w.hits}; ismeretlen szó: ${b.unknown} – ${w.unknown})`, w: w.score, b: b.score }
  return { use: 'whisper', reason: `a Whisper szövege ${w.score === b.score ? 'ugyanannyi' : 'több'} fogászati adatot ad (${w.hits} – ${b.hits})`, w: w.score, b: b.score }
}

/* ---------- 3. pont: összefésülés (B) és többszöri futtatás (C) ---------- */
const key = (w: string) => canonTokens(w).join(' ')
/** pontosan ismert szó: szám, fogszám, a szótár / fogászati szavak pontos alakja, gyakori kötőszó, vagy (a hívó szerint) a szókincsben szereplő */
function isKnownExact(k: string, extra?: (w: string) => boolean): boolean {
  if (/^\d+(\.\d+)?$/.test(k) || k.length < 3 || STOPW.has(k) || SURF.has(k)) return true
  return dentalWords().has(k) || !!extra?.(k)
}
/** B-031: egy eltérő szakasz minősítése: ismeretlen (nem létező) szavak száma és az érthető fogászati adat */
function gapQuality(words: string[], extra?: (w: string) => boolean): { unknown: number; hits: number } {
  const t = words.join(' ')
  const toks = canonTokens(applyBase(norm(t)).text)
  return { unknown: toks.filter(k => !isKnownExact(k, extra)).length, hits: dentalScore(t, extra).hits }
}
/** B: a két szöveg szavanként egymás mellé illesztve (LCS); ahol eltérnek, az a rész marad, amelyből több fogászati adat érthető, különben a Whisperé */
export function mergeWords(whisper: string, browser: string, extra?: (w: string) => boolean): string {
  return mergeWordsInfo(whisper, browser, extra).text
}
/**
 * B, részletesen: az összefésült szöveg és hogy hány szó jött a böngésző szövegéből (a „választás oka” mezőhöz, v2.7 1. pont).
 * B-031: két szó csak hasonló hosszúság mellett illeszkedik (a „Jobbvent” nem a „Jobb” párja, a „Polírpaszta” nem a „Polír”-é) – így a szóhatár-eltérés
 * (egy szó ↔ két szó) egy eltérő szakasz lesz, és abból az egyik forrás EGÉSZ alakja kerül be: az, amelyben kevesebb a nem létező (szótárban nem szereplő) szó,
 * egyenlőségnél amelyikből több fogászati adat érthető, különben a Whisperé. Így „szóvas” ↔ „szuvas” közül a szótári „szuvas” marad.
 */
export function mergeWordsInfo(whisper: string, browser: string, extra?: (w: string) => boolean): { text: string; fromBrowser: number } {
  const W = whisper.split(/\s+/).filter(Boolean), B = browser.split(/\s+/).filter(Boolean)
  if (!B.length) return { text: whisper.trim(), fromBrowser: 0 }
  if (!W.length) return { text: browser.trim(), fromBrowser: B.length }
  let fromBrowser = 0
  const kw = W.map(key), kb = B.map(key)
  const lenOk = (a: string, b: string) => Math.min(a.length, b.length) / Math.max(a.length, b.length) >= 0.7
  const eq = (i: number, j: number) => !!kw[i] && !!kb[j] && (kw[i] === kb[j] || (sameWord(kw[i]!, kb[j]!) && lenOk(kw[i]!, kb[j]!)))
  const dp: number[][] = Array.from({ length: W.length + 1 }, () => new Array(B.length + 1).fill(0))
  for (let i = W.length - 1; i >= 0; i--) for (let j = B.length - 1; j >= 0; j--) dp[i]![j] = eq(i, j) ? dp[i + 1]![j + 1]! + 1 : Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!)
  const out: string[] = []
  let i = 0, j = 0, gw: string[] = [], gb: string[] = []
  const flush = () => {
    if (gw.length || gb.length) {
      let useB: boolean
      // egyoldalú eltérés (csak az egyik hallott valamit): a régi szabály – az marad, amelyből több fogászati adat érthető
      if (!gw.length || !gb.length) useB = dentalScore(gb.join(' '), extra).score > dentalScore(gw.join(' '), extra).score
      else { const qw = gapQuality(gw, extra), qb = gapQuality(gb, extra); useB = qb.unknown < qw.unknown || (qb.unknown === qw.unknown && qb.hits > qw.hits) }
      if (useB) { out.push(...gb); fromBrowser += gb.length } else out.push(...gw)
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
/** v2.9 5. pont: a módszer csak A (jobbik szöveg) vagy B (szavankénti összefésülés); a C-átirat, a C-szó és a B + C megszűnt */
export type MergeMethod = 'A' | 'B'
export const MERGE_METHODS: Record<MergeMethod, string> = { A: 'A – jobbik szöveg (alap)', B: 'B – szavankénti összefésülés' }
/** a módszer megjelenített neve; a régi próbanaplóban szereplő megszűnt módszerek (C, CS, BC) olvashatók maradnak, „(megszűnt)” jelöléssel */
export const methodLabel = (m?: string): string => (!m || m === 'A' || m === 'B' ? m || 'A' : `${m === 'CS' ? 'C-szó' : m === 'BC' ? 'B + C' : m} (megszűnt)`)

/* ---------- v2.7 1. pont (B-023, B-024): a módszer a tartalékra váltás előtt fut ---------- */
export interface Decision {
  /** a Whisper szövege, amelyet az értelmetlenség-vizsgálat minősít  */
  whisper: string
  /** a módszer kimenete (A: a választott szöveg; B: összefésült) */
  methodOut: string
  /** a választás oka – mindig kitöltve */
  pick: string
  verdict: WhisperVerdict
  /** a nyers Whisper-szöveg értelmetlen, és lenne böngészős szöveg: tartalékkal a böngészőé lett volna / lett a végső */
  wouldFallback: boolean
  /** a tartalékra váltás ténylegesen felülírta a módszer kimenetét */
  overridden: boolean
  /** B: hány szó jött a böngésző szövegéből */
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
export function decideText(o: { runs: string[]; browser: string; method: MergeMethod; seconds: number; fallback: boolean; extra?: (w: string) => boolean; /** B-035: a további feldolgozással azonos értelmezés (normalizálás + szóhatár-javítás + értelmező) */ facts?: FactsFn }): Decision {
  const runs = o.runs.map(t => (t || '').trim())
  const whisper = runs[0] || ''
  const browser = (o.browser || '').trim()
  const verdict = whisperVerdict(whisper, browser, o.seconds)
  let methodOut = whisper, pick = '', fromB: number | null = null
  /** B-031: az összefésülés nem lehet rosszabb a forrásoknál – ha a két szövegben egyezően szereplő adat elveszne, vagy kevesebb adat jönne ki, mint a jobbik forrásból, a jobbik szöveg egészben marad */
  const guardMerge = (m: { text: string; fromBrowser: number }, w0: string): { text: string; fromBrowser: number; note: string } => {
    if (!o.facts) return { ...m, note: '' }
    const fw = o.facts(w0), fb = o.facts(browser), fm = o.facts(m.text)
    const lost = lostAgreed(fw, fb, fm), cm = factCount(fm)
    if (!lost.length && cm >= Math.max(factCount(fw), factCount(fb))) return { ...m, note: '' }
    const pk = pickText(w0, browser, o.extra, o.facts)
    const txt = pk.use === 'browser' ? browser : w0
    return { text: txt, fromBrowser: pk.use === 'browser' ? browser.split(/\s+/).filter(Boolean).length : 0, note: ` – az összefésülés rosszabb lett volna (${lost.length ? 'elveszett: ' + lost.join(', ') : `${cm} adat`}), ezért a ${pk.use === 'browser' ? 'böngésző' : 'Whisper'} szövege egészben (${pk.reason})` }
  }
  if (o.method === 'A') {
    if (browser) { const pk = pickText(whisper, browser, o.extra, o.facts); methodOut = pk.use === 'browser' ? browser : whisper; pick = `A: ${pk.reason}` } else pick = 'A: a böngésző szövege nem áll rendelkezésre – a Whisperé'
  } else if (o.method === 'B') {
    if (browser) { const m = guardMerge(mergeWordsInfo(whisper, browser, o.extra), whisper); methodOut = m.text; fromB = m.fromBrowser; pick = `B: ${m.fromBrowser} szó a böngészőből, a többi a Whisperből${m.note}` } else pick = 'B: a böngésző szövege nem áll rendelkezésre – nincs mit összefésülni'
  }
  const wouldFallback = !verdict.usable && !!browser
  pick += wouldFallback ? `; tartalék ${o.fallback ? 'lett' : 'lett volna'}: ${verdict.reason}` : `; tartalék nem kell (${verdict.reason})`
  if (o.fallback && wouldFallback) {
    return { whisper, methodOut, pick, fromBrowser: fromB, verdict, wouldFallback, overridden: methodOut.trim() !== browser, text: browser, recognizer: 'browser', differs: false }
  }
  const text = methodOut.trim()
  if (!text) return { whisper, methodOut, pick, fromBrowser: fromB, verdict, wouldFallback, overridden: false, text: '', recognizer: 'none', differs: false }
  const fromBrowser = text === browser && text !== whisper.trim()
  const differs = fromBrowser || (o.method === 'B' ? text !== whisper.trim() : verdict.ratio !== null && verdict.ratio < 0.75)
  return { whisper, methodOut, pick, fromBrowser: fromB, verdict, wouldFallback, overridden: false, text, recognizer: fromBrowser ? 'browser' : 'whisper', differs }
}

/* ---------- 4. pont: tartalmi szűrés ---------- */
export const COMPLAINT_KW = ['faj', 'fajdalm', 'erzekeny', 'verzik', 'verzes', 'duzzad', 'dagad', 'luktet', 'nyomas', 'rag', 'hideg', 'meleg', 'edes', 'kellemetlen', 'gyulladt', 'gennyes', 'panasz']
export const ADVICE_KW = ['ne egyen', 'ne igyon', 'ne dohanyozzon', 'oblitsen', 'oblites', 'vegyen be', 'szedje', 'jojjon vissza', 'jelentkezzen', 'borogas', 'hutse', 'fajdalomcsillapit', 'kerulje', 'ne ragjon', 'oraig', 'napig ne', 'fogmosas', 'fogkefe', 'fogselyem']
export interface FilterResult { text: string; kept: string[]; removed: string[]; complaints: string[]; advice: string[]; /** v2.10 3. pont: a megtartott szabad közlések (gyógyszer, lefolyás, fogszín, megjegyzés) */ free: string[]; /** v2.10 3. pont 4b: kétes – Megjegyzés-jelöltként megtartva */ doubtful: string[]; /** v2.16 (B-081): nézetváltó mondatok – a szövegben maradnak (a nézetet váltják), de nem szabad közlések */ commands: string[] }
const hasKw = (n: string, kws: string[]) => kws.some(k => k.includes(' ') ? n.includes(k) : new RegExp(`(?<![a-z])${k}`).test(n))
/**
 * a szöveg szakaszokra (mondatokra) bontva; csak a rendeléshez kapcsolódó szakasz marad meg (kezelési adat, panasz, tanács); a többi azonnal eldobódik.
 * v2.10 3. pont: a kezeléshez kapcsolódó szabad közlés is marad (gyógyszer / gyógyszer-javaslat – tanácsként is –, lefolyás és a páciens állapota, fogszín,
 * egyéb kezelési megjegyzés); a kétes mondat Megjegyzés-jelöltként marad; a rendeléstől egyértelműen független beszéd továbbra is kiesik.
 */
const STATUS_SENT = /(tizen|huszon|harminc|negyven|otven|hatvan|hetven|nyolcvan)(egy|ket|harom|negy|ot|hat|het|nyolc)[a-z]*(tol|tal|tul|ig)\b/
const REST_W = /\b(tobbi|maradek)/, STATE_W = /\b(ep|epek|epp|hianyz|szuvas|tomott|koron|gyokerkezelt|implant)/
export function contentFilter(text: string, extra?: (w: string) => boolean, /** v2.25 (B-145): a szakmai töredék (ismert kezelés, anyag, anyagnév) nem eshet ki */ clinical?: (s: string, prev: string) => boolean): FilterResult {
  const parts = String(text || '').split(/(?<=[.!?;])\s+|\n+/).map(s => s.trim()).filter(Boolean)
  const kept: string[] = [], removed: string[] = [], complaints: string[] = [], advice: string[] = [], free: string[] = [], doubtful: string[] = [], commands: string[] = []
  parts.forEach(p => {
    // v2.16 (B-081): a nézetváltó / szerkezeti mondat („Most a kezelés.”, „Státuszfelvétel.”) a szövegben marad (a nézetet váltja),
    // de nem panasz, nem tanács, nem szabad közlés és nem Megjegyzés-jelölt
    if (isViewCmd(p)) { kept.push(p); commands.push(p); return }
    const n = norm(p)
    // óvatos szűrés: a számot tartalmazó szakasz is marad (lehet mennyiség, pl. „Még kettőt kérek.”); a hibás eldobás súlyosabb, mint a felesleges megtartás
    // v2.12c (11. pont): a kezelés közben elhangzó státusz-mondat („tizenháromtól huszonháromig ép”, „a többi ép”) is marad
    const d = dentalScore(p, extra).hits > 0 || canonTokens(n).some(k => /^\d+(\.\d+)?$/.test(k)) || STATUS_SENT.test(n) || (REST_W.test(n) && STATE_W.test(n))
    const fk = freeKind(p)
    // a gyógyszer-javaslat szabályalapon is tanács (a „tömést javasoltam” jellegű kezelési javaslat nem: abban fogászati adat van, gyógyszernév nincs)
    const isMed = fk === 'med' && (!dentalScore(p, extra).hits || medNamed(n))
    const isC = hasKw(n, COMPLAINT_KW) && !isMed && fk !== 'course', isA = hasKw(n, ADVICE_KW) || isMed
    // v2.11b 11. pont 5.: diagnózis, szövődmény / rendkívüli esemény, a páciens tájékoztatása / beleegyezése, érzéstelenítés részletei is megmarad
    const isX = extraKinds(p).length > 0
    const isF = (!!fk && fk !== 'doubt' && fk !== 'med') || isX
    if (d || isC || isA || isF || fk === 'doubt' || clinical?.(n, norm(kept[kept.length - 1] || ''))) {
      kept.push(p)
      if (isC && !d) complaints.push(p)
      if (isA) advice.push(p)
      if (isF || isMed) free.push(p)
      if (fk === 'doubt' && !d && !isC && !isA) doubtful.push(p)
    } else removed.push(p)
  })
  return { text: kept.join(' '), kept, removed, complaints, advice, free, doubtful, commands }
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
export interface SummaryInput { complaints: string[]; findings: string[]; done: string[]; mats: { name: string; qty: number; unit: string }[]; advice: string[]; next: string[]
  /** v2.11b 11. pont: diagnózisok („36: pulpitis.”), az érzéstelenítés részletei (Elvégzett kezelés), a páciens tájékoztatása / beleegyezése */
  diagnoses?: string[]; anesth?: string[]; info?: string[]
  /** v2.11c 12. pont 1.: korábbi kezelés ugyanazon a fogon („36: 2025-03 MO esztétikus tömés”) – a Lelet / státusz szakaszba, tényként */
  history?: { tooth: number; text: string }[] }
/** `ai`: jelölt (ellenőrizendő) sor; v2.10: `mark` – ai: ✦ AI-javaslat, raw: nem feldolgozott diktálás (szó szerint), doubt: Megjegyzés-jelölt; `src`: a forrásmondat;
 * v2.11c 13. pont: corr – a későbbi diktálás pontosította (átnézésre) */
export interface SummaryLine { id: string; section: string; text: string; ai: boolean; mark?: 'ai' | 'raw' | 'doubt' | 'event' | 'corr'; src?: string }
/** v2.11c 10. pont: a fogászati dokumentáció szokásos rendje – Panasz · Lelet / státusz · Diagnózis · Elvégzett kezelés (fog, felszín, anyag, mennyiség,
 * érzéstelenítés) · Tanács a páciensnek · Terv / következő teendő · Megjegyzés (lefolyás, egyéb); a Tájékoztatás (v2.11b) a végén */
export const SUMMARY_SECTIONS = ['Panasz', 'Lelet / státusz', 'Diagnózis', 'Elvégzett kezelés', 'Tanács a páciensnek', 'Terv / következő teendő', 'Megjegyzés', 'Tájékoztatás'] as const
/** a váz a jóváhagyott tételekből, mindig ugyanabban a sorrendben (a diktálás sorrendjétől függetlenül); üres szakasz nincs; az eltérés-mondatok jelölve (ai: true) */
export function summarySkeleton(i: SummaryInput, dev: { item: string; text: string }[], free: { id: string; section: string; text: string; mark: 'ai' | 'raw' | 'doubt' | 'event' | 'corr'; src: string }[] = []): SummaryLine[] {
  const L: SummaryLine[] = []
  const add = (section: string, text: string, ai = false, id = section + ':' + L.length) => L.push({ id, section, text, ai })
  const addFree = (section: string) => free.filter(f => f.section === section).forEach(f => L.push({ id: f.id, section, text: f.text, ai: true, mark: f.mark, src: f.src }))
  i.complaints.forEach(t => add('Panasz', t))
  ;(i.history || []).forEach(h => add('Lelet / státusz', h.text, false, 'hist:' + h.tooth))
  i.findings.forEach(t => add('Lelet / státusz', t))
  ;(i.diagnoses || []).forEach(t => add('Diagnózis', t))
  i.done.forEach(t => add('Elvégzett kezelés', t))
  ;(i.anesth || []).forEach(t => add('Elvégzett kezelés', t))
  if (i.mats.length) add('Elvégzett kezelés', 'Felhasznált anyag: ' + i.mats.map(m => `${m.name.split(' (')[0]} ${fmtQ(m.qty)} ${m.unit}`).join(', ') + '.')
  dev.forEach(d => add('Elvégzett kezelés', d.text, true, 'dev:' + d.item))
  i.advice.forEach(t => add('Tanács a páciensnek', t))
  // v2.10 3. pont: a szabad szövegű közlések (AI-mondat vagy szó szerint), jelölve
  addFree('Tanács a páciensnek')
  i.next.forEach(t => add('Terv / következő teendő', t))
  addFree('Megjegyzés')
  ;(i.info || []).forEach(t => add('Tájékoztatás', t))
  return L
}
/** B-084: az ebben a kezelésben rögzített fogállapotok egyetlen, fogszám szerint rendezett sorban: „16 ép, 17 tömött, 18 hiányzik.” (előzmény nélkül) */
export function statusFindingLine(list: { tooth: number; to: string[] }[], nameOf: (code: string) => string): string[] {
  if (!list.length) return []
  const parts = [...list].sort((a, b) => a.tooth - b.tooth).map(c => `${c.tooth} ${c.to.map(nameOf).join(' és ') || 'állapot törölve'}`)
  return [parts.join(', ') + '.']
}
/** a véglegesített (jelölés nélküli) szöveg; a törölt sorok kimaradnak */
export function summaryText(lines: SummaryLine[]): string {
  const by = new Map<string, string[]>()
  lines.forEach(l => { if (!l.text.trim()) return; by.set(l.section, [...(by.get(l.section) || []), l.text.trim()]) })
  // B-084: a Lelet / státusz sorai külön sorban (a PDF-en és a kartonon olvashatóan tagolva)
  return SUMMARY_SECTIONS.filter(s => by.has(s)).map(s => `${s}: ${by.get(s)!.join(s === 'Lelet / státusz' ? '\n' : ' ')}`).join('\n')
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
