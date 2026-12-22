// B-154: a kimondott BNO-diagnózis nem „nem értett” rész, és kezelt fogon nem fogállapot-változás. Kitalált adatok.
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
import { maskBno } from '../app/utils/v226'

describe('B-154', () => {
  it('dentin szuvasodása + tömés: diagnózis, nincs „nem értettem”, nincs fogállapot-változás és státuszfelvétel', async () => {
    for (const txt of ['36-os fog, dentin szuvasodása, okkluzális kompozit tömés. Rendelői fogfehérítés.']) {
      const { t, dictate } = await load()
      dictate(txt)
      expect(t.bnoSaid.map(h => `${h.tooth}:${h.code}`)).toEqual(['36:K0210'])
      expect(t.askBlock.notUnderstood.join(' ')).not.toMatch(/dentin/i)
      expect(t.statusChanges.filter(c => c.tooth === 36)).toEqual([])
      expect(t.visitNow).not.toContain('status')
    }
  })
  it('az önálló fogállapot-szó változatlan; a maszk a fogállapot-sorok szavait nem érinti', async () => {
    const { t, dictate } = await load()
    dictate('A 36-os szuvas, tömés.')
    expect(t.statusChanges.flatMap(c => c.to)).toContain('szuvas')
    for (const s of ['szuvas', 'retineált', 'gyökérmaradvány', 'hiányzik']) expect(maskBno(`A 36-os ${s}.`)).toBe(`A 36-os ${s}.`)
    expect(maskBno('36, dentin szuvasodása, tömés')).toBe('36, , tömés')
  })
})
