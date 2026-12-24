// B-168 (gyűjtő v2.29 2. pont): a bölcsességfog-eltávolítás kimondott NEM nyolcas fogon („A 36-os bölcsességfog eltávolítása, harmadik fokozat.”)
// nem kerül kérdés nélkül a fogra – fog nélküli tétel, „melyik fog?” kérdés (18/28/38/48) a hallott fogszámmal; az oldal / állcsont szerinti nyolcas előjelölt.
import { describe, expect, it } from 'vitest'
import * as vue from 'vue'
import { createPinia, setActivePinia } from 'pinia'

Object.assign(globalThis, { ref: vue.ref, computed: vue.computed, watch: vue.watch, reactive: vue.reactive, shallowRef: vue.shallowRef, useRuntimeConfig: () => ({ public: { dataSource: 'browser' } }), nextTick: vue.nextTick })
setActivePinia(createPinia())
const { useDataStore } = await import('../app/stores/data')
const { useTreatmentStore } = await import('../app/stores/treatment')
const { wiseSentences } = await import('../app/utils/gen/set')
const data = useDataStore(); await data.load()
data.db.patients.push({ ...data.db.patients[2]!, id: 'p168', name: 'Próba Páciens', birth: '1985-01-01', healthWarning: '' })
const t = useTreatmentStore()

function run(text: string) {
  t.startNew('p168'); t.setText(text, 0); t.applyParse()
  const b = t.askBlock
  return {
    items: t.doneItems.map(i => `${i.tooth}:${i.typeId}`),
    sug: t.suggestList.map(g => `${g.tooth}:${g.typeId}`),
    qs: (b?.questions || []).map(q => ({ title: q.title, heard: q.heard || '', choices: (q.choices || []).map(c => c.id), suggested: q.suggested })),
    nu: b?.notUnderstood || [],
  }
}
const toothQ = (r: ReturnType<typeof run>) => r.qs.find(q => /melyik fog\?/.test(q.title))
const gradeQ = (r: ReturnType<typeof run>) => r.qs.find(q => /melyik fokozat\?/.test(q.title))

describe('B-168: kimondott nem nyolcas fog – rákérdez', () => {
  it('„A 36-os bölcsességfog eltávolítása, harmadik fokozat.” – nincs 36-os tétel, „melyik fog?” kérdés (hallott: 36), előjelölés nélkül', () => {
    const r = run('A 36-os bölcsességfog eltávolítása, harmadik fokozat.')
    expect(r.items).toEqual([])
    const q = toothQ(r)!
    expect(q.title).toContain('III. fokozat')
    expect(q.choices).toEqual(['18', '28', '38', '48'])
    expect(q.heard).toContain('hallott: 36')
    expect(q.suggested).toBeUndefined()
    expect(gradeQ(r)).toBeUndefined()
    expect(r.nu).toEqual([])
  })
  it('a válasz után a tétel a választott nyolcason van (a 36-oson nem)', () => {
    const r = run('A 36-os bölcsességfog eltávolítása, harmadik fokozat.')
    const q = t.askBlock!.questions.find(v => v.title === toothQ(r)!.title)!
    t.answerAsk(q.key, '38')
    expect(t.doneItems.map(i => `${i.tooth}:${i.typeId}`)).toEqual(['38:ss05_3'])
  })
  it('fokozat nélkül („A 36-os bölcsességfog eltávolítása.”) a fogra és a fokozatra is rákérdez', () => {
    const r = run('A 36-os bölcsességfog eltávolítása.')
    expect(r.items).toEqual([])
    expect(toothQ(r)!.heard).toContain('hallott: 36')
    expect(gradeQ(r)).toBeTruthy()
  })
  it('a „retineált” és a „nyolcas” alak is', () => {
    for (const s of ['A 36-os retineált bölcsességfog eltávolítása, harmadik fokozat.', 'A 36-os nyolcas eltávolítása.']) {
      const r = run(s)
      expect(r.items, s).toEqual([])
      expect(toothQ(r)!.choices, s).toEqual(['18', '28', '38', '48'])
      expect(toothQ(r)!.heard, s).toContain('hallott: 36')
    }
  })
  it('javasoltként („A 36-os bölcsességfog eltávolítása javasolt.”) sem kerül a 36-osra', () => {
    const r = run('A 36-os bölcsességfog eltávolítása javasolt.')
    expect(r.sug).toEqual(['null:ss05'])
    expect(toothQ(r)!.heard).toContain('hallott: 36')
    expect(toothQ(r)!.choices).toEqual(['18', '28', '38', '48'])
  })
})

