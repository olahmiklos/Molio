// B-046 – gyorsút 1, regressziós teszt.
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

describe('B-046: az érzéstelenítés egyszer szerepel az Elvégzett kezelés szakaszban', () => {
  it('a részletes mondat mellett nincs külön „Vezetéses érzéstelenítés.” sablonsor', async () => {
    const { t } = await load()
    t.startNew('pA'); t.setText('Fog harminchat, kompozit tömés. Vezetéses érzéstelenítés a harminchatoshoz, két ampulla artikain.', 0); t.applyParse()
    const done = t.summaryLines.filter(l => l.section === 'Elvégzett kezelés').map(l => l.text)
    expect(done.filter(x => /^Vezetéses érzéstelenítés/.test(x))).toEqual(['Vezetéses érzéstelenítés (36), 2 ampulla, artikain.'])
    t.cancel()
  })
})

