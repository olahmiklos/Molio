// B-176: gyökérkezelt fogon a fogszámmal mondott ideiglenes zárás / tömés díj nélküli lépés.
// B-177 (hibajavítási gyorsút): a meglévő ideiglenes zárás / tömés eltávolítása, megbontása, kiesése, tagadása nem ad díjas Ideiglenes tömés tételt.
import { describe, expect, it } from 'vitest'
import * as vue from 'vue'
import { createPinia, setActivePinia } from 'pinia'

Object.assign(globalThis, { ref: vue.ref, computed: vue.computed, watch: vue.watch, reactive: vue.reactive, shallowRef: vue.shallowRef, useRuntimeConfig: () => ({ public: { dataSource: 'browser' } }), nextTick: vue.nextTick })
setActivePinia(createPinia())
const { useDataStore } = await import('../app/stores/data')
const { useTreatmentStore } = await import('../app/stores/treatment')
const { useDictStore } = await import('../app/stores/dict')
const data = useDataStore(); await data.load()
data.db.patients.push({ ...data.db.patients[2]!, id: 'p176', name: 'Próba Páciens', birth: '1985-01-01', healthWarning: '' })
const t = useTreatmentStore(), d = useDictStore(); d.init()

function run(text: string) {
  d.s.answers = []
  t.startNew('p176', { fresh: true }); t.s!.askN = 0; t.s!.askLater = {}; t.setText(text, 0); t.applyParse()
  return {
    items: t.doneItems.map(i => `${i.tooth ?? '–'}:${i.typeId}`).sort(), fee: t.itemTotal,
    notes: Object.fromEntries(t.doneItems.filter(i => i.note).map(i => [`${i.tooth}:${i.typeId}`, i.note])),
    lines: t.summaryLines.map(l => l.text), mats: t.summaryLines.filter(l => /Felhasznált anyag/.test(l.text)).map(l => l.text).join(), nu: t.notUnderstood,
  }
}

describe('B-177: eltávolított / megbontott / kiesett ideiglenes zárás – nincs tétel', () => {
  it.each([
    ['36-os fog, az ideiglenes zárást eltávolítottam.', 'eltávolítva'],
    ['36-os fog, kivettem az ideiglenes tömést.', 'eltávolítva'],
    ['A 36-os ideiglenes zárásának eltávolítása.', 'eltávolítva'],
    ['A 36-oson megbontottam az ideiglenes zárást.', 'megbontva'],
    ['A 36-os ideiglenesen lezárt fogat megbontottam.', 'megbontva'],
    ['A 36-oson kiesett az ideiglenes tömés.', 'kiesett'],
    ['Az ideiglenes zárás kiesett a 36-osból.', 'kiesett'],
  ])('„%s” → megjegyzés', (text, how) => {
    const r = run(text)
    expect(r.items).toEqual([])
    expect(r.fee).toBe(0)
    expect(r.mats).toBe('')
    expect(r.lines).toContain(`36: ideiglenes tömés ${how}.`)
    expect(r.nu).toEqual([])
  })
  it('a tagadás sem ad tételt', () => {
    const r = run('A 36-oson nem zártam le ideiglenesen.')
    expect(r.items).toEqual([])
    expect(r.lines).toContain('36: ideiglenes tömés nem történt.')
  })
  it.each([
    'A 36-oson a szuvasodást eltávolítottam és ideiglenes zárás.',
    'A 36-oson kiesett az ideiglenes tömés, új ideiglenes tömést tettem be.',
    'A 36-oson kiesett ideiglenes tömést pótoltam.',
    'A 36-os megnyitása után ideiglenes tömés.',
    'A 36-ost ideiglenesen lezártam.',
  ])('a ma készült ideiglenes tömés díjas marad: „%s”', text => {
    const r = run(text)
    expect(r.items).toEqual(['36:ideigtomes'])
    expect(r.fee).toBeGreaterThan(0)
  })
})

describe('B-176: ideiglenes zárás / tömés a gyökérkezelt fogon – díj nélkül', () => {
  const rootFee = () => run('36 gyökérkezelés.').fee
  it.each([
    'Gyökérkezelés a 36-oson. A 36-oson ideiglenes zárás.',
    'A 36-oson ideiglenes zárás. Gyökérkezelés a 36-oson.',
    'Gyökérkezelés a 36-oson, a 36-osra ideiglenes tömés.',
    'A 36-oson ideiglenes tömés. A 36-oson gyökérkezelés.',
  ])('„%s” → csak gyökérkezelés, lépés és anyag', text => {
    const fee = rootFee(), r = run(text)
    expect(r.items).toEqual(['36:gyoker'])
    expect(r.fee).toBe(fee)
    expect(r.notes['36:gyoker']).toContain('ideiglenes zárás')
    expect(r.lines).toContain('36: gyökérkezelés lépései: ideiglenes zárás.')
    expect(r.mats).toContain('Ideiglenes tömőanyag 1 adag')
    expect(r.nu).toEqual([])
  })
  it('trepanálás mellett is', () => {
    const r = run('Trepanálás a 36-oson. A 36-oson ideiglenes zárás.')
    expect(r.items).toEqual(['36:gy01'])
    expect(r.notes['36:gy01']).toContain('ideiglenes zárás')
  })
  it.each([
    'Gyökérkezelés a 36-oson. A 24-esen ideiglenes zárás.',
    '36 gyökérkezelés. A 24-esen ideiglenes tömés.',
  ])('más fogon díjas marad: „%s”', text => {
    const r = run(text)
    expect(r.items).toEqual(['24:ideigtomes', '36:gyoker'])
    expect(r.fee).toBe(rootFee() + run('A 24-esen ideiglenes zárás.').fee)
    expect(r.lines.some(l => l.startsWith('24: gyökérkezelés'))).toBe(false)
  })
  it('két fogra mondva csak a gyökérkezelt fogon díjmentes', () => {
    expect(run('A 36-oson és a 24-esen ideiglenes zárás. Gyökérkezelés a 36-oson.').items).toEqual(['24:ideigtomes', '36:gyoker'])
  })
  // fogszám nélkül mondott „ideiglenes tömés”: a korábbi díjszabás változatlan (külön döntés)
  it('fogszám nélkül mondva a korábbi viselkedés marad', () => {
    expect(run('A 46-os gyökérkezelés meg ideiglenes tömés.').items).toEqual(['46:gyoker', '46:ideigtomes'])
  })
})
