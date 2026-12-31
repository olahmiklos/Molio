// Demó v2.30 – gyűjtő v2.30 1. pont (B-169): a „melyik fog?” kérdés gyors gombjai és legördülője a kezelés díjlista-érvényességi adatához igazodik
import { describe, expect, it } from 'vitest'
import * as vue from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { scopeAgeWarn, scopeTeeth } from '../app/utils/toothScope'
import { isPrimary } from '../app/utils/teeth'

Object.assign(globalThis, { ref: vue.ref, computed: vue.computed, watch: vue.watch, reactive: vue.reactive, shallowRef: vue.shallowRef, useRuntimeConfig: () => ({ public: { dataSource: 'browser' } }), nextTick: vue.nextTick })
setActivePinia(createPinia())
const { useDataStore } = await import('../app/stores/data')
const { useTreatmentStore } = await import('../app/stores/treatment')
const data = useDataStore(); await data.load()
data.db.patients.push({ ...data.db.patients[2]!, id: 'p2301', name: 'Próba Felnőtt', birth: '1985-01-01', healthWarning: '' })
data.db.patients.push({ ...data.db.patients[2]!, id: 'p2302', name: 'Próba Gyerek', birth: '2019-03-01', healthWarning: '' })
const t = useTreatmentStore()
const toothQ = (pid: string, text: string) => { t.startNew(pid); t.setText(text, 0); t.applyParse(); return { q: t.askBlock.questions.find(q => /melyik fog\?/.test(q.title)), items: t.doneItems.map(i => `${i.tooth}:${i.typeId}`) } }

describe('v2.30 1. pont – a fogválasztó a kezeléshez illő fogakat kínálja (B-169)', () => {
  it('scopeTeeth: tejfog → 51–85 (20 fog), nyolcas → 18/28/38/48, maradó → 11–48 (32 fog)', () => {
    expect(scopeTeeth('primary')).toHaveLength(20); expect(scopeTeeth('primary').every(isPrimary)).toBe(true)
    expect(scopeTeeth('wisdom').sort()).toEqual([18, 28, 38, 48])
    expect(scopeTeeth('permanent')).toHaveLength(32); expect(scopeTeeth('permanent').some(isPrimary)).toBe(false)
  })
  it('B-169: felnőttnél „Tejfog eltávolítása a 36-oson.” → fog nélküli kérdés, a legördülő csak tejfogakat kínál, életszerűségi jelzéssel; magától semmi nem kerül be', () => {
    const { q, items } = toothQ('p2301', 'Tejfog eltávolítása a 36-oson.')
    expect(q).toBeTruthy(); expect(q!.heard).toMatch(/hallott: 36/)
    expect(q!.teeth).toEqual(scopeTeeth('primary'))
    expect(q!.choices.every(c => isPrimary(Number(c.id)))).toBe(true)
    expect(q!.warn).toMatch(/Tejfogra szóló kezelés \d+ éves páciensnél/)
    expect(q!.suggested).toBeUndefined()
    expect(items.some(i => /ss02/.test(i))).toBe(false)
  })
  it('a választott tejfog (75) a válaszra kerül be; gyereknél nincs életszerűségi jelzés', () => {
    const { q } = toothQ('p2301', 'Tejfog eltávolítása a 36-oson.')
    t.answerAsk(q!.key, '75')
    expect(t.doneItems.map(i => `${i.tooth}:${i.typeId}`)).toContain('75:ss02')
    expect(toothQ('p2302', 'Tejfog eltávolítása a 36-oson.').q!.warn).toBeUndefined()
  })
  it('a bölcsességfog-eset változatlan (18/28/38/48), az érvényességi adat nélküli kezelésnél nincs külön kínálat', () => {
    const w = toothQ('p2301', 'Felső bölcsességfog eltávolítása a 26-oson.').q!
    expect(w.teeth!.sort()).toEqual([18, 28, 38, 48]); expect(w.choices.map(c => c.id).sort()).toEqual(['18', '28', '38', '48'])
    expect(scopeAgeWarn(undefined, 40)).toBeUndefined(); expect(scopeAgeWarn('permanent', 4)).toMatch(/Maradó fogra/)
  })
})
