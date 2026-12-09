// Demó v2.12b – gyűjtő v2.12 2. pont (parodontális státusz: demóadatok, beállítás) és 3. pont (kevesebb szöveg a felületen: kivételalapú megjelenítés).
// Tiszta, tesztelhető függvények.
import type { DB, Patient } from './types'
import { addDays, today, uid } from './dates'
import { demoPerio, type PerioExam } from './perio'

/* ---------- 2. pont: parodontális státusz ---------- */
export const perioOn = (db: DB) => db.settings.perioEnabled !== false
/** a páciens parodontális státuszai, időrendben (a legutóbbi a végén) */
export const perioOf = (db: DB, pid: string): PerioExam[] => (db.perio || []).filter(e => e.patientId === pid).sort((a, b) => a.date.localeCompare(b.date))
/** a hiányzó (és hídtag) fogak a legutóbbi fogazati státuszból – a parodontális felvételből kimaradnak */
export function missingTeeth(p: Patient | undefined): number[] {
  if (!p) return []
  const st = p.statuses.filter(s => s.dentition === p.dentition).reduce<Patient['statuses'][number] | undefined>((b, s) => (!b || s.date >= b.date ? s : b), undefined)
  return Object.entries(st?.teeth || {}).filter(([, l]) => l.includes('hianyzik') || l.includes('hidtag')).map(([n]) => Number(n)).sort((a, b) => a - b)
}
/** demó: kitalált parodontális státuszok – Kovács Máriánál kettő (az összevetéshez), Horváth Júliánál egy */
export function demoPerioExams(db: DB, t0 = today()): PerioExam[] {
  const out: PerioExam[] = []
  const byName = (n: string) => db.patients.find(p => p.name === n)
  const km = byName('Kovács Mária'), hj = byName('Horváth Júlia')
  if (km) {
    const miss = missingTeeth(km)
    out.push({ id: uid(), patientId: km.id, date: addDays(t0, -380), doctorId: km.doctorId ?? null, recordId: null, missing: miss, teeth: demoPerio(11, miss, { deepTeeth: [16, 26, 46, 31], bopRate: 0.12, mob: { 31: 1 } }) })
    out.push({ id: uid(), patientId: km.id, date: addDays(t0, -190), doctorId: km.doctorId ?? null, recordId: null, missing: miss, teeth: demoPerio(11, miss, { deepTeeth: [26, 46, 31, 36], worse: 1, bopRate: 0.06, mob: { 31: 2 } }) })
  }
  if (hj) {
    const miss = missingTeeth(hj)
    out.push({ id: uid(), patientId: hj.id, date: addDays(t0, -120), doctorId: hj.doctorId ?? null, recordId: null, missing: miss, teeth: demoPerio(5, miss, { deepTeeth: [36, 47], bopRate: 0.15 }) })
  }
  return out
}
/** a parodontális adatok és a beállítás pótlása (a meglévő adat nem változik) */
export function ensureV212b(db: DB): DB {
  if (!db.perio) db.perio = demoPerioExams(db)
  if (db.settings.perioEnabled === undefined) db.settings.perioEnabled = true
  return db
}

/* ---------- 3. pont: kevesebb szöveg a felületen ---------- */
/** a raktár alapnézete (G2): csak a teendőt igénylő anyagok – rendelendő (piros / sárga határidő, 10% alatt, készlet-eltérés), késik / kevés a rendelés, 30 napon belül lejáró tétel */
export function needsAction(r: { level: 'red' | 'yellow' | 'green'; low?: boolean; neg?: boolean; ordState?: string; expiring?: boolean }): boolean {
  return r.level !== 'green' || !!r.low || !!r.neg || r.ordState === 'short' || r.ordState === 'late' || !!r.expiring
}
/** a sterilizálás alapnézete (H1): a mai nap és az utolsó 7 nap; a régebbiek „Továbbiak” mögött.
 * B-060: a 30 napon belüli sikertelen (teendőt igénylő) ciklus mindig az alapnézetben marad (kiemelve), akkor is, ha 7 napnál régebbi. */
export function recentCycles<T extends { date: string; ok?: boolean }>(list: T[], t0 = today(), days = 7, failDays = 30): { recent: T[]; older: T[] } {
  const from = addDays(t0, -days), fromFail = addDays(t0, -failDays)
  const inRecent = (c: T) => c.date >= from || (c.ok === false && c.date >= fromFail)
  return { recent: list.filter(inRecent), older: list.filter(c => !inRecent(c)) }
}
