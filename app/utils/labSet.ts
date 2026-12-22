// Demó v2.9 (2. rész), gyűjtő v2.9 2. pont: a Diktálás-labor tesztkészlete (hang + helyes szöveg + elvárt adatok + címkék), futtatások és összevetésük,
// ZIP-export / -import; B-038: a próbanapló tartós őrzése (összefésülés a központi KV-naplóval). Csak a teszt ágon használt fejlesztői eszköz.
// Tiszta függvények (tesztelhetők); a tárolás a labStore.ts-ben (IndexedDB), a hang a felismerő modul kimenete (WAV), ez a modul csak szövegen dolgozik.
import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate'
import { charAccuracy } from './dict/quality'
import { clientFailReason, fetchFailKind, workerFailReason } from './v29b'
import type { LfFacts, LfMeta } from './lfSet'
import type { SumExpect, SumVerdict } from './v211c'

/** az elvárt / kinyert fogászati adat kategóriái (a 2. pont 1. alpontja szerint: fog, felszín, művelet, anyag, mennyiség, állapot) */
export const SET_CATS = ['fogszám', 'felszín', 'művelet', 'anyag', 'mennyiség', 'állapot'] as const
export type SetCat = typeof SET_CATS[number]
export type SetFacts = Record<SetCat, string[]>
export const emptyFacts = (): SetFacts => ({ fogszám: [], felszín: [], művelet: [], anyag: [], mennyiség: [], állapot: [] })

/** a felvétel minőségi adatai (beszédszint, zaj) */
export interface SetQuality { level: string; speechRatio: number; peak: number; seconds: number; speechDb: number | null; noiseDb: number | null }
/** a tesztkészlet egy tétele (a hang külön, az IndexedDB-ben / a ZIP-ben `hang/<id>.wav` néven) */
export interface SetItem {
  id: string; createdAt: string
  /** a helyes (felolvasott / elvárt) szöveg */
  ref: string
  /** betanító szakasz száma (automatikus helyes szöveg) vagy saját, kitalált (Cooldent-demó) diktálás */
  kind: 'betanito' | 'sajat'; secNo: number | null
  expected: SetFacts
  tags: string[]
  quality: SetQuality
  /** a felvételkori felismert szövegek (a felismerő nélküli – szimulátoros – futtatáshoz) */
  whisper: string; browser: string
  hasAudio: boolean
  device: string; version: string
  /** v2.10 2. pont: a diktálási lefedettségi lista adatai (LF-azonosító, kategória, elvárt eredmény, fejlesztési kör) */
  lf?: LfMeta
  /** v2.26 7. pont: generált mondat jelölése (forrás, dátum, modell) és teljes elvárt adata */
  gen?: { lf: string; source: 'sablon' | 'AI'; date: string; model?: string; facts: LfFacts }
  /** v2.11c 14. pont: elvárt összefoglaló-sor (szakasz + tartalom + kulcsadatok) – a szimulátor összeveti az összefoglalóval */
  sumExp?: SumExpect
}
export type RunRecognizer = 'whisper' | 'szimulator'
export interface RunRow { itemId: string; whisper: string; text: string; ch: number | null; data: number | null; error?: string
  /** v2.11c 14. pont: az összefoglaló összevetése az elvárt összefoglaló-sorral (ha a tételnek van ilyen) */
  sum?: SumVerdict }
/** egy futtatás: dátum, felismerő, módszer, demó-verzió (5. alpont) */
export interface SetRun { id: string; at: string; recognizer: RunRecognizer; method: 'A' | 'B'; version: string; commit: string; tags: string[]; rows: RunRow[]; ch: number | null; data: number | null; n: number; errors: number }

