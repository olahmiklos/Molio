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
  // v2.30b (2. pont 4.): a tesztek egymástól függetlenek – a korábbi tesztek válaszaiból tanult szabály nem öröklődik
  { const { useDictStore } = await import('../app/stores/dict'); const dd = useDictStore(); dd.init(); dd.s.answers = [] }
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

describe('B-164: a fogszám nélkül mondott bölcsességfog-eltávolítás nem örökli az előző mondat nem nyolcas fogát', () => {
  const nyolcasok = ['18', '28', '38', '48']
  const cases: [string, string[]][] = [
    ['Harminchatos, foghúzás. Bölcsességfog eltávolítása, harmadik fokozat.', ['36:huzas']],
    ['Harminchatos, foghúzás. Kivettem a bölcsességfogat, harmadik fokozat.', ['36:huzas']],
    ['36 tömés. Kihúztam a bölcsességfogat, harmadik fokozat.', ['36:tomes']],
    ['Harminchatos, foghúzás. Bölcsességfog eltávolítása, harmadik fokozat. A 37-es szuvas.', ['36:huzas']],
  ]
  it.each(cases)('„%s” → kérdés a nyolcasokra, válasz után 48 III.', async (text, before) => {
    const { t, dictate } = await load()
    const r = dictate(text)
    expect(r.items).toEqual(before)
    expect(r.nu).toEqual([])
    const q = t.askBlock.questions.find(v => v.title.includes('III. fokozat'))!
    expect(q.title).toContain('melyik fog?')
    expect(q.choices.map(c => c.id)).toEqual(nyolcasok)
    t.answerAsk(q.key, '48')
    expect(t.doneItems.map(i => `${i.tooth}:${i.typeId}`).sort()).toEqual([...before, '48:ss05_3'])
  })
  it('az örökölt nyolcas fog marad', async () => {
    const { dictate } = await load()
    const r = dictate('Harmincnyolcas, foghúzás. Bölcsességfog eltávolítása, harmadik fokozat.')
    expect(r.items).toEqual(['38:ss05_3'])
    expect(r.qs).toEqual([])
  })
  it('fokozat nélkül a 36-os foghúzás megmarad', async () => {
    const { dictate } = await load()
    expect(dictate('Harminchatos, foghúzás. Bölcsességfog eltávolítása.').items).toEqual(['36:huzas'])
  })
})

describe('B-165: a bölcsességfog-eltávolítás mondaton belül (vesszővel) sem kap nem nyolcas fogat', () => {
  const nyolcasok = ['18', '28', '38', '48']
  const cases: [string, string[]][] = [
    ['A 36-os foghúzás, bölcsességfog eltávolítása, harmadik fokozat.', ['36:huzas']],
    ['36 húzás, kivettem a bölcsességfogat, harmadik fokozat.', ['36:huzas']],
    ['A 36-os tömés, bölcsességfog eltávolítása, harmadik fokozat.', ['36:tomes']],
  ]
  it.each(cases)('„%s” → kérdés a nyolcasokra, válasz után 48 III.', async (text, before) => {
    const { t, dictate } = await load()
    const r = dictate(text)
    expect(r.items).toEqual(before)
    expect(r.nu).toEqual([])
    const q = t.askBlock.questions.find(v => v.title.includes('III. fokozat'))!
    expect(q.title).toContain('melyik fog?')
    expect(q.choices.map(c => c.id)).toEqual(nyolcasok)
    t.answerAsk(q.key, '48')
    expect(t.doneItems.map(i => `${i.tooth}:${i.typeId}`).sort()).toEqual([...before, '48:ss05_3'])
  })
  it('a vessző után mondott nyolcas fog a bölcsességfogé, a 36-os foghúzás megmarad', async () => {
    const { dictate } = await load()
    const r = dictate('A 36-os foghúzás, bölcsességfog eltávolítása, harmadik fokozat, a 48-ason.')
    expect(r.items).toEqual(['36:huzas', '48:ss05_3'])
    expect(r.nu).toEqual([])
  })
  it('egy fogon több kezelés változatlan', async () => {
    const { dictate } = await load()
    expect(dictate('A 36-os tömés, kompozit, érzéstelenítés.').items).toEqual(['36:tomes'])
    expect(dictate('A 46-os gyökérkezelés, ideiglenes tömés.').items).toEqual(['46:gyoker', '46:ideigtomes'])
  })
  it('a leírás „Nem romolhat el” mondatai', async () => {
    const { dictate } = await load()
    const a = dictate('A 38-as bölcsességfogat eltávolítottuk, harmadik fokozat.')
    expect(a.items).toEqual(['38:ss05_3'])
    const b = dictate('Harminchatos, foghúzás. Bölcsességfog eltávolítása, harmadik fokozat, a 48-ason.')
    expect(b.items).toEqual(['36:huzas', '48:ss05_3'])
    expect(b.nu).toEqual([])
    const c = dictate('Harminchatos, foghúzás. Bölcsességfog eltávolítása, harmadik fokozat.')
    expect(c.items).toEqual(['36:huzas'])
    expect(c.qs.join()).toContain('melyik fog?')
  })
  it('a bölcsességfog mondatrészében kimondott fog a folytatásé is marad', async () => {
    const { dictate } = await load()
    // B-168 (v2.29 2. pont 1.): a kimondott NEM nyolcas fogra sem kerül kérdés nélkül – fog nélküli tétel, „melyik fog?” kérdés
    const r = dictate('A 36-os bölcsességfog eltávolítása, harmadik fokozat.')
    expect(r.items).toEqual([])
    expect(r.qs.join()).toContain('melyik fog?')
    expect(dictate('A 48-as bölcsességfog eltávolítása, harmadik fokozat.').items).toEqual(['48:ss05_3'])
  })
})

