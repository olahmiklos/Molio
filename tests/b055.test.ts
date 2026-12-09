// B-055 – gyorsút, regressziós teszt: a „Kompozit öt kapszula.” anyaghasználati mondat nem tanács a páciensnek.
import { beforeAll, describe, expect, it } from 'vitest'
import * as vue from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { contentFilter } from '../app/utils/v26'
import { freeKind } from '../app/utils/v210'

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

describe('B-055: a „kapszula” csak gyógyszernév / adagolás mellett tanács', () => {
  it('szabályszinten: az anyagmennyiség nem gyógyszer, a gyógyszer-kapszula igen', () => {
    expect(freeKind('Kompozit öt kapszula.')).not.toBe('med')
    expect(contentFilter('Kompozit öt kapszula.').advice).toEqual([])
    expect(contentFilter('Kompozit öt kapszula.').kept).toEqual(['Kompozit öt kapszula.'])
    expect(freeKind('Ibuprofen kapszula napi kétszer.')).toBe('med')
    expect(contentFilter('Ibuprofen kapszula napi kétszer.').advice).toEqual(['Ibuprofen kapszula napi kétszer.'])
    expect(freeKind('Egy kapszula naponta kétszer.')).toBe('med')
    expect(freeKind('Ibuprofent javasoltam, napi háromszor.')).toBe('med')
  })

  describe('a kezelési összefoglalóban', () => {
    let t: Store
    beforeAll(async () => { t = (await load()).t })
    it('„Kompozit öt kapszula.” csak a felhasznált anyagban, nem a Tanács szakaszban', () => {
      t.startNew('pA'); t.setText('Fog harminchat, kompozit tömés. Fog harminchét, kompozit tömés. Kompozit öt kapszula.', 0); t.applyParse()
      const lines = t.summaryLines
      expect(lines.some(l => /Felhasznált anyag/.test(l.text) && /5 kapszula/.test(l.text))).toBe(true)
      expect(lines.some(l => l.section === 'Tanács a páciensnek')).toBe(false)
      expect(lines.some(l => l.text.includes('Kompozit öt kapszula'))).toBe(false)
      expect(JSON.stringify(t.layFree)).not.toContain('kapszula')
      t.cancel(); t.dropDraft('pA', null)
    })
    it('a gyógyszeres tanács továbbra is a Tanács szakaszba kerül', () => {
      t.startNew('pA'); t.setText('Fog harminchat, kompozit tömés. Ibuprofen kapszula napi kétszer.', 0); t.applyParse()
      expect(t.summaryLines.some(l => l.section === 'Tanács a páciensnek' && /Ibuprofen/.test(l.text))).toBe(true)
      t.cancel(); t.dropDraft('pA', null)
    })
  })
})
