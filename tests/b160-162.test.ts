// Gyorsút (demó v2.27b): B-160, B-161, B-162 – a felületi teszt (2026-12-23) pontos mondataival.
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as vue from 'vue'
import { createPinia, setActivePinia } from 'pinia'

async function load() {
  vi.resetModules()
  Object.assign(globalThis, { ref: vue.ref, computed: vue.computed, watch: vue.watch, reactive: vue.reactive, shallowRef: vue.shallowRef, useRuntimeConfig: () => ({ public: { dataSource: 'browser' } }), nextTick: vue.nextTick })
  setActivePinia(createPinia())
  const { useDataStore } = await import('../app/stores/data')
  const { useTreatmentStore } = await import('../app/stores/treatment')
  const data = useDataStore(); await data.load()
  data.db.patients.push({ ...data.db.patients[2]!, id: 'p160', name: 'Próba Páciens', birth: '1985-01-01', healthWarning: '' })
  const t = useTreatmentStore()
  const dictate = (text: string) => {
    t.startNew('p160'); t.setText(text, 0); t.applyParse()
    return { items: t.doneItems.map(i => `${i.tooth}:${i.typeId}`).sort(), qs: t.askBlock.questions.map(q => q.title), net: [...t.netLines] }
  }
  return { t, dictate }
}
afterEach(() => { vi.unstubAllGlobals() })

describe('B-160: a művelet után, ugyanabban a mondatban mondott fog az előző mondat foga előtt', () => {
  it('„Harminchatos, foghúzás. Bölcsességfog eltávolítása, harmadik fokozat, a 48-ason.” → 36 Foghúzás és 48 III. fokozat', async () => {
    const { dictate } = await load()
    const r = dictate('Harminchatos, foghúzás. Bölcsességfog eltávolítása, harmadik fokozat, a 48-ason.')
    expect(r.items).toEqual(['36:huzas', '48:ss05_3'])
    expect(r.net).toEqual([])
  })
  it('önjavítással ugyanígy', async () => {
    const { dictate } = await load()
    const r = dictate('Harminchetes, nem, bocs, harminchatos, foghúzás. Bölcsességfog eltávolítása, harmadik fokozat, a 48-ason.')
    expect(r.items).toEqual(['36:huzas', '48:ss05_3'])
  })
  it('külön-külön változatlan; a mondaton belül öröklött fog marad', async () => {
    const { dictate } = await load()
    expect(dictate('Harminchatos, foghúzás.').items).toEqual(['36:huzas'])
    expect(dictate('Bölcsességfog eltávolítása, harmadik fokozat, a 48-ason.').items).toEqual(['48:ss05_3'])
    expect(dictate('A 36-os okkluzális kompozit tömés. Polírozás.').items).toContain('36:tomes')
    expect(dictate('A 38-as bölcsességfogat eltávolítottuk, harmadik fokozat.').items).toEqual(['38:ss05_3'])
  })
})
