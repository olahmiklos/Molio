// B-051 – gyorsút 1, regressziós teszt.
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

describe('B-051: tételenként egy életszerűség-jelzés', () => {
  const items = defaultItems()
  const base = { text: '', done: [], planItems: [], finalItems: [], status: {}, types: [], catalog: items, qty: {}, pkg: {}, history: [], compat: {} }
  it('szokásos max. mellett a régebbi „szokatlanul sok” jelzés nem jelenik meg; szabály nélkül igen', () => {
    const pol = items.find(i => /Polírpaszta/i.test(i.name))!
    const run = (maxPer: number | null) => reviewFlags({ ...base, qty: { [pol.id]: 20 }, history: [1, 2, 3].map(q => ({ item: pol.id, qty: q })), catalog: items.map(i => i.id === pol.id ? { ...i, maxPer } : i) }).filter(f => f.kind === 'life')
    expect(run(6).length).toBe(0)
    expect(run(null).length).toBe(1)
  })
})
