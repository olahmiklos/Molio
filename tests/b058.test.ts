// B-058 – gyorsút, regressziós teszt: a laikus tájékoztató érzéstelenítésről szóló tanácsa csak érzéstelenítés mellett.
import { describe, expect, it } from 'vitest'
import * as vue from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { hasAnesthesia, patientInfoDraft } from '../app/utils/office'
import { today } from '../app/utils/dates'

const ANESTH = 'Az érzéstelenítés 2–3 óra alatt múlik el'

async function load() {
  Object.assign(globalThis, { ref: vue.ref, computed: vue.computed, watch: vue.watch, reactive: vue.reactive, shallowRef: vue.shallowRef, useRuntimeConfig: () => ({ public: { dataSource: 'browser' } }), nextTick: vue.nextTick, onMounted: vue.onMounted })
  setActivePinia(createPinia())
  const { useDataStore } = await import('../app/stores/data')
  const { useTreatmentStore } = await import('../app/stores/treatment')
  const data = useDataStore(); await data.load()
  return { data, t: useTreatmentStore() }
}

describe('B-058: érzéstelenítési tanács csak érzéstelenítés mellett', () => {
  it('patientInfoDraft: tömés anyag nélkül → nincs; artikain / lidokain ampullával vagy érzéstelenítés tétellel → van', async () => {
    const { data } = await load()
    const db = data.db, pid = db.patients[0]!.id, doc = db.doctors[0]!.id
    const rec = (typeIds: string[], mats: string[] = []) => ({ patientId: pid, doctorId: doc, date: today(), typeIds, teeth: [36], materials: mats.map(item => ({ item })) })
    expect(patientInfoDraft(db, rec(['tomes'], ['komp']))).not.toContain(ANESTH)
    expect(patientInfoDraft(db, rec(['tomes'], ['komp']))).toContain('A tömés azonnal terhelhető')
    expect(patientInfoDraft(db, rec(['tomes'], ['komp', 'amp']))).toContain(ANESTH)
    expect(patientInfoDraft(db, rec(['tomes'], ['lido']))).toContain(ANESTH)
    expect(patientInfoDraft(db, rec(['tomes', 'vezeteses']))).toContain(ANESTH)
    expect(hasAnesthesia(db, ['tomes'], ['topik'])).toBe(false)
    expect(patientInfoDraft(db, rec(['tomes']), { anesthesia: true })).toContain(ANESTH)
  })
  it('a záró összesítő előnézetében és a kartonra kerülő tájékoztatóban: diktált érzéstelenítés nélkül nincs, ampullával van', async () => {
    const { data, t } = await load()
    const p = data.db.patients.find(x => x.name === 'Horváth Júlia')!
    t.startNew(p.id); t.setText('Fog harminchat, kompozit tömés, fogszín A2. Kompozit két kapszula. Kontroll két hét múlva.', 0); t.applyParse()
    t.rows.forEach(r => t.confirmRow(r.id))
    expect(t.closing()!.preview).not.toContain(ANESTH)
    t.cancel()
    t.startNew(p.id); t.setText('Fog harminchat, infiltrációs érzéstelenítés, egy ampulla artikain. Kompozit tömés, fogszín A2. Kompozit két kapszula.', 0); t.applyParse()
    t.rows.forEach(r => t.confirmRow(r.id))
    expect(t.closing()!.preview).toContain(ANESTH)
  })
})
