// Spec v2.7 3. pont (B-025): a Diktálás-labor részletes exportja – egyetlen széles CSV (egy sor = egy próba), és a módszerenkénti összesítő a képernyőre.
// Tiszta függvények (tesztelhetők); a hang nem kerül bele, csak az ujjlenyomata.
import { CATS, type Cat, type Facts } from './dict/train'
import { canonTokens, charRatio, CHAR_THRESHOLD, SWITCH_THRESHOLD, wordAccuracy } from './dict/quality'
import type { LabMeta } from '~/stores/voice'
import { ESTIMATE_LABEL, estimateNeurons } from './labCost'
import { C_VARIANTS, isSimulated } from './v28b'

export interface CatStat { exp: string[]; got: string[]; ok: number; missing: number; wrong: number }
export type CatStats = Record<Cat, CatStat>
/** fogászati adatok kategóriánként: elvárt és kinyert értékek, helyes / hiányzó / téves darabszám */
export function catStats(ref: Facts, hyp: Facts): { byCat: CatStats; pct: number | null } {
  const byCat = {} as CatStats
  let total = 0, ok = 0
  for (const c of CATS) {
    const exp = ref[c], got = hyp[c]
    const o = exp.filter(x => got.includes(x)).length
    byCat[c] = { exp, got, ok: o, missing: exp.length - o, wrong: got.filter(x => !exp.includes(x)).length }
    total += exp.length; ok += o
  }
  return { byCat, pct: total ? Math.round(ok / total * 100) : null }
}
/** ingadozás a futtatások között: páronkénti átlagos (betűszintű) egyezés %, a különböző szövegek száma */
export function variability(runs: string[]): { pairPct: number | null; distinct: number } {
  const ok = runs.map(t => t.trim()).filter(Boolean)
  const distinct = new Set(ok.map(t => canonTokens(t).join(' '))).size
  if (ok.length < 2) return { pairPct: null, distinct }
  let s = 0, n = 0
  for (let i = 0; i < ok.length; i++) for (let k = i + 1; k < ok.length; k++) { s += charRatio(ok[i]!, ok[k]!) ?? 0; n++ }
  return { pairPct: Math.round(s / n * 100), distinct }
}

export const MAX_RUNS = 5
/** egy próba az exporthoz (a labor Trial-jéből) */
export interface LabTrial {
  id: string; at: string; ref: string; secNo?: number | null
  opts: { recognizer: string; promptStyle: string; vad: boolean; noise: boolean; resample: string; method?: string; runs?: number; fallback?: boolean }
  text: string; whisper: string; browser: string; methodOut?: string; normalized?: string
  used: string; fallback: boolean; wouldFallback?: boolean; overridden?: boolean; garbage: boolean; garbageWhy?: string; reason: string; pick?: string; fromBrowser?: number | null; plan?: string
  accW: number | null; accB: number | null; accMethod?: number | null; accUsed: number | null
  chW?: number | null; chB?: number | null; chMethod?: number | null; chUsed?: number | null
  agreeWord?: number | null; agreeChar?: number | null
  wrongWords?: string[]; split?: string[]
  /** v2.8 3. pont: fogszám-eltérés a két felismerő között („26 → 25”), és a laborban adott válasz */
  toothDiff?: string; toothAns?: string
  cats?: CatStats; catPct?: number | null; catPctMethod?: number | null; dataUsed?: number | null; dataMethod?: number | null
  level: string; speech: number; peak: number; seconds: number
  device?: string; version?: string; commit?: string; branch?: string
  meta?: LabMeta
  /** v2.8 5. pont: „szimuláció” – a szöveges szimulátor próbája (nem számít az átlagokba, nem hoz létre szabályt) */
  source?: 'szimuláció'
}
const yn = (b: boolean | undefined) => (b === undefined ? '' : b ? 'igen' : 'nem')
const isC = (m?: string) => m === 'C' || m === 'CS' || m === 'BC'
const sum = (l: number[]) => l.reduce((a, b) => a + b, 0)
/** a próba becsült kerete (neuron) a felvétel hosszából: hívásonként a teljes felvétel megy a Whisperhez */
export const trialNeurons = (t: LabTrial): number | null => (t.seconds > 0 ? estimateNeurons(t.seconds, t.meta?.runs?.length || 1) : null)
/** a próba napja budapesti idő szerint (a napi összevetéshez) */
export const trialDay = (t: LabTrial): string => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Budapest' }).format(new Date(t.at))

