// B-035 / B-031 (demó v2.8a): a kinyert fogászati adatok listája, száma és felsorolása – függőség nélküli segédfüggvények (a v26 és a v28 is használja)
import type { Facts } from './dict/train'

/** a szöveg fogászati adatai (a betanítás / labor kategóriái szerint) – a hívó adja: normalizálás + szóhatár-javítás + értelmező */
export type FactsFn = (text: string) => Facts
const CATS = ['fogszám', 'felszín', 'művelet', 'anyag', 'mennyiség'] as const
/** a kinyert tételek egy listában („fogszám:36”, „mennyiség:polir=5”) */
export function factList(f: Facts): string[] { return CATS.flatMap(c => f[c].map(v => `${c}:${v}`)) }
export const factCount = (f: Facts) => factList(f).length
/** a kinyert tételek felsorolása a választás okához: „fogszám 16, 36; művelet tomes” */
export function factSummary(f: Facts): string {
  const p = CATS.filter(c => f[c].length).map(c => `${c} ${f[c].join(', ')}`)
  return p.length ? p.join('; ') : 'nincs kinyert adat'
}
/** B-031: a két forrásban egyezően szereplő adat elveszett-e az összefésült szövegből */
export function lostAgreed(w: Facts, b: Facts, merged: Facts): string[] {
  const lb = new Set(factList(b)), lm = new Set(factList(merged))
  return factList(w).filter(x => lb.has(x) && !lm.has(x))
}

