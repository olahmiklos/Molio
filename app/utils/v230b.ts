// Demó v2.30b – gyűjtő v2.30 2. pont (2.–8. alpont): kevesebb kérdés, gyorsabb lezárás – a program előbb következtet, csak utána kérdez.
// Szabályalapú következtetés (nem új AI-funkció). Minden kérdés nélkül bekerült érték látható „következtetve” jelölést kap és egy koppintással visszavonható.
import type { AskRule } from './v230'
import type { TreatmentType } from './types'
import { fitsToothScope, scopeAgeWarn, toothScopeOf } from './toothScope'

/** egy kérdés nélkül bekerült (következtetett) érték */
export interface InferMark {
  /** egyedi kulcs: 'terv:…' (előjegyzés), 'tanult:…' (tanult válasz), 'anyag:…' (anyag a kezelés egyetlen illő tételéhez) */
  key: string
  kind: 'fog' | 'kov' | 'fokozat' | 'anyag'
  src: 'előjegyzés' | 'tanult válasz' | 'kezelés tétele'
  label: string
  /** az érintett tételek („fog:típus”, javaslatnál „next:fog:típus”) – a mérce a téves következtetést ezen méri */
  pairs: string[]
  /** visszavonáskor törlendő válasz (a tanult / előjegyzésből adott válasz helye) */
  undo?: { askTooth?: string[]; wiseGrade?: string }
}
const nrm = (s: string) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')

/** 4.: a tanulható kérdéstípusok (a kérdéskulcs előtagja) */
export const LEARN_QTYPES = ['fog?', 'kov?', 'fokozat?'] as const
export const qtypeOf = (key: string) => key.split(':')[0]!
export const learnable = (key: string) => (LEARN_QTYPES as readonly string[]).includes(key.split(':')[0]!)
/** ugyanaz a helyzet: ugyanaz a kérdéstípus és ugyanaz a hallott alak (normalizálva, írásjelek nélkül) */
export const heardKey = (heard: string) => nrm(heard).replace(/[^a-z0-9]+/g, ' ').trim()
export const answerKey = (qtype: string, heard: string) => `${qtype}|${heardKey(heard)}`
/** 2 egyezés kell a tanuláshoz */
export const LEARN_MIN = 2

/** 4.: a válasz rögzítése – egyező válasz: számláló +1 (2-nél automatikus); eltérő válasz: újrakezdés (két eltérő válasznál nem tanul) */
export function learnAnswer(list: AskRule[], qtype: string, heard: string, answer: string, label: string, now = new Date().toISOString(), branch?: string): AskRule | null {
  const hk = heardKey(heard); if (!hk || !answer) return null
  const key = answerKey(qtype, heard), ex = list.find(r => r.key === key)
  if (!ex) { const r: AskRule = { id: 'a' + Math.random().toString(36).slice(2, 9), key, qtype, heard: hk, answer, label, count: 1, stage: 'javaslat', created: now, ...(branch ? { branch } : {}) }; list.push(r); return r }
  if (ex.stage === 'felfuggesztve' && ex.answer === answer) return ex
  if (ex.answer === answer) { ex.count++; ex.label = label; if (ex.count >= LEARN_MIN) ex.stage = 'auto' } else { ex.answer = answer; ex.label = label; ex.count = 1; ex.stage = 'javaslat'; ex.corrected = (ex.corrected || 0) + 1 }
  ex.lastUsed = now
  return ex
}
/** a tanult válasz (csak legalább 2 egyező válasz után, felfüggesztett szabály nélkül) */
export function learnedAnswer(list: AskRule[], qtype: string, heard: string): AskRule | null {
  const r = list.find(v => v.key === answerKey(qtype, heard))
  return r && r.stage === 'auto' && r.count >= LEARN_MIN ? r : null
}
/** a visszavont tanult válasz felfüggesztése (nem alkalmazza újra, amíg a felhasználó újra kétszer ugyanazt nem válaszolja) */
export function suspendAnswer(list: AskRule[], qtype: string, heard: string): void {
  const r = list.find(v => v.key === answerKey(qtype, heard)); if (r) { r.stage = 'javaslat'; r.count = 0; r.corrected = (r.corrected || 0) + 1 }
}

/** 2.: az előjegyzett fog kérdés nélkül csak akkor kerül be, ha a kezeléshez illő fogtípus (díjlista érvényességi adata, a páciens kora) is ezt adja */
export function planToothFits(types: TreatmentType[], typeId: string, tooth: number, age: number | null, ageLimit = 14): boolean {
  const sc = toothScopeOf(types, typeId)
  if (!fitsToothScope(sc, tooth)) return false
  return !scopeAgeWarn(sc, age, ageLimit)
}
/** 2.: a lehetséges fogak szűkítése az előjegyzéssel – 2–3 illő előjegyzett fog: ezek a válaszgombok (a teljes lista helyett) */
export function narrowTeeth(types: TreatmentType[], typeIds: string[], planned: number[]): number[] | null {
  const fit = [...new Set(planned)].filter(n => typeIds.every(id => fitsToothScope(toothScopeOf(types, id), n)))
  return fit.length >= 2 && fit.length <= 3 ? fit : null
}
/** „Anyag tétel nélkül” (A változat): az anyag illik-e a kezeléshez (a kezeléstípus – vagy alaptípusa – csomagjában szerepel) */
export function matFitsType(types: TreatmentType[], typeId: string, item: string): boolean {
  const t = types.find(v => v.id === typeId); if (!t) return false
  const base = t.variantOf ? types.find(v => v.id === t.variantOf) : undefined
  return [...(t.mats || []), ...(base?.mats || [])].some(l => l.item === item)
}
/** a kezelés tételei közül azok, amelyekhez a sor (valamely) anyaga illik – pontosan egy esetén oda kerül („következtetve”) */
export function matTargets(types: TreatmentType[], typeIds: string[], mats: string[]): string[] {
  if (!mats.length) return []
  return [...new Set(typeIds)].filter(id => mats.some(m => matFitsType(types, id, m)))
}
/** 7.: a kérdésblokk tetején megjelenő összesítő („2 adat a mai előjegyzésből”) */
export function inferSummary(marks: InferMark[]): string {
  if (!marks.length) return ''
  const by = (s: InferMark['src']) => marks.filter(m => m.src === s).length
  const parts = [by('előjegyzés') && `${by('előjegyzés')} adat a mai előjegyzésből`, by('tanult válasz') && `${by('tanult válasz')} adat a tanult válaszokból`, by('kezelés tétele') && `${by('kezelés tétele')} anyag a kezelés tételéhez`].filter(Boolean)
  return parts.join(', ') + ' – következtetve, visszavonható'
}
