// B-052 – gyorsút, regressziós teszt: a „Nem ezt mondtam” értesítése az 1. javításnál a javaslatot, a 2. egyező javítás után az automatikus szabályt írja.
import { describe, expect, it } from 'vitest'
import * as vue from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { learnedToast } from '../app/utils/v211b'

async function load() {
  Object.assign(globalThis, { ref: vue.ref, computed: vue.computed, watch: vue.watch, reactive: vue.reactive, shallowRef: vue.shallowRef, useRuntimeConfig: () => ({ public: { dataSource: 'browser' } }), nextTick: vue.nextTick, onMounted: vue.onMounted })
  setActivePinia(createPinia())
  const { useDataStore } = await import('../app/stores/data')
  const { useTreatmentStore } = await import('../app/stores/treatment')
  const data = useDataStore()
  await data.load()
  return useTreatmentStore()
}

describe('B-052: a tanult javítás értesítése', () => {
  it('a szöveg a szabály állapotát tükrözi', () => {
    expect(learnedToast({ sug: 1, auto: 0 })).toContain('legközelebb felajánlom a javítást; a második egyező javítás után magától javítom')
    expect(learnedToast({ sug: 1, auto: 0 })).not.toContain('megtanultam')
    expect(learnedToast({ sug: 0, auto: 1 })).toContain('1 javítást megtanultam – legközelebb magától javítom.')
    expect(learnedToast({ sug: 0, auto: 0 })).toBe('')
  })
  it('1. javítás = javaslat, 2. egyező javítás = automatikus (a store visszaadja az állapotot)', async () => {
    const t = await load()
    const a = t.learnFromCorrection('Fog harminchat, kompi tömés.', 'Fog harminchat, kompozit tömés.')
    expect(a).toMatchObject({ n: 1, sug: 1, auto: 0 })
    expect(learnedToast(a)).toContain('felajánlom')
    const b = t.learnFromCorrection('Fog harminchat, kompi tömés.', 'Fog harminchat, kompozit tömés.')
    expect(b).toMatchObject({ n: 1, sug: 0, auto: 1 })
    expect(learnedToast(b)).toContain('magától javítom')
    expect(learnedToast(b)).not.toContain('felajánlom')
  })
})
