// B-153: a Tisztázandó tétel jóváhagyása (és az utólagos szerkesztés) után a Jelentés újraszámolódik. Kitalált adatok.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import * as vue from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { approveClarify, clarifyTasks, dropClarify, fillClarify, openClarify } from '../app/utils/clarify'
import { addDays, today } from '../app/utils/dates'
import { defaultItems, defaultTypes } from '../app/utils/defaults'
import { preprocess } from '../app/utils/dict/pipeline'
import { buildVocab } from '../app/utils/dict/vocab'
import { lfFacts } from '../app/utils/lfSet'
import { matStem } from '../app/utils/newMaterial'
import { DEFAULT_STATUS_DICT } from '../app/utils/parser'
import { seed } from '../app/utils/seed'
import { expiryRows } from '../app/utils/stock'
import { ensureV211 } from '../app/utils/v211'
import { canalNames } from '../app/utils/v211b'
import { closingPick } from '../app/utils/v212'
import { checkProSummary, dropFabricated } from '../app/utils/v213c'
import { buildTasks } from '../app/utils/v22'
import { todoAlerts } from '../app/utils/v24'
import { dropUnsaid } from '../app/utils/v225'
import type { DB, PlannedItem } from '../app/utils/types'
import { PRO_ONLY_SAID, PRO_SYSTEM } from '../worker/index'
import worker from '../worker/index'
const items = defaultItems(), types = defaultTypes(), d = today()
const C = { items, types, statusDict: DEFAULT_STATUS_DICT, vocab: buildVocab({ items, types, statusDict: DEFAULT_STATUS_DICT }) }
const F = (t: string) => lfFacts(t, C)
const D = (t: string) => F(t).elvégzett!.slice().sort()
const Q = (t: string) => Object.fromEntries((F(t).mennyiség || []).map(x => x.split('=')))
const news = (t: string) => preprocess(t, { vocab: C.vocab, materials: items, types }).flags.filter(f => f.kind === 'material').map(f => f.data!.name)
const src = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8') as string
async function load() {
  vi.resetModules()
  Object.assign(globalThis, { ref: vue.ref, computed: vue.computed, watch: vue.watch, reactive: vue.reactive, shallowRef: vue.shallowRef, useRuntimeConfig: () => ({ public: { dataSource: 'browser' } }), nextTick: vue.nextTick })
  setActivePinia(createPinia())
  const { useDataStore } = await import('../app/stores/data')
  const { useTreatmentStore } = await import('../app/stores/treatment')
  const data = useDataStore(); await data.load()
  const db = data.db
  db.patients.push({ ...db.patients[2]!, id: 'p225', name: 'Próba Páciens', birth: '1985-01-01', healthWarning: '' })
  const t = useTreatmentStore()
  const dictate = (text: string, plan: PlannedItem[] = []) => { t.startNew('p225'); if (plan.length) { t.s!.planItems = plan; t.s!.hasPlan = true } t.setText(text, 0); t.applyParse() }
  const list = () => t.doneItems.map(i => `${i.tooth}:${i.typeId}`).sort()
  const ask = () => t.askBlock.questions.map(q => q.title)
  const qty = (id: string) => t.rows.filter(r => r.id === id && r.checked).reduce((a, r) => a + r.qty, 0)
  const save = () => { const r = t.approve('done', closingPick(t.closing()!.rows, {})) as { recordId: string }; return db.records.find(x => x.id === r.recordId)! }
  return { data, db, t, dictate, list, ask, qty, save }
}
afterEach(() => { vi.unstubAllGlobals() })
const P = (tooth: number | null, typeId: string): PlannedItem => ({ tooth, typeId, surfaces: [] })
import { reportTasks, setReportDiag } from '../app/utils/v226'

describe('B-153', () => {
  it('a jóváhagyott tétel új ⚠ sorként és Teendőként jelenik meg; a választott diagnózis megmarad', async () => {
    const { db, t, dictate, save } = await load()
    dictate('Bal alsó hetes okkluzális kompozit tömés, A3. Jobban sohatos gyökérkezelés.')
    const r = save()
    expect(r.report!.rows.map(x => x.tooth)).toEqual([37])
    setReportDiag(db, r.id, 0, 'K0210', 'o')
    const c = r.clarify![0]!
    expect(fillClarify(db, r.id, c.id, { tooth: 46 }, 'a')).toBe(true)
    expect(r.report!.rows.length).toBe(1)
    approveClarify(db, r.id, c.id, 'o')
    expect(r.report!.rows.map(x => [x.tooth, x.bno, x.missing])).toEqual([[37, 'K0210', undefined], [46, undefined, ['diagnózis']]])
    expect(reportTasks(db).filter(v => v.r.id === r.id).map(v => v.x.tooth)).toEqual([46])
    expect(r.items!.find(i => i.id === r.report!.rows[0]!.itemId)!.diag!.code).toBe('K0210')
  })
  it('utólagos szerkesztés (a tételek új azonosítót kapnak): a diagnózis megmarad, a sorok nem duplázódnak', async () => {
    const { db, t, dictate, save } = await load()
    dictate('A 37-es okkluzális kompozit tömés. A 46-os gyökérkezelés.')
    const r = save()
    expect(r.report!.rows.map(x => x.tooth).sort()).toEqual([37, 46])
    setReportDiag(db, r.id, r.report!.rows.findIndex(x => x.tooth === 37), 'K0210', 'o')
    t.editRecord(r.id)
    t.approve('done', closingPick(t.closing()!.rows, {}))
    const n = db.records.find(x => x.id === r.id)!
    expect(n.report!.rows.map(x => [x.tooth, x.bno])).toEqual([[37, 'K0210'], [46, undefined]])
    expect(n.report!.rows.map(x => x.itemId)).toEqual(n.items!.map(i => i.id))
    expect(n.items!.find(i => i.tooth === 37)!.diag!.code).toBe('K0210')
  })
})
