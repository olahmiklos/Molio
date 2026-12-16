// Demó v2.20 – gyűjtő v2.20 1. pont: a demóadatok két gombja (csak a teszt ágon): „Üres indulás” és „Feltöltés véletlenszerű kezelésekkel”.
// Tiszta függvények a böngészőben tárolt adatbázison; más eszköz adatait nem érinti. Kitalált mintaadat, szabályalapú – AI-funkció nincs benne.
import { addDays, fromMin, toMin, today, uid } from './dates'
import type { Appointment, DB, Doctor, Patient, PlannedItem, Surface } from './types'
import { bufferFor } from './logic'
import { isWorking, periodsOn } from './schedule'
import { recalcAppt } from './v22'

/** „Üres indulás”: időpont, kezelés és minden hozzájuk kötődő adat nélkül; a páciensek törzsadatai, az egészségügyi figyelmeztetések, a beosztás,
 * a beállítások, a saját anyagok / díjtételek és a tanult javítások megmaradnak; a raktár a kiinduló mintakészleten (`fresh`: friss mintaadatok) */
export function emptyDemo(db: DB, fresh: DB, at = new Date().toISOString()): DB {
  Object.assign(db, { appointments: [], records: [], deleted: [], drafts: [], suggestions: [], recallSnoozes: [], recallInvites: [], informs: [], consents: [], invoices: [], events: [], attachments: [], phoneTasks: [], perio: [] })
  db.patients.forEach(p => { p.statuses = [] })
  if (db.schedule) db.schedule.overrideLog = []
  resetStock(db, fresh)
  db.demoState = { kind: 'empty', at }
  return db
}
/** a mintaanyagok készlete, ára és gyártási tételei a kiinduló állapotra; a saját anyagokra a kezelések levonása visszakerül */
function resetStock(db: DB, fresh: DB) {
  const t0 = today(), own = new Set(db.items.filter(i => !fresh.items.some(f => f.id === i.id)).map(i => i.id))
  db.items.filter(i => own.has(i.id)).forEach(i => { i.stock -= db.movements.filter(m => m.item === i.id && m.recordId).reduce((s, m) => s + m.qty, 0) })
  db.movements = db.movements.filter(m => own.has(m.item) && !m.recordId)
  db.lots = db.lots.filter(l => own.has(l.item)).concat(fresh.lots.filter(l => db.items.some(i => i.id === l.item)))
  fresh.items.forEach(f => {
    const it = db.items.find(i => i.id === f.id); if (!it) return
    it.stock = f.stock; it.price = f.price; if (f.lastPrice !== undefined) it.lastPrice = f.lastPrice
    const ls = fresh.lots.filter(l => l.item === f.id)
    if (ls.length) ls.forEach(l => db.movements.push({ id: uid(), item: f.id, date: l.received, qty: l.qty, kind: 'in', note: 'Nyitókészlet', unitPrice: l.unitPrice, avgAfter: f.price, lot: l.lot, expiry: l.expiry }))
    else db.movements.push({ id: uid(), item: f.id, date: addDays(t0, -30), qty: f.stock, kind: 'in', note: 'Nyitókészlet', unitPrice: f.price, avgAfter: f.price })
  })
  db.orders = fresh.orders.filter(o => o.lines.every(l => db.items.some(i => i.id === l.item)))
}

/* ---------- véletlenszerű előjegyzések ---------- */
interface Pick { typeId: string; teeth?: number[]; surf?: Surface[][]; w: number }
const POST = [14, 15, 16, 17, 24, 25, 26, 27, 34, 35, 36, 37, 44, 45, 46, 47]
const ADULT: Pick[] = [
  { typeId: 'kontroll', w: 2 }, { typeId: 'fogko', w: 3 }, { typeId: 'opg', w: 1 }, { typeId: 'fluoridalas', w: 1 },
  { typeId: 'tomes', teeth: POST, surf: [['O'], ['M', 'O'], ['O', 'D'], ['M', 'O', 'D']], w: 6 }, { typeId: 'tomes', teeth: [11, 12, 21, 22], surf: [['M'], ['D'], ['V']], w: 1 },
  { typeId: 'gyoker', teeth: [14, 16, 24, 26, 36, 46, 47], w: 2 }, { typeId: 'korona', teeth: [11, 16, 21, 26, 36, 46], w: 2 }, { typeId: 'huzas', teeth: [14, 17, 24, 27, 37, 47], w: 1 }, { typeId: 'to04', teeth: [16, 26, 36, 46], w: 1 },
]
const YOUNG: Pick[] = [{ typeId: 'kontroll', w: 2 }, { typeId: 'fogko', w: 1 }, { typeId: 'fluoridalas', w: 2 }, { typeId: 'sz05', teeth: [16, 26, 36, 46], w: 3 }, { typeId: 'tomes', teeth: [16, 26, 36, 46], surf: [['O']], w: 2 }]
const MILK: Pick[] = [{ typeId: 'kontroll', w: 2 }, { typeId: 'fluoridalas', w: 2 }, { typeId: 'tomes', teeth: [54, 55, 64, 65, 74, 75, 84, 85], surf: [['O'], ['M', 'O'], ['O', 'D']], w: 3 }, { typeId: 'ss02', teeth: [54, 64, 74, 84], w: 1 }]
export const RANDOM_DAYS = 28
const ageOf = (p: Patient, t0: string) => Number(t0.slice(0, 4)) - Number((p.birth || '').slice(0, 4) || 0) - (t0.slice(5) < (p.birth || '').slice(5) ? 1 : 0)