describe('B-168 (v2.29 2. pont 4.): oldal- és állcsontszó – a megfelelő nyolcas előjelölt', () => {
  it('„Bal felső hatos bölcsességfog eltávolítása.” – kérdés (hallott: 26), a 28 előre kijelölve, nincs tétel és nincs „Nem értettem” sor', () => {
    const r = run('Bal felső hatos bölcsességfog eltávolítása.')
    expect(r.items).toEqual([])
    const q = toothQ(r)!
    expect(q.heard).toContain('hallott: 26')
    expect(q.suggested).toBe('28')
    expect(gradeQ(r)).toBeTruthy()
    expect(r.nu).toEqual([])
  })
  it('az előjelölt nyolcas magától nem kerül tételbe; egy koppintással elfogadható', () => {
    run('Bal felső hatos bölcsességfog eltávolítása, harmadik fokozat.')
    expect(t.doneItems).toEqual([])
    const q = t.askBlock!.questions.find(v => /melyik fog\?/.test(v.title))!
    expect(q.suggested).toBe('28')
    t.answerAsk(q.key, q.suggested!)
    expect(t.doneItems.map(i => `${i.tooth}:${i.typeId}`)).toEqual(['28:ss05_3'])
  })
  it('„Jobb alsó hatos bölcsességfog eltávolítása, harmadik fokozat.” – 48 előjelölt, a 46-oson és a 48-ason sincs tétel', () => {
    const r = run('Jobb alsó hatos bölcsességfog eltávolítása, harmadik fokozat.')
    expect(r.items).toEqual([])
    expect(toothQ(r)!.suggested).toBe('48')
    expect(toothQ(r)!.heard).toContain('hallott: 46')
  })
})

describe('B-168: regresszió – nem változhat', () => {
  it('a más kezelés a saját fogán marad, a bölcsességfog fog nélkül kérdez (felesleges „Nem értettem” nélkül)', () => {
    for (const s of ['A 36-os foghúzás és bölcsességfog eltávolítása, harmadik fokozat.', 'A 36-os foghúzás illetve bölcsességfog eltávolítása, harmadik fokozat.', 'A 36-os foghúzás meg bölcsességfog eltávolítása, harmadik fokozat.', 'A 36-os foghúzás valamint bölcsességfog eltávolítása, harmadik fokozat.']) {
      const r = run(s)
      expect(r.items, s).toEqual(['36:huzas'])
      expect(toothQ(r)!.title, s).toContain('III. fokozat')
      expect(r.nu, s).toEqual([])
    }
    const r = run('Bölcsességfog eltávolítása és a 36-os foghúzás.')
    expect(r.items).toEqual(['36:huzas'])
    expect(toothQ(r)).toBeTruthy(); expect(gradeQ(r)).toBeTruthy()
  })
  it('nyolcas fog: „A 48-as … harmadik fokozat.” 48 III., „Harmincnyolc, …” 38 III., „A 48-as … javasolt.” javasolt 48', () => {
    expect(run('A 48-as bölcsességfog eltávolítása, harmadik fokozat.').items).toEqual(['48:ss05_3'])
    expect(run('Harmincnyolc, bölcsességfog eltávolítása, harmadik fokozat.').items).toEqual(['38:ss05_3'])
    const r = run('A 48-as bölcsességfog eltávolítása javasolt.')
    expect(r.items).toEqual([]); expect(r.sug).toEqual(['48:ss05'])
  })
  it('a nyolcas mint fogjelölés: LF-079 „Kivettem a nyolcast alul balra.” → 38 foghúzás; „Jobb alsó nyolcas eltávolítása.” változatlan', () => {
    expect(run('Kivettem a nyolcast alul balra.').items).toEqual(['38:huzas'])
    const r = run('Jobb alsó nyolcas eltávolítása.')
    expect(r.items).toEqual([]); expect(r.qs).toEqual([])
    expect(r.nu).toEqual(['48. fog: „Jobb alsó nyolcas eltávolítása.”'])
  })
  it('a mérce bölcsességfog-csoportjában benne vannak a hibanapló mondatai', () => {
    const l = wiseSentences().map(s => s.text)
    expect(l).toContain('A 36-os bölcsességfog eltávolítása, harmadik fokozat.')
    expect(l).toContain('Bal felső hatos bölcsességfog eltávolítása.')
  })
})
