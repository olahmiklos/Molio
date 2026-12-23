// Mérce – az elem értékelésének szabályai (gyűjtő v2.27 1. pont). Tiszta függvények, a regressziós teszt is ezt használja.
import type { Case, Want } from './gen'

export interface Got { tooth: number | null; type: string }
export interface Score { fix: boolean; base: (id: string) => string; isVariant: (id: string) => boolean }
/** 2.: díjlista-változat elvárásánál a pontos változat számít; alaptípus-elvárásnál bármely változata. A régi számolás az alaptípust veti össze. */
export function typeOk(sc: Score, got: string, want: string): boolean {
  if (!sc.fix) return sc.base(got) === want
  return sc.isVariant(want) ? got === want : sc.base(got) === want
}
/** a művelet-elem helyes-e: javaslat a fogán; elvégzett a fogán; 1.: fog nélküli elvárás a generált készleten fog nélkül helyes (a régin kérdést vár) */
export function opOk(sc: Score, c: Pick<Case, 'toothless'>, w: Extract<Want, { k: 'op' }>, done: (Got & { used?: boolean })[], sug: Got[]): boolean {
  if (w.next) return sug.some(g => g.tooth === w.tooth && typeOk(sc, g.type, w.type))
  if (w.tooth !== null) return done.some(d => d.tooth === w.tooth && typeOk(sc, d.type, w.type) && (d.used = true))
  if (sc.fix && c.toothless === 'helyes') return done.some(d => d.tooth === null && typeOk(sc, d.type, w.type))
  return false
}
/** a téves tétel szűrője: az elvégzett tétel megfelel-e valamely kimondott műveletnek */
export function doneWanted(sc: Score, ops: Extract<Want, { k: 'op' }>[], d: Got): boolean {
  return ops.some(w => !w.next && w.tooth !== null && w.tooth === d.tooth && typeOk(sc, d.type, w.type)) || ops.some(w => w.tooth === null && d.tooth === null && typeOk(sc, d.type, w.type))
}
export const CAUSES = ['kezelés nem lett tétel', 'jó kezelés más fogon', 'jó fogon más kezelés', 'elvégzett ↔ javaslat csere', 'anyag nem lett'] as const
export type Cause = typeof CAUSES[number]
/** 3.: a szótlan veszteség oka */
export function silentCause(sc: Score, w: Want, done: Got[], sug: Got[]): Cause {
  if (w.k !== 'op') return 'anyag nem lett'
  const same = (g: Got) => sc.base(g.type) === sc.base(w.type)
  if ((w.next ? done : sug).some(g => same(g) && (w.tooth === null || g.tooth === w.tooth))) return 'elvégzett ↔ javaslat csere'
  const pool = w.next ? sug : done
  if (pool.some(same)) return 'jó kezelés más fogon'
  if (w.tooth !== null && pool.some(g => g.tooth === w.tooth)) return 'jó fogon más kezelés'
  return 'kezelés nem lett tétel'
}