/** a foglalás szabad-e: az orvos rendel, és sem az orvosnál, sem a páciensnél, sem a rendelőben nincs átfedés (ráhagyással) */
function isFree(db: DB, d: Doctor, room: string, patientId: string, date: string, start: number, dur: number, buffer: number): boolean {
  if (!isWorking(db, d.id, date, fromMin(start), dur + buffer)) return false
  const e = start + dur + buffer
  return !db.appointments.some(a => a.date === date && (a.doctorId === d.id || a.patientId === patientId || a.roomId === room) && !(e <= toMin(a.start) || toMin(a.start) + a.dur + (a.buffer || 0) <= start))
}
export interface RandomResult { count: number; later: number; skipped: number }
/** minden pácienshez 2–4 előjegyzett kezelés a következő 4 hétre (ha nem fér el, későbbi szabad napra); az orvosok között körben elosztva */
export function fillRandom(db: DB, fresh: DB, rnd: () => number = Math.random): RandomResult {
  emptyDemo(db, fresh)
  const t0 = today(), int = (n: number) => Math.floor(rnd() * n), shuffle = <T,>(l: T[]) => { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = int(i + 1); [a[i], a[j]] = [a[j]!, a[i]!] } return a }
  const days = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => addDays(t0, from + i))
  const near = days(1, RANDOM_DAYS), far = days(RANDOM_DAYS + 1, 365)
  const docs = shuffle(db.doctors.filter(d => d.active !== false && [...near, ...far].some(x => periodsOn(db, 'doctor', d.id, x).length)))
  const res: RandomResult = { count: 0, later: 0, skipped: 0 }
  if (!docs.length) return res
  let turn = 0
  for (const p of shuffle(db.patients)) {
    const pool = (p.dentition === 'primary' ? MILK : ageOf(p, t0) < 18 ? YOUNG : ADULT).filter(x => db.types.some(t => t.id === x.typeId && !t.off))
    if (!pool.length) { res.skipped++; continue }
    const used = new Set<number>(), once = new Set<string>()
    const n = 2 + int(3)
    for (let k = 0; k < n; k++) {
      // súlyozott választás: fog nélküli tétel csak egyszer, egy fogra csak egy tétel
      const cand = pool.filter(x => (x.teeth ? x.teeth.some(t => !used.has(t)) : !once.has(x.typeId)))
      const bag = cand.flatMap(x => Array<Pick>(x.w).fill(x)), c = bag[int(bag.length)]; if (!c) { res.skipped++; break }
      const tooth = c.teeth ? shuffle(c.teeth.filter(t => !used.has(t)))[0]! : null
      if (tooth) used.add(tooth); else once.add(c.typeId)
      const doc = docs[turn++ % docs.length]!, type = db.types.find(t => t.id === c.typeId)!
      const item: PlannedItem = { tooth, typeId: c.typeId, surfaces: c.surf ? [...c.surf[int(c.surf.length)]!] : [], doctorId: doc.id }
      const room = doc.roomId || db.rooms.find(r => r.active !== false)?.id || db.rooms[0]?.id || ''
      const a: Appointment = { id: uid(), patientId: p.id, doctorId: doc.id, roomId: room, date: '', start: '', dur: type.dur, buffer: 0, typeIds: [c.typeId], note: '', remind: { ...p.remind, timing: '24' }, created: t0, bookedAt: new Date().toISOString(), items: [item] }
      recalcAppt(db, a)
      a.buffer = bufferFor(db, a.typeIds, p)
      // először olyan nap, amelyen a páciensnek még nincs időpontja
      const busy = new Set(db.appointments.filter(x => x.patientId === p.id).map(x => x.date))
      const order = [...shuffle(near.filter(d => !busy.has(d))), ...near.filter(d => busy.has(d)), ...far]
      let ok = false
      for (const d of order) {
        const starts = shuffle(periodsOn(db, 'doctor', doc.id, d).flatMap(([s, e]) => { const l: number[] = []; for (let m = Math.ceil(toMin(s) / 30) * 30; m + a.dur + a.buffer <= toMin(e); m += 30) l.push(m); return l }))
        const st = starts.find(m => isFree(db, doc, room, p.id, d, m, a.dur, a.buffer))
        if (st === undefined) continue
        a.date = d; a.start = fromMin(st); ok = true
        if (d > near[near.length - 1]!) res.later++
        break
      }
      if (ok) { db.appointments.push(a); res.count++ } else res.skipped++
    }
  }
  db.appointments.sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))
  db.demoState = { kind: 'random', at: new Date().toISOString() }
  return res
}
