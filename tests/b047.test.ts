// B-047 – gyorsút, regressziós teszt: a pótolt / diktált fogszámos fogszín az összefoglalóban, a kezelési soron (nem kétszer).
import { beforeAll, describe, expect, it } from 'vitest'
import * as vue from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { defaultItems, defaultTypes } from '../app/utils/defaults'
import { DEFAULT_STATUS_DICT } from '../app/utils/parser'
import { buildVocab } from '../app/utils/dict/vocab'
import { lfSummary } from '../app/utils/lfSet'
import { doneShades, withShade } from '../app/utils/v211b'

type Store = Awaited<ReturnType<typeof load>>['t']
async function load() {
  Object.assign(globalThis, { ref: vue.ref, computed: vue.computed, watch: vue.watch, reactive: vue.reactive, shallowRef: vue.shallowRef, useRuntimeConfig: () => ({ public: { dataSource: 'browser' } }), nextTick: vue.nextTick, onMounted: vue.onMounted })
  setActivePinia(createPinia())
  const { useDataStore } = await import('../app/stores/data')
  const { useTreatmentStore } = await import('../app/stores/treatment')
  const data = useDataStore()
  await data.load()
  data.db.patients.push({ id: 'pA', name: 'Kiss Anna', birth: '1980-01-01', taj: '', phone: '', email: '', address: '', healthWarning: '', internalNote: '', needsBuffer: false, dentition: 'permanent' as const, dentitionHistory: [], statuses: [], created: '2026-01-01', remind: 'none' as never, doctorId: data.db.doctors[0]!.id })
  return { t: useTreatmentStore(), data }
}
const lines = (t: Store) => t.summaryLines.map(l => `${l.section}|${l.text}`)
const count = (l: string[], re: RegExp) => l.filter(x => re.test(x)).length

describe('B-047: a pótolt fogszín az összefoglalóban', () => {
  let t: Store
  beforeAll(async () => { t = (await load()).t })
  it('a „Hiányzik:” sorból pótolt „Fog 36, fogszín a2.” az Elvégzett kezelés soron, fogszámmal; a hiány eltűnik', () => {
    t.startNew('pA'); t.setText('Fog harminchat, kompozit tömés.', 0); t.applyParse()
    const m = t.reqMissing.find(x => x.field === 'fogszin' && x.tooth === 36)
    expect(m).toBeTruthy()
    t.fillReq(m!, 'a2'); t.applyParse()
    expect(t.s!.text).toMatch(/Fog 36, fogszín a2\.$/)
    expect(t.reqMissing.some(x => x.field === 'fogszin')).toBe(false)
    const l = lines(t)
    expect(l.some(x => /^Elvégzett kezelés\|36-os fog – .*tömés.*, fogszín A2\.$/.test(x))).toBe(true)
    expect(count(l, /A2/i)).toBe(1)
    t.cancel()
  })
  it('a diktált fogszín is („…, fogszín A3.” ugyanabban a mondatban) a kezelési soron', () => {
    t.startNew('pA'); t.setText('Fog harminchat, okkluzális kompozit tömés, fogszín A3.', 0); t.applyParse()
    const l = lines(t)
    expect(l.some(x => /^Elvégzett kezelés\|36-os fog – .*\(O\), fogszín A3\.$/.test(x))).toBe(true)
    expect(count(l, /fogszín A3/)).toBe(1) // v2.20 4. pont 9.: az anyagsorban az „A3” a kompozit neve
    t.cancel()
  })
  // B-083 (v2.17): a fogszám nélküli „Fogszín A2.” a fogszínt igénylő tételhez kerül (nem külön Megjegyzés); tétel nélkül (LF-022) Megjegyzés marad
  it('a különálló „Fogszín A2.” mondat a tömés tételéhez kerül, és nem kerül kétszer (B-083)', () => {
    t.startNew('pA'); t.setText('Fog harminchat, kompozit tömés. Fogszín A2.', 0); t.applyParse()
    const l = lines(t)
    expect(l.some(x => /^Elvégzett kezelés\|36-os fog – .*tömés.*, fogszín A2\.$/.test(x))).toBe(true)
    expect(l.some(x => /^Megjegyzés\|/.test(x))).toBe(false)
    expect(count(l, /A2/)).toBe(1)
    t.cancel()
  })
})

describe('B-047: tiszta függvények és a labor összefoglaló-lánca', () => {
  const items = defaultItems(), types = defaultTypes()
  const ctx = { items, types, vocab: buildVocab({ items, types, statusDict: DEFAULT_STATUS_DICT }), statusDict: DEFAULT_STATUS_DICT }
  it('withShade / doneShades', () => {
    expect(withShade('36-os fog – Tömés (O).', 'A2')).toBe('36-os fog – Tömés (O), fogszín A2.')
    expect(withShade('36-os fog – Tömés.', undefined)).toBe('36-os fog – Tömés.')
    const f = { byTooth: { 36: { fogszin: 'A2' } }, all: {} }
    expect(doneShades([{ tooth: 36, typeId: 'tomes' }], f, [], types)).toEqual(['A2'])
    expect(doneShades([{ tooth: 36, typeId: 'tomes' }], f, ['Fogszín A2.'], types)).toEqual([undefined])
    expect(doneShades([{ tooth: 36, typeId: 'tomes' }, { tooth: 36, typeId: 'tomes' }], f, [], types)).toEqual(['A2', undefined])
  })
  it('lfSummary: „Fog 36, kompozit tömés. Fog 36, fogszín a2.” → a kezelési soron; „Fogszín A2.” Megjegyzés', () => {
    const a = lfSummary('Fog harminchat, kompozit tömés. Fog 36, fogszín a2.', ctx)
    expect(a.some(l => l.section === 'Elvégzett kezelés' && /36.*fogszín A2\.$/.test(l.text))).toBe(true)
    const b = lfSummary('Fogszín A2.', ctx)
    expect(b.some(l => l.section === 'Megjegyzés' && /A2/.test(l.text))).toBe(true)
  })
})
