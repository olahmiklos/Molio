// B-170: igealak, igéből levágott csonk és műveletnév nem lesz új anyag; új anyagnál nincs előre kijelölt válasz. Minden adat kitalált.
import { describe, expect, it } from 'vitest'
import * as vue from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { isVerbForm } from '../app/utils/newMaterial'

async function store() {
  Object.assign(globalThis, { ref: vue.ref, computed: vue.computed, watch: vue.watch, reactive: vue.reactive, shallowRef: vue.shallowRef, useRuntimeConfig: () => ({ public: { dataSource: 'browser' } }), nextTick: vue.nextTick })
  setActivePinia(createPinia())
  const { useDataStore } = await import('../app/stores/data')
  const { useTreatmentStore } = await import('../app/stores/treatment')
  const data = useDataStore(); await data.load()
  data.db.patients.push({ ...data.db.patients[2]!, id: 'pb170', name: 'Próba Páciens', birth: '1985-01-01', healthWarning: '' })
  const t = useTreatmentStore()
  const dictate = (text: string) => { t.startNew('pb170'); t.setText(text, 0); t.applyParse() }
  const newQs = () => [...t.askBlock.questions, ...t.askBlock.rest].filter(q => q.title.startsWith('Új anyag'))
  return { t, data, dictate, newQs, list: () => t.doneItems.map(i => `${i.tooth}:${i.typeId}`) }
}

describe('B-170: nem anyagnév', () => {
  it('igealak, csonk, igekötő; anyagnév (tárgyragosan is) nem igealak', () => {
    for (const w of ['megvolt', 'megvol', 'megtortent', 'megtorten', 'elment', 'ment', 'el', 'kimaradt', 'elkeszult', 'megvizsgalt', 'sikerult']) expect(isVerbForm(w), w).toBe(true)
    for (const w of ['gelt', 'cement', 'sealant', 'benzokaint', 'lidokaint', 'kollagent', 'guidor', 'teflon', 'biodentin']) expect(isVerbForm(w), w).toBe(false)
  })
  it('eltérő szerkezetű mondatokra nincs „Új anyag” kérdés', async () => {
    const { dictate, newQs } = await store()
    for (const s of ['36-os tömés megvolt.', '46-os foghúzás. Megtörtént.', 'Az anesztézia megtörtént, 36 tömés.', '36 foghúzás, az érzéstelenítés rendben ment el.', 'A kezelés simán elment, 46 tömés.',
      '16-os gyökérkezelés, anesztézia megvolt, minden rendben ment.', '36 tömés, érzéstelenítés.', '46 tömés, ment el.', '36 tömés, minden kimaradt.']) {
      dictate(s)
      expect(newQs().map(q => q.title), s).toEqual([])
    }
  })
  it('a „vezetéses anesztézia” a kezelés marad, nem anyag', async () => {
    const { dictate, newQs, list } = await store()
    dictate('Egy ampulla érzéstelenítő, vezetéses anesztézia.')
    expect(newQs()).toEqual([])
    expect(list().some(x => x.endsWith(':vezeteses'))).toBe(true)
  })
})

describe('B-170: új anyagnál nincs előre kijelölt válasz', () => {
  it('a „Rendben” nem vesz fel anyagot, a tétel tisztázandó marad', async () => {
    const { t, data, dictate, newQs } = await store()
    dictate('36 tömés, teflon zárás.')
    const q = newQs()[0]!
    expect(q.title).toBe('Új anyag: Teflon')
    expect(q.suggested).toBeUndefined()
    const n = data.db.items.length
    t.acceptAsks()
    expect(data.db.items.length).toBe(n)
    expect(t.askBlock.rest.map(v => v.title)).toContain('Új anyag: Teflon')
  })
  it('a „Új anyag” válasz koppintásra továbbra is felveszi', async () => {
    const { t, data, dictate, newQs } = await store()
    dictate('36 tömés, teflon zárás.')
    const n = data.db.items.length
    t.answerAsk(newQs()[0]!.key, 'new:Teflon')
    expect(data.db.items.length).toBe(n + 1)
  })
})
