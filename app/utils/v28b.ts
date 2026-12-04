// Demó v2.8b – tiszta függvények (tesztelhetők):
// v2.8 gyűjtő 1. pont: a C módszer futtatásai rögzített változat-sorrendben, eltérő Whisper-beállítással (a Whisper ugyanarra a hangra és beállításra determinisztikus);
// v2.8 gyűjtő 5. pont: szöveges diktálás-szimulátor – ugyanaz a feldolgozás, mint valódi diktálásnál, Worker-hívás nélkül.
// Ez a fájl szándékosan nem importál semmit a böngészős tárolókból (store), és nem hív hálózatot.
import { decideText, clampRuns, type MergeMethod } from './v26'
import { abbreviateUnits } from './dict/quality'
import type { FactsFn } from './facts'

/* ---------- v2.8 1. pont: a C futtatásainak változatai ---------- */
/** a változat azonosítója (a naplóban és az összesítőben ezzel csoportosítunk) */
export type CVariantId = 'alap' | 'vadki' | 'beam10' | 'szamnev' | 'prefixfog'
export interface CVariant {
  id: CVariantId
  /** a labor és a napló megjelenített neve */
  name: string
  /** rövid leírás a laborban */
  hint: string
  /** a beszédészlelés felülírása (undefined: a jelenlegi beállítás) – a „vad ki” változat a jelenlegi értékkel ellentétesre vált, így bekapcsolt alapnál kikapcsol */
  vadFlip?: boolean
  /** beam search szélessége (a Workers AI alapértéke 5; undefined: nem küldjük, az alap marad) */
  beam?: number
  /** más szakszó-szöveg (initial_prompt) – a szakszó-szöveg nélküli változat a felhasználói döntés szerint nem szerepel */
  prompt?: 'szamnev'
  /** a kimenet elejére kerülő szöveg (Whisper `prefix`) – fogszámmal kezdődő diktálásnál segíthet */
  prefix?: string
}
/**
 * A változatok listája EGY helyen (v2.8 1. pont, felhasználói döntés 2026-12-04: a gyűjtő javasolt sorrendje).
 * A futtatások ebben a sorrendben mennek: 3 futtatásnál az első három, 5-nél mind az öt. A laborban a 2–5. változat egyenként ki is kapcsolható.
 */
export const C_VARIANTS: readonly CVariant[] = [
  { id: 'alap', name: '1 – jelenlegi beállítás', hint: 'a labor fenti beállításai (szakszó-szöveg, vad), beam_size alap (5)' },
  { id: 'vadki', name: '2 – vad ki', hint: 'beszédészlelés (vad_filter) kikapcsolva (ha a jelenlegi beállításban ki van kapcsolva, akkor bekapcsolva)', vadFlip: true },
  { id: 'beam10', name: '3 – beam_size 10', hint: 'nagyobb beam search (beam_size = 10)', beam: 10 },
  { id: 'szamnev', name: '4 – számnevas szakszó-szöveg', hint: 'más szakszó-szöveg: a fogszámokat számnévvel felsoroló rövid szöveg', prompt: 'szamnev' },
  { id: 'prefixfog', name: '5 – prefix „Fog”', hint: 'prefix = „Fog” (fogszámmal kezdődő diktálásnál)', prefix: 'Fog' },
]
export const C_VARIANT_IDS = C_VARIANTS.map(v => v.id)
/** a Workers AI Whisper beam_size alapértéke (a Cloudflare leírása szerint) */
export const WHISPER_DEFAULT_BEAM = 5

const TENW = ['', 'tizen', 'huszon', 'harminc', 'negyven']
const UNW = ['', 'egy', 'kettő', 'három', 'négy', 'öt', 'hat', 'hét', 'nyolc']
/** 4. változat: a fogszámokat számnévvel felsoroló rövid szakszó-szöveg (minden maradó fog, FDI-sorrendben) */
export function numeralToothPrompt(): string {
  const q = [1, 2, 3, 4].map(k => [1, 2, 3, 4, 5, 6, 7, 8].map(u => `${TENW[k]}${UNW[u]}`).join(', '))
  return `Fogorvosi kezelés diktálása, fogszámok számnévvel. Fog ${q.join('; fog ')}. Például: fog harminchat, fog huszonhat, fog tizenhat.`
}