/** az oszlopok: [fejléc, érték] párok – egy helyen, hogy a fejléc és az érték ne csússzon el */
function columns(t: LabTrial): [string, unknown][] {
  const m = t.meta, runs = m?.runs || [], v = variability(runs.map(r => r.text))
  const [br, dev] = String(t.device || '').split(' · ')
  const cols: [string, unknown][] = [
    ['próba-azonosító', t.id], ['forrás', isSimulated(t) ? 'szimuláció' : 'felvétel'], ['felvétel-azonosító', m?.recId], ['mérési csoport', m ? `${m.recId}${m.recAt ? ' · ' + m.recAt : ''}` : ''], ['időpont', t.at], ['demó-verzió', t.version], ['commit', t.commit], ['ág', t.branch],
    ['eszköz / op. rendszer', dev], ['böngésző', br], ['betanító szakasz', t.secNo ?? ''],
    ['felismerő', t.opts.recognizer], ['modell', m?.model], ['szakszó-szöveg', t.opts.promptStyle], ['szakszó-szöveg hossza (karakter)', m?.prompt.length], ['vad', t.opts.vad ? 'be' : 'ki'], ['zajszűrés', t.opts.noise ? 'be' : 'ki'], ['átalakítás', t.opts.resample],
    ['módszer', t.opts.method || 'A'], ['futtatások száma', isC(t.opts.method) ? runs.length || t.opts.runs : 1], ['tartalékra váltás', t.opts.fallback === false ? 'ki' : 'be'], ['küszöb szavankénti %', Math.round(SWITCH_THRESHOLD * 100)], ['küszöb betűszintű %', Math.round(CHAR_THRESHOLD * 100)], ['tervezett kezelés', t.plan],
    ['felolvasandó', t.ref], ['Whisper (vizsgált)', t.whisper],
  ]
  for (let i = 0; i < MAX_RUNS; i++) { const r = runs.at(i); cols.push([`${i + 1}. futtatás változat`, r?.variantName], [`${i + 1}. futtatás paraméterei`, r?.params], [`${i + 1}. futtatás szövege`, r?.text], [`${i + 1}. futtatás ms`, r?.ms], [`${i + 1}. futtatás gyorsítótárból`, r ? yn(r.cached) : '']) }
  cols.push(['böngésző', t.browser], ['módszer kimenete', t.methodOut], ['végső', t.text], ['normalizált (szóhatár-javítás után)', t.normalized], ['szóhatár-javítás', (t.split || []).join(' | ')], ['fogszám-eltérés: Whisper → böngésző', t.toothDiff], ['fogszám-kérdés válasza', t.toothAns],
    ['Whisper szó %', t.accW], ['Whisper betű %', t.chW], ['böngésző szó %', t.accB], ['böngésző betű %', t.chB], ['módszer szó %', t.accMethod], ['módszer betű %', t.chMethod], ['végső szó %', t.accUsed], ['végső betű %', t.chUsed],
    ['két felismerő egyezése szó %', t.agreeWord], ['két felismerő egyezése betű %', t.agreeChar], ['hibás szavak (felolvasott → hallott)', (t.wrongWords || []).join(' | ')])
  for (const c of CATS) { const s = t.cats?.[c]; cols.push([`${c}: elvárt`, s?.exp.join(', ')], [`${c}: kinyert`, s?.got.join(', ')], [`${c}: helyes`, s?.ok], [`${c}: hiányzó`, s?.missing], [`${c}: téves`, s?.wrong]) }
  cols.push(['fogászati adat % (végső, kategóriák)', t.catPct], ['fogászati adat % (módszer, kategóriák)', t.catPctMethod], ['fogászati szavak % (végső)', t.dataUsed], ['fogászati szavak % (módszer)', t.dataMethod],
    ['használt', t.used], ['értelmetlen', yn(t.garbage)], ['értelmetlen – miért', t.garbageWhy], ['tartalék lett volna', yn(t.wouldFallback)], ['tartalék lett', yn(t.fallback)], ['tartalék felülírta a módszert', yn(t.overridden)], ['választás oka', t.pick || t.reason], ['B: szó a böngészőből', t.fromBrowser ?? ''],
    ['futtatások páronkénti egyezése %', v.pairPct], ['különböző szövegek', isC(t.opts.method) ? v.distinct : ''], ['gyorsítótárból jött válasz', runs.length ? yn(runs.some(r => r.cached)) : ''],
    ['felvétel hossza s', t.seconds ? Math.round(t.seconds * 10) / 10 : ''], ['előkészítés ms', m?.prepMs], ['Whisper összesen ms (kliens)', runs.length ? sum(runs.map(r => r.ms)) : ''], ['Whisper összesen ms (Worker)', runs.length ? sum(runs.map(r => r.workerMs ?? 0)) : ''], ['teljes idő ms (leállítástól)', m?.totalMs],
    ['keret neuron (becsült)', trialNeurons(t)], ['keret becslés módja', trialNeurons(t) === null ? '' : ESTIMATE_LABEL], ['keret neuron (Worker könyvelt, összevetés)', m?.neurons], ['keret pontos érték', m ? (m.neuronsExact ? 'igen' : 'nem – 55 / hívás') : ''],
    ['hangerő-állapot', t.level], ['beszéd-arány %', Math.round(t.speech * 100)], ['csúcs', Math.round(t.peak * 100) / 100], ['beszédszint dB', m?.levels.speechDb], ['zajszint dB', m?.levels.noiseDb], ['torzítás %', m?.levels.clipPct])
  return cols
}
const cell = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
/** egyetlen széles CSV: pontosvessző, UTF-8 BOM (Excelben ékezetesen nyílik) */
export function buildCsv(rows: LabTrial[]): string {
  const head = columns({ id: '', at: '', ref: '', opts: { recognizer: '', promptStyle: '', vad: true, noise: true, resample: '' }, text: '', whisper: '', browser: '', used: '', fallback: false, garbage: false, reason: '', accW: null, accB: null, accUsed: null, level: '', speech: 0, peak: 0, seconds: 0 }).map(c => c[0])
  return '﻿' + [head.map(cell).join(';'), ...rows.map(t => columns(t).map(c => cell(c[1])).join(';'))].join('\r\n')
}

