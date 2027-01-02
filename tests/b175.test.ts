// B-175 (hibajavítási gyorsút): gyökérkezelés mellett az ideiglenes lezárás / zárás nem vész el szó nélkül – Ideiglenes tömés (TO03) tétel.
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
  return { items: t.doneItems.map(i => `${i.tooth ?? '–'}:${i.typeId}`).sort(), qs: t.askBlock!.questions.map(q => q.title) }
}

describe('B-175: ideiglenes lezárás / zárás → ideiglenes tömés', () => {
  it.each([
    'Gyökérkezelés a 36-oson, ideiglenes lezárás.',
    'A 36-oson gyökérkezelés, ideiglenesen lezártam.',
    'Gyökérkezelés a 36-oson. Ideiglenes zárás.',
    '36 gyökérkezelés, ideiglenesen lezárva.',
    'A 36-os gyökérkezelése után ideiglenesen zártam le.',
    '36-os gyökérkezelés, lezártam ideiglenesen.',
    'Gyökérkezelés a 36-oson, a fog ideiglenesen le lett zárva.',
  ])('„%s” → 36 gyökérkezelés + ideiglenes tömés', text => {
    expect(run(text).items).toEqual(['36:gyoker', '36:ideigtomes'])
  })
  it('trepanálás mellett is tétel', () => {
    expect(run('Trepanálás a 36-oson, ideiglenes lezárás.').items).toEqual(['36:gy01', '36:ideigtomes'])
  })
  it('több fogú kezelésben a B-173 szabály: rákérdez', () => {
    const r = run('36 gyökérkezelés, 24 tömés. Ideiglenes zárás.')
    expect(r.items).toEqual(['24:tomes', '36:gyoker'])
    expect(r.qs.some(q => /Ideiglenes tömés – melyik fog\?/.test(q))).toBe(true)
  })
  it.each([
    'Fog harminchat, trepanálás, csatornatágítás, kalcium-hidroxid betét, ideiglenes zárás.',
    '36 gyökérkezelés, kalcium-hidroxid betét. Ideiglenes zárás.',
  ])('gyógyszeres betét mellett nincs külön díjas ideiglenes tömés (v2.19 7. pont): „%s”', text => {
    expect(run(text).items).not.toContain('36:ideigtomes')
  })
  it.each([
    '36-os gyökérkezelés, az ideiglenes zárást eltávolítottam.',
    '36 gyökérkezelés, nem zártam le ideiglenesen.',
  ])('eltávolítás / tagadás nem ad tételt: „%s”', text => {
    expect(run(text).items).toEqual(['36:gyoker'])
  })
})