/** egy futtatás tényleges paraméterei (a Workerre küldve és a naplóba írva) */
export interface CRunParams { id: CVariantId; name: string; vad: boolean; beam: number | null; prompt: string; promptKind: 'alap' | 'számnév'; prefix: string }
/** a paraméterek szöveges alakja a naplóhoz / exporthoz */
export function paramsText(p: CRunParams): string {
  return `vad_filter=${p.vad ? 'be' : 'ki'} · beam_size=${p.beam ?? WHISPER_DEFAULT_BEAM + ' (alap)'} · szakszó-szöveg=${p.promptKind} (${p.prompt.length} kar.) · prefix=${p.prefix ? '„' + p.prefix + '”' : '–'}`
}
/**
 * a C módszer futtatási terve: n futtatás (2–5) a változatok rögzített sorrendjében.
 * `active`: a laborban bekapcsolt változatok (az 1. mindig bekapcsolt); ha kevesebb aktív változat van, mint n, a futtatások száma ennyire csökken.
 */
export function cRunPlan(n: number | undefined, base: { vad: boolean; prompt: string }, active?: readonly string[]): CRunParams[] {
  const want = clampRuns(n)
  const on = C_VARIANTS.filter(v => v.id === 'alap' || !active || active.includes(v.id))
  return on.slice(0, want).map(v => {
    const vad = v.vadFlip ? !base.vad : base.vad
    const name = v.vadFlip && !base.vad ? '2 – vad be (a jelenlegi ki)' : v.name
    const prompt = v.prompt === 'szamnev' ? numeralToothPrompt() : base.prompt
    return { id: v.id, name, vad, beam: v.beam ?? null, prompt, promptKind: v.prompt === 'szamnev' ? 'számnév' : 'alap', prefix: v.prefix || '' }
  })
}

/* ---------- v2.8 5. pont: szöveges diktálás-szimulátor ---------- */
export const SIM_SOURCE = 'szimuláció' as const
export type SimMethod = Extract<MergeMethod, 'A' | 'B'>
export interface SimInput { whisper: string; browser: string; method: SimMethod; /** tartalékra váltás (a labor kapcsolója szerint) */ fallback: boolean; facts?: FactsFn; extra?: (w: string) => boolean }
/** a szimuláció eredménye – ugyanazok a mezők, mint a valódi diktálás eredményében (DictResult), így a labor és a kezelés ugyanúgy dolgozza fel */
export interface SimResult {
  text: string; recognizer: 'whisper' | 'browser' | 'none'; live: string; seconds: number; noSpeech: boolean; fallback: boolean; differs: boolean
  whisper: string; browserFinal: string; methodOut: string; runs: string[]; wouldFallback: boolean; overridden: boolean; pick: string; fromBrowser: number | null
  source: typeof SIM_SOURCE
}
/**
 * a valódi diktálás döntési lánca (voice store: transcribeRaw → decideText → abbreviateUnits), felvétel és Worker nélkül.
 * Nincs felvétel, ezért a hossz 0 s (a felvétel hosszához mért sűrűség-vizsgálat kimarad); ha csak böngészős szöveg van, az lesz a végső (mint a böngészős felismerőnél).
 */
export function simulate(i: SimInput): SimResult {
  const w = (i.whisper || '').trim(), b = (i.browser || '').trim()
  const common = { live: b, seconds: 0, whisper: w, browserFinal: b, runs: w ? [w] : [], source: SIM_SOURCE }
  if (!w && !b) return { ...common, text: '', recognizer: 'none', noSpeech: true, fallback: false, differs: false, methodOut: '', wouldFallback: false, overridden: false, pick: 'nincs szöveg', fromBrowser: null }
  if (!w) {
    // a böngésző felismerője egyedül (a valódi diktálásban: Whisper nélkül a böngésző szövege, rövidített mértékegységgel)
    return { ...common, text: abbreviateUnits(b), recognizer: 'browser', noSpeech: false, fallback: false, differs: false, methodOut: b, wouldFallback: false, overridden: false, pick: `${i.method}: csak a böngésző szövege van – az lesz a végső`, fromBrowser: null }
  }
  const dec = decideText({ runs: [w], browser: b, method: i.method, seconds: 0, fallback: i.fallback, facts: i.facts, extra: i.extra })
  const fellBack = i.fallback && dec.wouldFallback
  const text = dec.text ? abbreviateUnits(dec.text) : ''
  return { ...common, text, recognizer: dec.recognizer, noSpeech: dec.recognizer === 'none', fallback: fellBack, differs: dec.differs, methodOut: dec.methodOut, wouldFallback: dec.wouldFallback, overridden: dec.overridden, pick: dec.pick, fromBrowser: dec.fromBrowser }
}
/** a szimulált próba nem számít az összesítő átlagaiba (5. pont 6.) */
export const isSimulated = (t: { source?: string }) => t.source === SIM_SOURCE
