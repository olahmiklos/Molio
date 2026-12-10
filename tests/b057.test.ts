// B-057 – gyorsút, regressziós teszt: a záró összesítőben bepipált tájékoztató a lezárással foglalt időpontról is szól –
// utána nem marad „Tájékoztató küldése … nem ment ki” teendő; kivett pipánál a teendő keletkezhet.
import { describe, expect, it } from 'vitest'
import * as vue from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { closingPick } from '../app/utils/v212'
import { addDays, today } from '../app/utils/dates'

async function setup(existing: boolean) {
  Object.assign(globalThis, { ref: vue.ref, computed: vue.computed, watch: vue.watch, reactive: vue.reactive, shallowRef: vue.shallowRef, useRuntimeConfig: () => ({ public: { dataSource: 'browser' } }), nextTick: vue.nextTick, onMounted: vue.onMounted })
  setActivePinia(createPinia())
  const { useDataStore } = await import('../app/stores/data')
  const { useTreatmentStore } = await import('../app/stores/treatment')
  const { buildTasks } = await import('../app/utils/v22')
  const data = useDataStore(); await data.load()
  const p = data.db.patients.find(x => x.name === 'Horváth Júlia')!
  data.db.appointments = data.db.appointments.filter(a => !(a.patientId === p.id && a.date >= today()))
  data.db.informs = data.db.informs.filter(i => i.patientId !== p.id); data.db.suggestions = data.db.suggestions.filter(s => s.patientId !== p.id)
  if (existing) data.db.appointments.push({ id: 'ex1', patientId: p.id, doctorId: data.db.doctors[0]!.id, roomId: data.db.appointments[0]!.roomId, date: addDays(today(), 9), start: '13:30', dur: 30, buffer: 0, typeIds: ['kontroll'], note: '', remind: { sms: true, email: false }, created: today() } as never)
  const t = useTreatmentStore()
  t.startNew(p.id); t.setText('Fog harminchat, kompozit tömés, fogszín A2. Kompozit két kapszula. Kontroll két hét múlva.', 0); t.applyParse()
  t.rows.forEach(r => t.confirmRow(r.id))
  const informTasks = () => buildTasks(data.db).filter(k => k.patientId === p.id && k.kind === 'inform')
  return { t, data, p, informTasks }
}

describe('B-057: a lezárással elküldött tájékoztató után nincs „Tájékoztató küldése” teendő', () => {
  it('új foglalás + bepipált tájékoztató → az időpont-tájékoztató elküldöttnek számít', async () => {
    const { t, data, p, informTasks } = await setup(false)
    const c = t.closing()!
    const res = t.approve(undefined, closingPick(c.rows, {})) as { booked: number; infoSent: string[] }
    expect(res.booked).toBe(1); expect(res.infoSent.length).toBeGreaterThan(0)
    expect(informTasks()).toEqual([])
    const log = data.db.informs.filter(i => i.patientId === p.id)
    expect(log).toHaveLength(1)
    expect(log[0]).toMatchObject({ kind: 'sent' })
    // v2.13 10. pont C: a laikus e-mail időpontot nem tartalmaz – a napló az egyeztetés tényét rögzíti
    expect(log[0]!.text).toContain('a kezelés lezárásakor egyeztetve')
  })
  it('megtartott meglévő időpont + bepipált tájékoztató → sincs teendő', async () => {
    const { t, informTasks } = await setup(true)
    const c = t.closing()!
    t.approve(undefined, closingPick(c.rows, {}))
    expect(informTasks()).toEqual([])
  })
  it('kivett tájékoztató-pipánál a teendő keletkezhet (nem jelöljük elküldöttnek)', async () => {
    const { t, data, p, informTasks } = await setup(false)
    const c = t.closing()!
    t.approve(undefined, closingPick(c.rows, { info: false }))
    expect(data.db.informs.filter(i => i.patientId === p.id)).toEqual([])
    expect(informTasks()).toHaveLength(1)
  })
})
