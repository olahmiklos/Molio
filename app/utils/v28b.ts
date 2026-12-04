// Demó v2.9 – tiszta függvények (tesztelhetők):
// (a v2.8 1. pont C-változatai a v2.9 gyűjtő 5. pontja szerint megszűntek)
// v2.8 gyűjtő 5. pont: szöveges diktálás-szimulátor – ugyanaz a feldolgozás, mint valódi diktálásnál, Worker-hívás nélkül.
// Ez a fájl szándékosan nem importál semmit a böngészős tárolókból (store), és nem hív hálózatot.
import { decideText, type MergeMethod } from './v26'
import { abbreviateUnits } from './dict/quality'
import type { FactsFn } from './facts'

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