/* ---------- módszerenkénti összesítő (csak a képernyőn) ---------- */
export interface Stat { mean: number | null; sd: number | null }
export function stat(l: (number | null | undefined)[]): Stat {
  const v = l.filter((x): x is number => typeof x === 'number' && Number.isFinite(x))
  if (!v.length) return { mean: null, sd: null }
  const mean = sum(v) / v.length
  const sd = v.length > 1 ? Math.sqrt(sum(v.map(x => (x - mean) ** 2)) / (v.length - 1)) : 0
  return { mean: Math.round(mean * 10) / 10, sd: Math.round(sd * 10) / 10 }
}
/** a Cloudflare ingyenes napi kerete (neuron) */
export const FREE_DAILY_NEURONS = 10_000
export interface MethodRow { method: string; n: number; acc: Stat; ch: Stat; data: Stat; ms: Stat; neurons: Stat; workerNeurons: Stat; perDay: number | null; msVsA: number | null; bestData: boolean; msOk: boolean | null }
/** v2.6 3. pont 3. alpont döntési feltételei: legtöbb helyes fogászati adat, válaszidő legfeljebb 1,5× az A-hoz képest, ingyenes kereten belül (diktálás / nap) */
export function methodSummary(rows: LabTrial[]): MethodRow[] {
  const g = new Map<string, LabTrial[]>()
  // v2.8 5. pont 6.: a szimulált próbák nem számítanak bele (módszerenkénti %, válaszidő)
  rows.filter(t => !isSimulated(t)).forEach(t => { const k = t.opts.method || 'A'; g.set(k, [...(g.get(k) || []), t]) })
  const out = [...g.entries()].map(([method, l]) => {
    const neurons = stat(l.map(trialNeurons)), workerNeurons = stat(l.map(t => t.meta?.neurons))
    return { method, n: l.length, acc: stat(l.map(t => t.accMethod ?? t.accUsed)), ch: stat(l.map(t => t.chMethod ?? t.chUsed)), data: stat(l.map(t => t.catPctMethod ?? t.catPct)), ms: stat(l.map(t => t.meta?.totalMs)), neurons, workerNeurons,
      perDay: neurons.mean ? Math.floor(FREE_DAILY_NEURONS / neurons.mean) : null, msVsA: null as number | null, bestData: false, msOk: null as boolean | null }
  })
  const a = out.find(r => r.method === 'A')?.ms.mean ?? null
  const best = Math.max(...out.map(r => r.data.mean ?? -1))
  out.forEach(r => { r.bestData = r.data.mean !== null && r.data.mean === best; if (a && r.ms.mean !== null) { r.msVsA = Math.round(r.ms.mean / a * 100) / 100; r.msOk = r.msVsA <= 1.5 } })
  const order = ['A', 'B', 'C', 'CS', 'BC']
  return out.sort((x, y) => order.indexOf(x.method) - order.indexOf(y.method))
}

