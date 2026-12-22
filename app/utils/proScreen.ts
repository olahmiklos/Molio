// B-152: a szakmai összefoglaló szűrése – a megválaszolatlan („Tisztázandó”) tétel sem a kérésbe, sem a válaszból nem kerülhet be,
// és (B-107) az AI nem mondhat olyan fogat, amely a forrásból nem vezethető le. Tiszta, tesztelhető függvények.
import { norm } from './dates'
import { allowedTeeth } from './v221'
import type { TreatmentType } from './types'

/** a megválaszolatlan, kezelést érintő tétel: az elhangzott szöveg és a kezeléstípusai */
export interface HeldOp { heard: string; typeIds: string[] }
export interface ProScreenSrc { dictated: string; facts: string[]; teeth: number[] }

const clean = (s: string) => norm(s).replace(/[^a-z0-9]+/g, ' ').trim()
const sentencesOf = (t: string) => String(t || '').split(/(?<=[.!?])\s+/).map(s => s.trim()).filter(Boolean)

/** a diktálásból a megválaszolatlan tétel tagmondata kimarad; ha a tagmondatban elvégzett tétel foga is elhangzik, marad (a válasz szűrése véd) */
export function stripHeld(dictated: string, held: HeldOp[], doneTeeth: number[]): string {
  const heard = held.filter(h => h.typeIds.length).map(h => clean(h.heard)).filter(h => h.length >= 4)
  if (!heard.length) return dictated
  const drop = (c: string) => {
    const n = clean(c)
    return !!n && heard.some(h => n.includes(h) || (n.length >= 8 && h.includes(n))) && !allowedTeeth(c).some(t => doneTeeth.includes(t))
  }
  return sentencesOf(dictated).map(s => {
    const parts = s.split(/([,;]\s*)/)
    const kept = parts.filter((_, i) => i % 2 === 0).filter(c => !drop(c))
    if (kept.length === Math.ceil(parts.length / 2)) return s
    const t = kept.join(', ').trim().replace(/[.!?,;]+$/, '')
    return t ? t + '.' : ''
  }).filter(Boolean).join(' ')
}

/** a kezeléstípus kulcsszótövei (pl. „gyokerkezel”) */
const stemsOf = (ids: string[], types: Pick<TreatmentType, 'id' | 'kw'>[]) => ids.flatMap(id => (types.find(t => t.id === id)?.kw || []).map(k => clean(k)).filter(k => k.length >= 5))

/**
 * A válasz mondatai közül kiesik, amelyik a forrásban nem szereplő fogat vagy a megválaszolatlan tétel műveletét mondja.
 * Ha emiatt egy elvégzett tétel is kimaradna, a tényrész „Elvégzett kezelés” sorai kerülnek a megmaradt szöveg elé.
 */
export function screenProText(text: string, src: ProScreenSrc, held: HeldOp[], types: Pick<TreatmentType, 'id' | 'kw'>[]): { text: string; removed: string[] } {
  const source = [src.dictated, ...src.facts].join('. ')
  const okTeeth = new Set([...src.teeth, ...allowedTeeth(src.dictated), ...src.facts.flatMap(f => allowedTeeth(f))])
  const nSource = clean(source)
  const heldStems = stemsOf(held.flatMap(h => h.typeIds), types).filter(k => !nSource.includes(k))
  const removed: string[] = [], kept: string[] = []
  for (const s of sentencesOf(text)) {
    const n = clean(s)
    if (allowedTeeth(s).some(t => !okTeeth.has(t)) || heldStems.some(k => n.includes(k))) removed.push(s); else kept.push(s)
  }
  if (!removed.length) return { text, removed }
  const said = new Set(kept.flatMap(s => allowedTeeth(s)))
  const lost = !kept.length || src.teeth.some(t => !said.has(t))
  const facts = lost ? src.facts.filter(f => /^Elvégzett kezelés:/.test(f)).map(f => f.replace(/^Elvégzett kezelés:\s*/, '')) : []
  return { text: [facts.length ? 'Elvégzett kezelés: ' + facts.join(' ') : '', ...kept].filter(Boolean).join(' '), removed }
}
