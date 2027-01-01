// B-171, B-172, B-173 (hibajavítási gyorsút, demó v2.30b): a diktálás-értelmező – semmi nem vész el szó nélkül, csendes fogszám-beírás nincs.
import { describe, expect, it } from 'vitest'
import * as vue from 'vue'
import { createPinia, setActivePinia } from 'pinia'

Object.assign(globalThis, { ref: vue.ref, computed: vue.computed, watch: vue.watch, reactive: vue.reactive, shallowRef: vue.shallowRef, useRuntimeConfig: () => ({ public: { dataSource: 'browser' } }), nextTick: vue.nextTick })
setActivePinia(createPinia())
const { useDataStore } = await import('../app/stores/data')
const { useTreatmentStore } = await import('../app/stores/treatment')
const { useDictStore } = await import('../app/stores/dict')
const data = useDataStore(); await data.load()
data.db.patients.push({ ...data.db.patients[2]!, id: 'p171', name: 'Próba Páciens', birth: '1985-01-01', healthWarning: '' })
const t = useTreatmentStore(), d = useDictStore(); d.init()

function run(text: string) {
  d.s.answers = []
  t.startNew('p171', { fresh: true }); t.s!.askN = 0; t.s!.askLater = {}; t.setText(text, 0); t.applyParse()
  const b = t.askBlock
  return {
    items: t.doneItems.map(i => `${i.tooth ?? '–'}:${i.typeId}`).sort(),
    qs: (b?.questions || []).map(q => ({ key: q.key, title: q.title, heard: q.heard || '', choices: (q.choices || []).map(c => c.id), suggested: q.suggested })),
    nu: b?.notUnderstood || [],
    inferred: t.inferredMarks.map(m => m.label),
  }
}
const toothQ = (r: ReturnType<typeof run>) => r.qs.find(q => /melyik fog\?/.test(q.title))
const gradeQ = (r: ReturnType<typeof run>) => r.qs.find(q => /melyik fokozat\?/.test(q.title))

describe('B-172: a bölcsességfog-eltávolítás után mondott oldal / állcsont', () => {
  it('„Bölcsességfog eltávolítása bal lent.” – tétel a 38-ason, fokozat-kérdés, nincs „Nem értettem” sor', () => {
    const r = run('Bölcsességfog eltávolítása bal lent.')
    expect(r.items).toEqual([])
    expect(gradeQ(r)!.title).toContain('38')
    expect(toothQ(r)).toBeUndefined()
    expect(r.nu).toEqual([])
    const q = t.askBlock!.questions.find(v => /melyik fokozat\?/.test(v.title))!
    t.answerAsk(q.key, 'ss05_2')
    expect(t.doneItems.map(i => `${i.tooth}:${i.typeId}`)).toEqual(['38:ss05_2'])
  })
  it('„Bal lent bölcsességfog eltávolítása, második fokozat.” – 38-as tétel, mellette nincs „Nem értettem” sor', () => {
    const r = run('Bal lent bölcsességfog eltávolítása, második fokozat.')
    expect(r.items).toEqual(['38:ss05_2']); expect(r.qs).toEqual([]); expect(r.nu).toEqual([])
  })
  it('az elöl és a hátul álló oldalszó ugyanazt adja', () => {
    for (const [a, b] of [['Bal lent bölcsességfog eltávolítása.', 'Bölcsességfog eltávolítása bal lent.'], ['Jobb felső bölcsességfog eltávolítása, harmadik fokozat.', 'Bölcsességfog eltávolítása jobb fent, harmadik fokozat.'], ['Bal felső bölcsességfog eltávolítása.', 'Bölcsességfog eltávolítása, bal felső.']]) {
      const ra = run(a), rb = run(b)
      expect(rb.items, b).toEqual(ra.items)
      expect(rb.qs.map(q => q.title), b).toEqual(ra.qs.map(q => q.title))
      expect(rb.nu, b).toEqual([]); expect(ra.nu, a).toEqual([])
    }
    expect(run('Bölcsességfog eltávolítása jobb fent, harmadik fokozat.').items).toEqual(['18:ss05_3'])
  })
  it('B-168 változatlan: „Jobb alsó nyolcas eltávolítása.” jelzés marad; „Kivettem a nyolcast alul balra.” 38 foghúzás', () => {
    expect(run('Jobb alsó nyolcas eltávolítása.').items).toEqual([])
    expect(run('Kivettem a nyolcast alul balra.').items).toEqual(['38:huzas'])
  })
})

describe('B-171: „a másik oldalon is” – nem vész el szó nélkül', () => {
  it('a hibanapló két mondata: egy tétel a kimondott fogon, a második fog nélkül, „melyik fog?” kérdéssel, a túloldali fog előjelölve', () => {
    for (const [s, own, mir] of [['A 36-os foghúzás. A másik oldalon is húzás.', 36, 46], ['Foghúzás a 46-oson, a másik oldalon is húzás.', 46, 36]] as const) {
      const r = run(s)
      expect(r.items, s).toEqual([`${own}:huzas`])
      const q = toothQ(r)!
      expect(q, s).toBeTruthy()
      expect(q.title, s).toContain('Foghúzás')
      expect(q.choices[0], s).toBe(String(mir))
      expect(q.choices, s).not.toContain(String(own))
      expect(q.suggested, s).toBe(String(mir))
      expect(q.heard, s).toContain(`${own} túloldala`)
      expect(r.nu, s).toEqual([])
    }
  })
  it('a válasz után a második húzás a választott fogon van', () => {
    run('A 36-os foghúzás. A másik oldalon is húzás.')
    const q = t.askBlock!.questions.find(v => /melyik fog\?/.test(v.title))!
    t.answerAsk(q.key, '46')
    expect(t.doneItems.map(i => `${i.tooth}:${i.typeId}`).sort()).toEqual(['36:huzas', '46:huzas'])
  })
  it('rokon alakok: túloldalon, szemközti oldalon, „ugyanez a másik oldalon”, művelet nélkül is', () => {
    for (const [s, typ] of [['A 16-os tömés, a túloldalon is tömés.', 'tomes'], ['A 36-os foghúzás. A szemközti oldalon is.', 'huzas'], ['36 tömés. Ugyanez a másik oldalon.', 'tomes'], ['36 gyökérkezelés, a túloldalon is.', 'gyoker']] as const) {
      const r = run(s)
      expect(r.items.length, s).toBe(1)
      const q = toothQ(r)!
      expect(q, s).toBeTruthy()
      expect(q.key, s).toContain(typ)
      expect(q.suggested, s).toBeTruthy()
      expect(r.nu, s).toEqual([])
    }
  })
  it('több fog a másik oldalon: a túloldali fogak a válaszgombok, előjelölés nélkül', () => {
    const r = run('A 36-os és 37-es tömés, a másik oldalon is tömés.')
    expect(r.items).toEqual(['36:tomes', '37:tomes'])
    expect(toothQ(r)!.choices).toEqual(['46', '47'])
    expect(toothQ(r)!.suggested).toBeUndefined()
  })
  it('„másik oldal” nélkül nincs új kérdés', () => {
    const r = run('A 36-os foghúzás.')
    expect(r.items).toEqual(['36:huzas']); expect(r.qs).toEqual([])
  })
})
