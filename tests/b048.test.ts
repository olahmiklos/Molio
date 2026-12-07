// B-048 – új kezelésnél nem maradnak az előző munkamenet összefoglaló-mondatai (gyorsút, spec-módosítás nélkül).
// Valódi Pinia-store teszt: a Nuxt automatikus importjait (ref, computed, watch…) a teszt pótolja, az adatréteg a memóriás tartalék.
import { beforeAll, describe, expect, it } from 'vitest'
import * as vue from 'vue'
import { createPinia, setActivePinia } from 'pinia'

type Store = Awaited<ReturnType<typeof load>>['t']
const TEXT = 'Fog harminchat, kompozit tömés. Két ampulla artikain. Ibuprofent javasoltam, napi kétszer. Nem, a harminchetes. Mégis három ampulla artikain. Ibuprofent javasoltam, napi háromszor.'

async function load() {
  Object.assign(globalThis, { ref: vue.ref, computed: vue.computed, watch: vue.watch, reactive: vue.reactive, shallowRef: vue.shallowRef, useRuntimeConfig: () => ({ public: { dataSource: 'browser' } }), nextTick: vue.nextTick, onMounted: vue.onMounted })
  setActivePinia(createPinia())
  const { useDataStore } = await import('../app/stores/data')
  const { useTreatmentStore } = await import('../app/stores/treatment')
  const data = useDataStore()
  await data.load()
  const mk = (id: string, name: string, warn: string) => ({ id, name, birth: '1980-01-01', taj: '', phone: '', email: '', address: '', healthWarning: warn, internalNote: '', needsBuffer: false, dentition: 'permanent' as const, dentitionHistory: [], statuses: [], created: '2026-01-01', remind: 'none' as never, doctorId: data.db.doctors[0]!.id })
  data.db.patients.push(mk('pA', 'Tóth Gábor', ''), mk('pB', 'Horváth Júlia', 'Vérhígítót szed'))
  return { t: useTreatmentStore(), data }
}
const flat = (t: Store) => JSON.stringify([t.summaryLines, t.conflicts, t.layFree, t.pipe.text])
const leaked = (t: Store) => /ibuprofen|háromszor|artikain|ampulla/i.test(flat(t))

describe('B-048: a diktálás feldolgozott állapota munkamenethez kötött', () => {
  let t: Store
  beforeAll(async () => { t = (await load()).t })

  it('kiinduló ellenőrzés: az első páciens diktálásából tényleg lesz pontosítás és tanács', () => {
    t.startNew('pA')
    t.setText(TEXT, 0); t.applyParse()
    
    expect(t.pipe.text.length).toBeGreaterThan(0)
    expect(leaked(t)).toBe(true)
  })

  it('Mégse után az új kezelés diktálás nélkül: nincs az elsőből származó sor az összefoglalóban, az ütközésekben, a laikus blokkban', () => {
    t.cancel()
    expect(t.pipe.text).toBe('')
    t.startNew('pB')
    expect(t.s?.text || '').toBe('')
    expect(leaked(t)).toBe(false)
    expect(t.conflicts.length).toBe(0)
    t.cancel()
  })

  it('a feldolgozott állapot a lezáráskor is kiürül (Mégse), és indításkor is (másik páciens közvetlenül)', () => {
    t.startNew('pA'); t.setText(TEXT, 0); t.applyParse()
    expect(leaked(t)).toBe(true)
    t.cancel()
    expect(t.pipe.text).toBe('')
    t.startNew('pA'); t.setText(TEXT, 0); t.applyParse()
    t.startNew('pB') // lezárás nélkül indul az új
    expect(leaked(t)).toBe(false)
  })
})
