// B-061 – gyorsút, regressziós teszt: a karton Gyors összefoglalójában diktálás nélküli kezelésnél nincs üres idézőjel.
import { describe, expect, it } from 'vitest'
import * as vue from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { today } from '../app/utils/dates'

describe('B-061: Legutóbbi kezelés – üres idézet nélkül', () => {
  it('diktált szöveg nélkül nincs „ – „”, diktált szöveggel az első mondat idézve', async () => {
    Object.assign(globalThis, { ref: vue.ref, computed: vue.computed, watch: vue.watch, reactive: vue.reactive, shallowRef: vue.shallowRef, useRuntimeConfig: () => ({ public: { dataSource: 'browser' } }), nextTick: vue.nextTick, onMounted: vue.onMounted })
    setActivePinia(createPinia())
    const { useDataStore } = await import('../app/stores/data')
    const { usePatientStore } = await import('../app/stores/patient')
    const data = useDataStore(); await data.load()
    const p = data.db.patients.find(x => x.name === 'Kovács Mária')!
    const base = data.db.records.find(r => r.patientId === p.id)!
    const rec = { ...base, id: 'b061', date: today(), time: '23:59', typeIds: ['fogko'], teeth: [], surfaces: {}, text: '' }
    data.db.records.push(rec)
    const last = () => usePatientStore().summary(p.id).find(l => l.kind === 'last')!
    expect(last().text).not.toContain('„')
    expect(last().text).not.toMatch(/ – $/)
    expect(last().text).toMatch(/^Fogkő-eltávolítás.*, Dr\. [^–]+$/)
    rec.text = 'A fogkövet eltávolítottuk. Kontroll fél év múlva.'
    expect(usePatientStore().summary(p.id).find(l => l.kind === 'last')!.text).toContain('– „A fogkövet eltávolítottuk.”')
  })
})
