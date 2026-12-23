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
    return { items: t.doneItems.map(i => `${i.tooth}:${i.typeId}`).sort(), qs: t.askBlock.questions.map(q => q.title), net: [...t.netLines], nu: [...t.askBlock.notUnderstood] }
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

describe('B-161: fogállapot, javítószó és tasakmérés nem kerül a „Nem értettem” sorok közé', () => {
  it('(1) „37 szuvas”, „18 hiányzik” nem jelez; a tömés a 37-esen', async () => {
    const { dictate } = await load()
    const r = dictate('37 szuvas, betömtük, tömés. 18 hiányzik. Tasakmérés. 46 bukkális: 4 3 4. Vissza a kezeléshez. Két tampont kérek.')
    expect(r.items).toEqual(['37:tomes'])
    expect(r.nu).toEqual([])
  })
  it('(2) „bocs” nem jelez; a tétel 36 Foghúzás', async () => {
    const { dictate } = await load()
    const r = dictate('Harminchetes, nem, bocs, harminchatos, foghúzás.')
    expect(r.items).toEqual(['36:huzas'])
    expect(r.nu).toEqual([])
  })
  it('(3) a „tasak + számok” mondatok (és a hozzájuk tartozó „vérzik”) nem jeleznek; a tömés a 37-esen', async () => {
    const { dictate } = await load()
    const r = dictate('Paro: tizenhatos tasak három kettő három, vérzik. Huszonhatos tasak négy három négy. A 37-es okkluzális kompozit tömés.')
    expect(r.items).toEqual(['37:tomes'])
    expect(r.nu).toEqual([])
  })
  it('a valóban nem értett rész továbbra is jelez', async () => {
    const { dictate } = await load()
    expect(dictate('A 36-os tömés. Barázdazácás savazó gél.').nu.length).toBeGreaterThan(0)
  })
})

describe('B-163: a tételt adó mondatrész nem kerül a „Nem értettem” sorok közé', () => {
  it('„Harminchatos, foghúzás. Bölcsességfog eltávolítása, harmadik fokozat, a 48-ason.” → két tétel, nincs sor', async () => {
    const { dictate } = await load()
    const r = dictate('Harminchatos, foghúzás. Bölcsességfog eltávolítása, harmadik fokozat, a 48-ason.')
    expect(r.items).toEqual(['36:huzas', '48:ss05_3'])
    expect(r.net).toEqual([])
    expect(r.nu).toEqual([])
  })
  it('a valóban nem értett rész továbbra is jelez', async () => {
    const { dictate } = await load()
    expect(dictate('Bölcsességfog eltávolítása, harmadik fokozat, a 48-ason. Barázdazácás savazó gél.').nu).toEqual(['Barázdazácás savazó gél'])
    expect(dictate('Bölcsességfog eltávolítása zárt kürtt, harmadik fokozat, a 48-ason.').nu).toEqual(['Bölcsességfog eltávolítása zárt kürtt'])
    expect(dictate('A 38-as bölcsességfog eltávolítása harmadik fokozat. Bölcsességfog eltávolítása.').nu).toEqual(['Bölcsességfog eltávolítása'])
  })
})
