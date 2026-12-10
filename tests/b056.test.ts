// B-056 – gyorsút, regressziós teszt: a záró összesítő a meglévő (azonos típusú / közeli) jövőbeli időpontot tartja meg,
// nem foglal újat, és a tájékoztató a ténylegesen lefoglalt / megtartott időpontot írja következőnek.
import { describe, expect, it } from 'vitest'
import * as vue from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { closingPick, closingRows, keptAppt } from '../app/utils/v212'
import { addDays, today } from '../app/utils/dates'

const TEXT = 'Fog harminchat, kompozit tömés, fogszín A2. Kompozit két kapszula. Kontroll két hét múlva.'

async function setup(existing: { days: number; start: string; typeIds: string[] } | null) {
  Object.assign(globalThis, { ref: vue.ref, computed: vue.computed, watch: vue.watch, reactive: vue.reactive, shallowRef: vue.shallowRef, useRuntimeConfig: () => ({ public: { dataSource: 'browser' } }), nextTick: vue.nextTick, onMounted: vue.onMounted })
  setActivePinia(createPinia())
  const { useDataStore } = await import('../app/stores/data')
  const { useTreatmentStore } = await import('../app/stores/treatment')
  const data = useDataStore(); await data.load()
  const p = data.db.patients.find(x => x.name === 'Horváth Júlia')!
  data.db.appointments = data.db.appointments.filter(a => !(a.patientId === p.id && a.date >= today()))
  data.db.informs = data.db.informs.filter(i => i.patientId !== p.id); data.db.suggestions = data.db.suggestions.filter(s => s.patientId !== p.id)
  if (existing) data.db.appointments.push({ id: 'ex1', patientId: p.id, doctorId: data.db.doctors[0]!.id, roomId: data.db.appointments[0]!.roomId, date: addDays(today(), existing.days), start: existing.start, dur: 30, buffer: 0, typeIds: existing.typeIds, note: '', remind: { sms: true, email: false }, created: today() } as never)
  const t = useTreatmentStore()
  t.startNew(p.id); t.setText(TEXT, 0); t.applyParse()
  t.rows.forEach(r => t.confirmRow(r.id))
  return { t, data, p }
}
const fut = (db: { appointments: { patientId: string; date: string; start: string }[] }, pid: string) => db.appointments.filter(a => a.patientId === pid && a.date >= today()).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))

describe('B-056: meglévő kontroll-időpont mellé nem foglal újat', () => {
  it('keptAppt: azonos típus a határnap + 7 napig, vagy bármely időpont a határnap ±7 napján', () => {
    const a = (date: string, typeIds: string[]) => ({ date, start: '10:00', typeIds })
    expect(keptAppt([a('2026-12-18', ['kontroll'])], 'kontroll', '2026-12-23')?.date).toBe('2026-12-18')
    expect(keptAppt([a('2026-12-11', ['kontroll'])], 'kontroll', '2026-12-23')?.date).toBe('2026-12-11')
    expect(keptAppt([a('2026-12-28', ['fogko'])], 'kontroll', '2026-12-23')?.date).toBe('2026-12-28')
    expect(keptAppt([a('2026-12-11', ['fogko'])], 'kontroll', '2026-12-23')).toBeNull()
    expect(keptAppt([a('2027-01-15', ['kontroll'])], 'kontroll', '2026-12-23')).toBeNull()
    expect(keptAppt([a('2026-12-18', ['kontroll'])], 'kontroll', null)).toBeNull()
  })
  it('a „már foglalt” sor nem pipálható, és a lezárás nem foglal rá', () => {
    const rows = closingRows({ done: [], mats: [], next: [{ key: 'k', date: '', time: '', typeName: 'Állapotfelmérés, kontroll', due: '2026-12-23', kept: { date: '2026-12-18', time: '13:30' } }], recall: [], date: '2026-12-09', infoChannels: [] })
    expect(rows.find(r => r.kind === 'next')).toMatchObject({ text: 'dec. 18. 13:30 · már foglalt', checked: false, kept: true })
    expect(closingPick(rows, { 'next:k': true }).book).toEqual({ k: false })
  })
  it('Horváth Júlia: meglévő dec. 18. kontroll → „már foglalt”, nincs második kontroll (v2.13: a laikus e-mail időpontot nem tartalmaz)', async () => {
    const { t, data, p } = await setup({ days: 9, start: '13:30', typeIds: ['kontroll'] })
    const ex = addDays(today(), 9)
    const c = t.closing()!
    const next = c.rows.filter(r => r.kind === 'next')
    expect(next).toHaveLength(1)
    expect(next[0]).toMatchObject({ kept: true, checked: false })
    expect(next[0]!.text).toMatch(/13:30 · már foglalt$/)
    // v2.13 10. pont C: a laikus kezelési összefoglaló (e-mail) időpontról nem tartalmaz információt
    expect(c.preview).not.toContain('13:30')
    const res = t.approve(undefined, closingPick(c.rows, {})) as { booked: number; kept: number; recordId: string }
    expect(res.booked).toBe(0); expect(res.kept).toBe(1)
    expect(fut(data.db, p.id).map(a => a.date)).toEqual([ex])
    const sug = data.db.suggestions.find(s => s.patientId === p.id && s.typeId === 'kontroll')!
    expect(sug).toMatchObject({ status: 'booked', appointmentId: 'ex1' })
    const rec = data.db.records.find(r => r.id === res.recordId)!
    expect(rec.patientInfo!.text).not.toContain('Következő időpontja')
  })
  it('meglévő időpont nélkül: új foglalás; a tájékoztató (v2.13: laikus e-mail) időpontot nem tartalmaz', async () => {
    const { t, data, p } = await setup(null)
    const c = t.closing()!
    const row = c.rows.find(r => r.kind === 'next')!
    expect(row.kept).toBeFalsy(); expect(row.checked).toBe(true)
    // kivett pipánál az előnézetben nincs „Következő időpontja” (nincs foglalás, nincs meglévő időpont)
    expect(c.previewFor(closingPick(c.rows, { [row.id]: false }))).not.toContain('Következő időpontja')
    const res = t.approve(undefined, closingPick(c.rows, {})) as { booked: number; recordId: string }
    expect(res.booked).toBe(1)
    const a = fut(data.db, p.id)[0]!
    const rec = data.db.records.find(r => r.id === res.recordId)!
    const { fmtDate } = await import('../app/utils/dates')
    // v2.13 10. pont C: a laikus e-mail időpont nélkül; a foglalás megtörtént
    expect(rec.patientInfo!.text).not.toContain(fmtDate(a.date))
    expect(c.preview).not.toContain('Következő időpontja')
  })
})
