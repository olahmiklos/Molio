// B-175 (hibajavítási gyorsút): gyökérkezelés mellett az ideiglenes lezárás / zárás nem vész el szó nélkül – díj nélküli lépés és anyag (v2.19 7. pont díjszabálya), nem külön díjas tétel.
import { describe, expect, it } from 'vitest'
import * as vue from 'vue'
import { createPinia, setActivePinia } from 'pinia'

Object.assign(globalThis, { ref: vue.ref, computed: vue.computed, watch: vue.watch, reactive: vue.reactive, shallowRef: vue.shallowRef, useRuntimeConfig: () => ({ public: { dataSource: 'browser' } }), nextTick: vue.nextTick })
setActivePinia(createPinia())
const { useDataStore } = await import('../app/stores/data')
const { useTreatmentStore } = await import('../app/stores/treatment')
const { useDictStore } = await import('../app/stores/dict')
const data = useDataStore(); await data.load()
data.db.patients.push({ ...data.db.patients[2]!, id: 'p175', name: 'Próba Páciens', birth: '1985-01-01', healthWarning: '' })
const t = useTreatmentStore(), d = useDictStore(); d.init()

function run(text: string) {
  d.s.answers = []
  t.startNew('p175', { fresh: true }); t.s!.askN = 0; t.s!.askLater = {}; t.setText(text, 0); t.applyParse()
  return {
    items: t.doneItems.map(i => `${i.tooth ?? '–'}:${i.typeId}`).sort(), fee: t.itemTotal,
    notes: Object.fromEntries(t.doneItems.filter(i => i.note).map(i => [`${i.tooth}:${i.typeId}`, i.note])),
    lines: t.summaryLines.map(l => l.text), mats: t.summaryLines.filter(l => /Felhasznált anyag/.test(l.text)).map(l => l.text).join(), nu: t.notUnderstood,
    qs: t.askBlock!.questions.map(q => q.title),
  }
}
const fee = (id: string) => run(id).fee

describe('B-175: ideiglenes zárás gyökérkezelés mellett – díj nélkül, de látszik', () => {
  it.each([
    'Gyökérkezelés a 36-oson, ideiglenes lezárás.',
    'A 36-oson gyökérkezelés, ideiglenesen lezártam.',
    'Gyökérkezelés a 36-oson. Ideiglenes zárás.',
    '36 gyökérkezelés, ideiglenesen lezárva.',
    'A 36-os gyökérkezelése után ideiglenesen zártam le.',
    '36-os gyökérkezelés, lezártam ideiglenesen.',
    'Gyökérkezelés a 36-oson, a fog ideiglenesen le lett zárva.',
    '36 gyökérkezelés. A végén ideiglenesen lezártam.',
  ])('„%s” → csak 36 gyökérkezelés, díj nélküli zárás a tételnél', text => {
    const r = run(text)
    expect(r.items).toEqual(['36:gyoker'])
    expect(r.fee).toBe(fee('36 gyökérkezelés.'))
    expect(r.notes['36:gyoker']).toContain('ideiglenes zárás')
    expect(r.lines).toContain('36: gyökérkezelés lépései: ideiglenes zárás.')
    expect(r.mats).toContain('Ideiglenes tömőanyag 1 adag')
    expect(r.nu).toEqual([])
  })
  it('trepanálás mellett is díj nélkül', () => {
    const r = run('Trepanálás a 36-oson, ideiglenes lezárás.')
    expect(r.items).toEqual(['36:gy01'])
    expect(r.notes['36:gy01']).toBe('lépések: trepanálás, ideiglenes zárás')
  })
  it('más tétel fogára nem kerül át a jelölés', () => {
    const r = run('36 gyökérkezelés, 24 tömés. Ideiglenes zárás.')
    expect(r.items).toEqual(['24:tomes', '36:gyoker'])
    expect(r.lines).toContain('36: gyökérkezelés lépései: ideiglenes zárás.')
    expect(r.lines.some(l => l.startsWith('24: gyökérkezelés'))).toBe(false)
  })
  it.each([
    'Fog harminchat, trepanálás, csatornatágítás, kalcium-hidroxid betét, ideiglenes zárás.',
    '36 gyökérkezelés, kalcium-hidroxid betét. Ideiglenes zárás.',
  ])('gyógyszeres betét mellett nincs külön díjas ideiglenes tömés: „%s”', text => {
    expect(run(text).items).not.toContain('36:ideigtomes')
  })
  it.each([
    '36-os gyökérkezelés, az ideiglenes zárást eltávolítottam.',
    '36 gyökérkezelés, nem zártam le ideiglenesen.',
  ])('eltávolítás / tagadás nem ad tételt és jelölést: „%s”', text => {
    const r = run(text)
    expect(r.items).toEqual(['36:gyoker'])
    expect(r.notes['36:gyoker'] || '').not.toContain('ideiglenes zárás')
  })
  it('gyökérkezelés nélkül, önállóan mondva ideiglenes tömés tétel marad', () => {
    expect(run('A 36-ost ideiglenesen lezártam.').items).toEqual(['36:ideigtomes'])
  })
  it('a kimondott „ideiglenes tömés” tétel marad a gyökérkezelés mellett is', () => {
    expect(run('36 gyökérkezelés, ideiglenes tömés.').items).toEqual(['36:gyoker', '36:ideigtomes'])
  })
})
