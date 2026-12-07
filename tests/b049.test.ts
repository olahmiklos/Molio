// B-049 – gyorsút 1, regressziós teszt.
import { beforeAll, describe, expect, it } from 'vitest'
import * as vue from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { defaultItems } from '../app/utils/defaults'
import { reviewFlags } from '../app/utils/dict/review'

type Store = Awaited<ReturnType<typeof load>>['t']

async function load() {
  Object.assign(globalThis, { ref: vue.ref, computed: vue.computed, watch: vue.watch, reactive: vue.reactive, shallowRef: vue.shallowRef, useRuntimeConfig: () => ({ public: { dataSource: 'browser' } }), nextTick: vue.nextTick, onMounted: vue.onMounted })
  setActivePinia(createPinia())
  const { useDataStore } = await import('../app/stores/data')
  const { useTreatmentStore } = await import('../app/stores/treatment')
  const data = useDataStore()
  await data.load()
  data.db.patients.push({ id: 'pA', name: 'Tóth Gábor', birth: '1980-01-01', taj: '', phone: '', email: '', address: '', healthWarning: '', internalNote: '', needsBuffer: false, dentition: 'permanent' as const, dentitionHistory: [], statuses: [], created: '2026-01-01', remind: 'none' as never, doctorId: data.db.doctors[0]!.id })
  return { t: useTreatmentStore(), data }
}
const lineText = (t: Store) => t.summaryLines.map(l => l.text)

describe('B-049: több fog tömésénél nincs téves „szokásosnál több” mondat', () => {
  let t: Store
  beforeAll(async () => { t = (await load()).t })
  it('két fog, mennyiség nélkül: a csomagból adódó 2 kapszula nem eltérés', () => {
    t.startNew('pA'); t.setText('Fog harminchat, kompozit tömés. Fog harminchét, kompozit tömés.', 0); t.applyParse()
    const mats = lineText(t).find(x => x.startsWith('Felhasznált anyag'))
    expect(mats).toMatch(/Kompozit.* 2 kapszula/)
    expect(lineText(t).some(x => /A szokásosnál több/.test(x))).toBe(false)
    expect(t.sumDevs.length).toBe(0)
    t.cancel()
  })
  it('egy fog, diktált nagyobb mennyiség továbbra is eltérés (artikain)', () => {
    t.startNew('pA'); t.setText('Fog harminchat, kompozit tömés. Három ampulla artikain.', 0); t.applyParse()
    expect(lineText(t).some(x => /A szokásosnál több Artikain/.test(x) && /3 ampulla/.test(x))).toBe(true)
    t.cancel()
  })
})

