// B-152: a Tisztázandó tétel és a ki nem mondott fog nem kerülhet a szakmai összefoglalóba. Kitalált adatok; az AI-válasz mockolt.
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
import { screenProText, stripHeld } from '../app/utils/proScreen'
import { regenRecordPro } from '../app/utils/v226'

const DICT = 'Bal alsó hetes okkluzális kompozit tömés, A3. Jobban sohatos gyökérkezelés.'
const AI = 'A beteg a bal alsó hetes fogának okkluzális kompozit tömését és jobb alsó hetes fogának gyökérkezelését kapta.'
const reply = (text: string, seen: unknown[] = []) => vi.fn(async (_u: string, o: { body: string }) => { seen.push(JSON.parse(o.body)); return new Response(JSON.stringify({ ok: true, text })) })
const held = [{ heard: 'Jobban sohatos gyökérkezelés', typeIds: ['gyoker'] }]

describe('B-152', () => {
  it('a kérésbe nem megy a tisztázandó tagmondat; a ki nem mondott fogas mondat helyére a rögzített kezelés kerül', async () => {
    const { t, dictate, save } = await load()
    const seen: { dictated: string; facts: string[] }[] = []
    vi.stubGlobal('fetch', reply(AI, seen))
    vi.stubGlobal('navigator', { onLine: true })
    dictate(DICT)
    await t.runProSum()
    expect(seen.at(-1)!.dictated).not.toMatch(/gyökérkezel|sohatos/i)
    expect(seen.at(-1)!.facts.join(' ')).not.toMatch(/gyökérkezel/i)
    expect(t.s!.pro!.text).toContain('37-es fog')
    expect(t.s!.pro!.text).not.toMatch(/gyökérkezel|jobb alsó/i)
    const r = save()
    expect(r.summary!.pro?.text || r.summary!.text).not.toMatch(/gyökérkezel|jobb alsó/i)
    expect(r.text).toContain('gyökérkezelés')
    expect(r.clarify!.length).toBe(1)
  })
  it('szűrő: ki nem mondott fog tisztázandó nélkül is kiesik; a tiszta szöveg változatlan', () => {
    const src = { dictated: 'Bal alsó hetes okkluzális kompozit tömés.', facts: ['Elvégzett kezelés: 37-es fog – tömés (O).'], teeth: [37] }
    const ok = 'A 37-es fog okkluzális kompozit tömése elkészült.'
    expect(screenProText(ok, src, [], types)).toEqual({ text: ok, removed: [] })
    const r = screenProText(ok + ' A jobb alsó hetes fog is ellátásra került.', src, [], types)
    expect(r.text).toBe(ok)
    expect(r.removed.length).toBe(1)
    expect(stripHeld(DICT, held, [37])).toBe('Bal alsó hetes okkluzális kompozit tömés, A3.')
    expect(stripHeld(DICT, [], [37])).toBe(DICT)
  })
  it('a lezárt kezelés újragenerálása: a még nyitott tétel mondata nem kerül a kartonra', async () => {
    const { db, dictate, save } = await load()
    dictate(DICT)
    const r = save()
    r.summary!.pro = { text: 'régi', ai: 'régi', edited: false }; r.summary!.proRegen = 'run'
    const seen: { dictated: string }[] = []
    await regenRecordPro(db, r.id, { ai: true, device: 'x', by: 'o', input: s => s, fetcher: reply('A 37-es fog tömése elkészült. A 47-es fog gyökérkezelése megtörtént.', seen) as never })
    expect(seen[0]!.dictated).not.toMatch(/gyökérkezel/i)
    expect(r.summary!.pro!.text).toBe('A 37-es fog tömése elkészült.')
  })
})