describe('B-166: az „és”-sel összekötött foghúzás és bölcsességfog-eltávolítás', () => {
  const nyolcasok = ['18', '28', '38', '48']
  const cases: [string, string[]][] = [
    ['A 36-os foghúzás és bölcsességfog eltávolítása, harmadik fokozat.', ['36:huzas']],
    ['36 húzás és kivettem a bölcsességfogat, harmadik fokozat.', ['36:huzas']],
    ['A 36-os tömés és a bölcsességfog eltávolítása, harmadik fokozat.', ['36:tomes']],
  ]
  it.each(cases)('„%s” → kérdés a nyolcasokra, válasz után 48 III.', async (text, before) => {
    const { t, dictate } = await load()
    const r = dictate(text)
    expect(r.items).toEqual(before)
    expect(r.nu).toEqual([])
    const q = t.askBlock.questions.find(v => v.title.includes('III. fokozat'))!
    expect(q.title).toContain('melyik fog?')
    expect(q.choices.map(c => c.id)).toEqual(nyolcasok)
    t.answerAsk(q.key, '48')
    expect(t.doneItems.map(i => `${i.tooth}:${i.typeId}`).sort()).toEqual([...before, '48:ss05_3'])
  })
  it('a végén mondott nyolcas fog a bölcsességfogé', async () => {
    const { dictate } = await load()
    expect(dictate('A 36-os foghúzás és bölcsességfog eltávolítása a 48-ason, harmadik fokozat.').items).toEqual(['36:huzas', '48:ss05_3'])
  })
  it('a leírás „Nem romolhat el” mondatai', async () => {
    const { dictate } = await load()
    // B-168 (v2.29 2. pont 1.): a 36-os nem bölcsességfog – kérdés nélkül nem kerül rá a tétel
    expect(dictate('A 36-os bölcsességfog eltávolítása, harmadik fokozat.').items).toEqual([])
    expect(dictate('A 38-as bölcsességfogat eltávolítottuk, harmadik fokozat.').items).toEqual(['38:ss05_3'])
    expect(dictate('A 36-os tömés és érzéstelenítés.').items).toEqual(['36:tomes'])
    expect(dictate('A 46-os gyökérkezelés és ideiglenes tömés.').items).toEqual(['46:gyoker', '46:ideigtomes'])
  })
  it('a javasolt mondat egyik fele sem lesz elvégzett', async () => {
    const { dictate } = await load()
    expect(dictate('Javasolt a 36-os foghúzás és bölcsességfog eltávolítása.').items).toEqual([])
    expect(dictate('A 36-os foghúzás és bölcsességfog eltávolítása javasolt.').items).toEqual([])
  })
})