/* ---------- címkék ---------- */
/** címke-normalizálás: kisbetű, szóközök összevonva, legfeljebb 30 karakter */
export const normTag = (t: string) => t.trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 30)
export function parseTags(s: string): string[] { return [...new Set(s.split(/[,;]+/).map(normTag).filter(Boolean))] }
/** az automatikus címkék: szakasz száma, böngésző és eszköz (a rövid UA-ból: „Edge · Windows” → edge, windows) */
export function autoTags(o: { secNo: number | null; device: string }): string[] {
  const t: string[] = []
  if (o.secNo) t.push(`szakasz-${o.secNo}`)
  o.device.split('·').map(normTag).filter(x => x && x !== 'egyéb').forEach(x => t.push(x))
  return [...new Set(t)]
}
export const allTags = (items: SetItem[]) => [...new Set(items.flatMap(i => i.tags))].sort((a, b) => a.localeCompare(b, 'hu'))
/** címke szerinti részfuttatás: a kiválasztott címkék bármelyikével rendelkező tételek; üres választás = a teljes készlet */
export function filterByTags(items: SetItem[], tags: string[]): SetItem[] {
  return tags.length ? items.filter(i => i.tags.some(t => tags.includes(t))) : items
}

/* ---------- 2. alpont: valós betegadat kizárása ---------- */
/** a helyes szövegben szereplő valós (a demó adatbázisában lévő) betegnév, TAJ-szerű szám, születési dátum – ilyen tétel nem kerülhet a készletbe */
export function realDataHits(text: string, patientNames: string[]): string[] {
  const low = text.toLowerCase(), out: string[] = []
  for (const n of patientNames) {
    const parts = n.toLowerCase().split(/\s+/).filter(p => p.length >= 3 && !/^(dr\.?|ifj\.?|id\.?)$/.test(p))
    if (parts.length >= 2 && parts.every(p => low.includes(p))) out.push(n)
  }
  if (/\b\d{3}[ -]?\d{3}[ -]?\d{3}\b/.test(text)) out.push('TAJ-szerű szám')
  if (/\b(19|20)\d{2}[.\-/ ]+\d{1,2}[.\-/ ]+\d{1,2}\b/.test(text)) out.push('dátum')
  return out
}

/* ---------- 3. alpont: értékelés ---------- */
/** fogászati adat %: a helyesen kinyert elvárt értékek aránya (kategóriánként összeadva); null, ha nincs elvárt adat */
export function dataPct(expected: SetFacts, got: SetFacts): number | null {
  let total = 0, ok = 0
  for (const c of SET_CATS) { const e = expected[c] || [], g = got[c] || []; total += e.length; ok += e.filter(x => g.includes(x)).length }
  return total ? Math.round(ok / total * 100) : null
}
export function scoreRow(item: SetItem, text: string, factsOf: (t: string) => SetFacts): { ch: number | null; data: number | null } {
  const c = item.ref.trim() && text.trim() ? charAccuracy(item.ref, text) : null
  return { ch: c === null ? null : Math.round(c * 100), data: text.trim() ? dataPct(item.expected, factsOf(text)) : (Object.values(item.expected).some(l => l.length) ? 0 : null) }
}
const avg = (l: (number | null)[]) => { const v = l.filter((x): x is number => x !== null); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null }
export function runSummary(rows: RunRow[]): { ch: number | null; data: number | null; n: number; errors: number } {
  return { ch: avg(rows.filter(r => !r.error).map(r => r.ch)), data: avg(rows.filter(r => !r.error).map(r => r.data)), n: rows.length, errors: rows.filter(r => r.error).length }
}

/* ---------- nyitott kérdés (javaslat szerint): becsült keretfogyás futtatás előtt ---------- */
/** a Worker által könyvelt kb. 55 neuron / Whisper-hívás alapján; a napi ingyenes keret 10 000 neuron; a szimulátoros futtatás 0 */
export const NEURONS_PER_CALL = 55
export const DAILY_FREE_NEURONS = 10_000
export function runEstimate(items: SetItem[], recognizer: RunRecognizer): { calls: number; neurons: number; pctOfDay: number; skipped: number } {
  if (recognizer === 'szimulator') return { calls: 0, neurons: 0, pctOfDay: 0, skipped: items.filter(i => !i.whisper.trim() && !i.browser.trim()).length }
  const calls = items.filter(i => i.hasAudio).length
  const neurons = calls * NEURONS_PER_CALL
  return { calls, neurons, pctOfDay: Math.round(neurons / DAILY_FREE_NEURONS * 1000) / 10, skipped: items.length - calls }
}