/* ---------- v2.8 1. pont: változatonkénti eredmény (a C futtatásai önmagukban) ---------- */
export interface VariantRow { id: string; name: string; n: number; acc: Stat; data: Stat; ms: Stat; distinctShare: number | null; better: boolean }
/** „egyértelműen jobb”: legalább ennyi mérés, és a fogászati adat % átlaga legalább ennyi ponttal nagyobb az 1. (jelenlegi) változaténál, a pontosság nem rosszabb */
export const BETTER_MIN_N = 3, BETTER_MIN_GAIN = 10
/**
 * a C-futtatások változatonként: melyik változat önmagában milyen pontosságot (szó %) és fogászati adat %-ot ad a felolvasott szöveghez képest.
 * Csak a felolvasott szöveggel rendelkező, valódi (nem szimulált) próbák és a változattal jelölt futtatások számítanak.
 * A „jobb” jelzés csak tájékoztat: az A alapbeállítását a program NEM állítja át (felhasználói döntés 2026-12-04).
 */
export function variantSummary(rows: LabTrial[], factsOf: (text: string) => Facts): VariantRow[] {
  const g = new Map<string, { name: string; acc: number[]; data: number[]; ms: number[]; texts: Set<string>; first: number }>()
  for (const t of rows) {
    if (isSimulated(t) || !t.ref?.trim()) continue
    const runs = t.meta?.runs || []
    if (!runs.some(r => r.variant)) continue
    const refF = factsOf(t.ref), base = runs.find(r => r.variant === 'alap')?.text.trim()
    for (const r of runs) {
      if (!r.variant || !r.text.trim()) continue
      const e = g.get(r.variant) || { name: r.variantName || r.variant, acc: [], data: [], ms: [], texts: new Set<string>(), first: 0 }
      e.acc.push(Math.round(wordAccuracy(t.ref, r.text).ratio * 100))
      const cs = catStats(refF, factsOf(r.text)); if (cs.pct !== null) e.data.push(cs.pct)
      e.ms.push(r.ms)
      if (r.variant !== 'alap' && base !== undefined) { e.first++; if (canonTokens(r.text).join(' ') !== canonTokens(base).join(' ')) e.texts.add(t.id) }
      g.set(r.variant, e)
    }
  }
  const order = C_VARIANTS.map(v => v.id as string)
  const out: VariantRow[] = [...g.entries()].map(([id, e]) => ({ id, name: e.name, n: e.acc.length, acc: stat(e.acc), data: stat(e.data), ms: stat(e.ms), distinctShare: id === 'alap' || !e.first ? null : Math.round(e.texts.size / e.first * 100), better: false }))
  const b = out.find(r => r.id === 'alap')
  out.forEach(r => {
    if (!b || r.id === 'alap' || r.n < BETTER_MIN_N || r.data.mean === null || b.data.mean === null) return
    r.better = r.data.mean >= b.data.mean + BETTER_MIN_GAIN && (r.acc.mean ?? 0) >= (b.acc.mean ?? 0)
  })
  return out.sort((x, y) => order.indexOf(x.id) - order.indexOf(y.id))
}
