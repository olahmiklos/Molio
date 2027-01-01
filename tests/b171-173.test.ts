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