/* ---------- 5. alpont: két futtatás összevetése ---------- */
export interface CompareRow { itemId: string; ref: string; a: RunRow | null; b: RunRow | null; dCh: number | null; dData: number | null }
/** B-043: az összesítés csak a mindkét futtatásban (hiba nélkül) szereplő tételekből; `common` 0 → nem összevethető (nincs Δ) */
export interface CompareSum { common: number; aCh: number | null; bCh: number | null; aData: number | null; bData: number | null }
export function compareRuns(a: SetRun, b: SetRun, items: SetItem[]): { rows: CompareRow[]; dCh: number | null; dData: number | null; sum: CompareSum } {
  const ids = [...new Set([...a.rows.map(r => r.itemId), ...b.rows.map(r => r.itemId)])]
  const d = (x: number | null | undefined, y: number | null | undefined) => (typeof x === 'number' && typeof y === 'number' ? y - x : null)
  const rows = ids.map(id => {
    const ra = a.rows.find(r => r.itemId === id) || null, rb = b.rows.find(r => r.itemId === id) || null
    return { itemId: id, ref: items.find(i => i.id === id)?.ref || '(törölt tétel)', a: ra, b: rb, dCh: d(ra?.ch, rb?.ch), dData: d(ra?.data, rb?.data) }
  })
  // B-043: csak a közös tételek számítanak – eltérő tételhalmazú (rész-) futtatások összesítője különben félrevezető
  const common = rows.filter(r => r.a && r.b && !r.a.error && !r.b.error)
  const pair = (k: 'ch' | 'data') => { const l = common.filter(r => typeof r.a![k] === 'number' && typeof r.b![k] === 'number'); return { a: avg(l.map(r => r.a![k])), b: avg(l.map(r => r.b![k])) } }
  const ch = pair('ch'), data = pair('data')
  const sum: CompareSum = { common: common.length, aCh: ch.a, bCh: ch.b, aData: data.a, bData: data.b }
  return { rows, dCh: common.length ? d(ch.a, ch.b) : null, dData: common.length ? d(data.a, data.b) : null, sum }
}
/** B-043: a választóban a futtatás tételszáma is látszik */
export const runOption = (r: SetRun, pct: (x: number | null | undefined) => string) => `${runLabel(r)} · ${r.n} tétel (${pct(r.ch)} / ${pct(r.data)})`
/** B-042: a labor felületén minden időpont helyi idő szerint (Europe/Budapest), „2026-12-04 13:34” alakban; az export időbélyege marad UTC (Z) */
export function localStamp(iso: string): string {
  const d = new Date(iso)
  if (!iso || Number.isNaN(d.getTime())) return iso || ''
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Budapest', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d).replace(',', '')
}
/** B-042: a tétel minősége – hang nélküli (szimulált) tételnél nincs hangadat: „–” */
export function itemQualityText(it: Pick<SetItem, 'hasAudio' | 'quality'>): string {
  if (!it.hasAudio) return '–'
  const q = it.quality
  return `${q.level} · ${q.seconds.toFixed(1)} s${q.speechDb !== null ? ` · ${q.speechDb} / ${q.noiseDb} dB` : ''}`
}
export const runLabel = (r: SetRun) => `${localStamp(r.at)} · ${r.recognizer === 'whisper' ? 'Whisper' : 'szimulátor'} · ${r.method} · ${r.version}${r.tags.length ? ' · ' + r.tags.join(', ') : ''}`

/* ---------- 6. alpont: ZIP-export / -import (WAV-ok + JSON) ---------- */
export const SET_FORMAT = 'molio-tesztkeszlet'
export const SET_FORMAT_VERSION = 1
export interface SetBundle { format: string; formatVersion: number; exportedAt: string; version: string; items: SetItem[]; runs: SetRun[] }
export function buildZip(items: SetItem[], runs: SetRun[], audio: Record<string, Uint8Array>, version: string): Uint8Array {
  const bundle: SetBundle = { format: SET_FORMAT, formatVersion: SET_FORMAT_VERSION, exportedAt: new Date().toISOString(), version, items, runs }
  const files: Record<string, Uint8Array> = { 'tesztkeszlet.json': strToU8(JSON.stringify(bundle, null, 1)) }
  // a WAV már tömörítetlen PCM – tárolás tömörítés nélkül (gyorsabb, a méret alig változna)
  for (const i of items) { const a = audio[i.id]; if (a) files[`hang/${i.id}.wav`] = a }
  const z: Zippable = {}
  for (const [k, v] of Object.entries(files)) z[k] = [v, { level: k.endsWith('.wav') ? 0 : 6 }]
  return zipSync(z)
}
const isItem = (x: unknown): x is SetItem => !!x && typeof x === 'object' && typeof (x as SetItem).id === 'string' && typeof (x as SetItem).ref === 'string' && Array.isArray((x as SetItem).tags)
export function parseZip(zip: Uint8Array): { items: SetItem[]; runs: SetRun[]; audio: Record<string, Uint8Array> } {
  const files = unzipSync(zip)
  const j = files['tesztkeszlet.json']
  if (!j) throw new Error('a csomagban nincs tesztkeszlet.json')
  const b = JSON.parse(strFromU8(j)) as SetBundle
  if (b.format !== SET_FORMAT) throw new Error('nem Molio tesztkészlet-csomag')
  const items = (b.items || []).filter(isItem).map(i => ({ ...i, expected: { ...emptyFacts(), ...(i.expected || {}) }, hasAudio: !!files[`hang/${i.id}.wav`] }))
  const audio: Record<string, Uint8Array> = {}
  items.forEach(i => { const a = files[`hang/${i.id}.wav`]; if (a) audio[i.id] = a })
  return { items, runs: Array.isArray(b.runs) ? b.runs.filter(r => r && typeof r.id === 'string' && Array.isArray(r.rows)) : [], audio }
}
/** import: azonos azonosítójú tétel / futtatás nem kettőződik (a meglévő marad) */
export function mergeById<T extends { id: string }>(cur: T[], add: T[]): { list: T[]; added: number } {
  const have = new Set(cur.map(x => x.id))
  const nw = add.filter(x => !have.has(x.id))
  return { list: [...cur, ...nw], added: nw.length }
}

/* ---------- B-038: a próbanapló összefésülése (helyi, tartós napló + központi KV-napló) ---------- */
/** a helyi bejegyzés az elsődleges (benne van a szimuláció és a hang nélküli adatok is); a központi naplóból csak a helyben nem szereplő próbák jönnek; újabb elöl */
export function mergeTrials<T extends { id: string; at: string }>(local: T[], central: T[]): T[] {
  const have = new Set(local.map(t => t.id))
  return [...local, ...central.filter(t => t && t.id && !have.has(t.id))].sort((a, b) => (b.at || '').localeCompare(a.at || ''))
}
/** a tartósan őrzött helyi próbanapló felső határa (a böngésző tárhelyének kímélése; a legrégebbi esik ki) */
export const LOCAL_LOG_MAX = 2000
/** a próba tárolható (strukturáltan klónozható) másolata – a Vue reaktív burka nélkül */
export const plain = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T

/* ---------- 3. alpont: egy tétel felismertetése a Workerrel (bemenet: hang, kimenet: szöveg – a felismerő modul határa) ---------- */
export async function whisperOnce(wav: Uint8Array, o: { prompt: string; vad: boolean; device: string; timeoutMs?: number; fetchImpl?: typeof fetch }): Promise<{ text: string; error?: string }> {
  const ac = new AbortController(), to = setTimeout(() => ac.abort(), o.timeoutMs ?? 15000)
  try {
    const r = await (o.fetchImpl || fetch)('/api/diktalas/atiras', { method: 'POST', cache: 'no-store', body: wav as unknown as BodyInit, signal: ac.signal, headers: { 'content-type': 'audio/wav', 'x-molio-prompt': encodeURIComponent(o.prompt), 'x-molio-device': o.device, 'x-molio-vad': o.vad ? '1' : '0' } })
    const raw = await r.text().catch(() => '')
    let j: { ok?: boolean; text?: string; error?: string; limited?: boolean; tooShort?: boolean } | null = null
    try { j = raw ? JSON.parse(raw) : null } catch { j = null }
    if (!r.ok || !j?.ok) return { text: '', error: workerFailReason(r.status, j, raw) }
    return { text: String(j.text || '').trim() }
  } catch (e) {
    return { text: '', error: clientFailReason(fetchFailKind(e), e) }
  } finally { clearTimeout(to) }
}
