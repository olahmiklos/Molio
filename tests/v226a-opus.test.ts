// Demó v2.26a (Opus-rész) – gyűjtő v2.26 6., 8. pont, B-148, B-150. Minden beteg- és kezelési adat kitalált.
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

import { BASE_ROWS, baseWords, dictNeakRows, statusBno } from '../app/utils/dict/base'
import { NEAK_LIST, SOURCES } from '../app/utils/dict/baseData06'
import { bnoHits, ensureV226, neakOf, regenRecordPro, reportTasks, setReportDiag } from '../app/utils/v226'

describe('6. pont: alapszótár v0.6', () => {
  it('433 sor; 54 meglévő sor NEAK-kóddal, 6 fogállapot-sor BNO-kóddal; 90 új NEAK-sor, 107 BNO-sor; 141 NEAK-kód, 3 forrás', () => {
    expect(BASE_ROWS.length).toBe(433)
    expect(BASE_ROWS.filter(r => r.id <= 'SZ-236' && r.neak).length).toBe(54)
    expect(BASE_ROWS.filter(r => r.id <= 'SZ-236' && r.bno).map(r => r.id)).toEqual(['SZ-038', 'SZ-039', 'SZ-040', 'SZ-045', 'SZ-050', 'SZ-054'])
    expect(BASE_ROWS.filter(r => r.id >= 'SZ-237' && r.id <= 'SZ-326' && r.neak).length).toBe(90)
    expect(BASE_ROWS.filter(r => r.cat === 'Diagnózis (BNO)' && r.bno).length).toBe(107)
    expect(NEAK_LIST.length).toBe(141); expect(SOURCES.map(s => s.id)).toEqual(['F-001', 'F-002', 'F-003'])
  })
  it('3b: a díjlistán is szereplő NEAK-sor diktálási kulcsszó – adatból: a díjlista változásával a kör is változik', () => {
    const names = types.map(t => t.name), kw = dictNeakRows(names)
    expect(kw.has('SZ-299') && kw.has('SZ-300')).toBe(true) // helyi fluoridálás ↔ Fluoridálás
    expect(kw.has('SZ-262')).toBe(false) // gingivectomia: nincs a díjlistán
    expect(dictNeakRows(names.filter(n => !/^fluorid/i.test(n))).has('SZ-299')).toBe(false)
    const w = new Set(baseWords(names).map(b => b.word))
    expect(w.has('segedeszkozzel')).toBe(true); expect(w.has('gingivectomia')).toBe(false); expect(w.has('fogbelgyulladas')).toBe(false)
  })
  it('a 6 fogállapot-sor felismerése nem változik; a fogállapot kódja a BNO-választék', async () => {
    const { t, dictate } = await load()
    for (const [txt, n, st] of [['A 38-as retineált.', 38, 'retinalt'], ['A 46-os gyökérmaradvány.', 46, 'gyokermaradvany'], ['A 16-os hiányzik.', 16, 'hianyzik'], ['A 36-os szuvas, tömés.', 36, 'szuvas']] as const) {
      dictate(txt); expect(t.statusChanges.filter(c => c.tooth === n).flatMap(c => c.to)).toContain(st)
    }
    expect(statusBno('retinealt')).toEqual(['K0100', 'K0110']); expect(statusBno('szuvas')).toEqual(['K0200', 'K0210', 'K0220', 'K0290'])
  })
  it('3c: a kimondott BNO-diagnózis a Jelentésbe és az összefoglaló Diagnózis szakaszába kerül, a fogtérképre nem; az állapotkészlet változatlan', async () => {
    const { db, t, dictate } = await load()
    const ids = db.settings.statusDict.map(d => d.id).join()
    dictate('A 36-os fog, dentin szuvasodása. Okkluzális kompozit tömés.')
    expect(t.bnoSaid.map(h => `${h.tooth}:${h.code}`)).toEqual(['36:K0210'])
    expect(t.summaryLines.filter(l => l.section === 'Diagnózis').map(l => l.text).join(' ')).toContain('K02.1')
    expect(t.statusChanges.flatMap(c => c.to).some(x => /^K\d/.test(x))).toBe(false)
    expect(db.settings.statusDict.map(d => d.id).join()).toBe(ids)
    expect(bnoHits('Nincs diagnózis.', () => [])).toEqual([])
  })
})

describe('8. pont: Jelentés fül', () => {
  it('a Lezárás megnyitásakor frissül; utána változásnál jelez; magán: diagnózis kell, a kód nélküli kezelés „nem jelentendő”', async () => {
    const { t, dictate } = await load()
    dictate('A 36-os fog, dentin szuvasodása, okkluzális kompozit tömés. Rendelői fogfehérítés.')
    expect(t.report).toBeNull()
    t.closing()
    const rep = t.report!
    expect(rep.fin).toBe('magan')
    const r36 = rep.rows.find(r => r.tooth === 36)!, feh = rep.rows.find(r => r.tooth === null)!
    expect([r36.bnoSel, r36.bnoFrom, r36.neakSel]).toEqual(['K0210', 'said', 'TA 102'])
    expect(feh.none).toBe(true)
    expect(rep.ok).toBe(true)
    t.setFin('neak'); expect(t.report!.ok).toBe(true)
    t.setText(t.s!.text + ' 37-es okkluzális kompozit tömés.', 0); t.applyParse()
    expect(t.report!.stale).toBe(true)
  })
  it('több lehetséges kód: ⚠ és választás; hiányzó diagnózissal is jóváhagyható → Teendő, a kartonon pótolható', async () => {
    const { db, t, dictate, save } = await load()
    dictate('A 36-os szuvas, okkluzális kompozit tömés. Jobb alsó hatos gyökérkezelés.')
    t.closing()
    const r36 = t.report!.rows.find(r => r.tooth === 36)!
    expect(r36.bno).toEqual(['K0200', 'K0210', 'K0220', 'K0290']); expect(r36.bnoSel).toBeUndefined(); expect(t.report!.ok).toBe(false)
    t.pickReport(r36.key, 'bno', 'K0210')
    expect(t.report!.rows.find(r => r.tooth === 36)!.bnoSel).toBe('K0210')
    const rec = save()
    expect(rec.report!.rows.map(r => `${r.tooth}:${r.bno || '-'}:${(r.missing || []).join()}`).sort()).toEqual(['36:K0210:', '46:-:diagnózis'])
    expect(rec.items!.find(i => i.tooth === 36)!.diag?.code).toBe('K0210')
    expect(buildTasks(db).filter(x => x.kind === 'report').length).toBe(1)
    const k = rec.report!.rows.findIndex(r => r.tooth === 46)
    expect(setReportDiag(db, rec.id, k, 'K0400', 'dr')).toBe(true)
    expect(reportTasks(db).length).toBe(0); expect(rec.items!.find(i => i.tooth === 46)!.diag?.code).toBe('K0400')
  })
  it('NEAK-kód a díjlista-kód / demó-típus szerint; több kódnál a felszínszám dönt, ha a megfeleltetés így szól; különben választás', () => {
    const T = (id: string) => types.find(t => t.id === id)!
    expect(neakOf(T('tomes'), types, ['M', 'O']).auto).toBe('TA 103')
    expect(neakOf(T('huzas'), types).auto).toBe('TA 130')
    expect(neakOf(T('cementezes'), types).auto).toBeUndefined()
    expect(neakOf(T('fluoridalas'), types).codes).toEqual(['TA 187', 'TA 188'])
  })
  it('migráció: a telephely finanszírozási alapértéke magán (Cooldent); egyszeri', () => {
    const db = seed(); delete db.v226; db.sites.forEach(s => delete s.fin)
    ensureV226(db); expect(db.sites.every(s => s.fin === 'magan')).toBe(true)
    db.sites[0]!.fin = 'neak'; ensureV226(db); expect(db.sites[0]!.fin).toBe('neak')
  })
})

describe('B-148: nem értett szövegrész után az előző fog nem öröklődik', () => {
  it('„… A2. Jobban sohatos gyökérkezelés.” / „Baland hét foghúzás.” → kérdés, előre kijelölt válasz nélkül; felszín sem', async () => {
    const { t, dictate, list } = await load()
    dictate('Bal felső négyes okkluzális kompozit tömés, A2. Jobban sohatos gyökérkezelés.')
    expect(list()).toEqual(['24:tomes'])
    const q = t.askBlock.questions.find(x => x.title === 'Gyökérkezelés – melyik fog?')!
    expect(q).toBeTruthy(); expect(q.suggested).toBeUndefined()
    dictate('Bal felső négyes okkluzális kompozit tömés, A2. Baland hét foghúzás.')
    expect(list()).toEqual(['24:tomes'])
    expect(t.askBlock.questions.map(x => x.title)).toContain('Foghúzás – melyik fog?')
  })
  it('érthető fogszám, visszautalás és a puszta művelet a korábbi módon', async () => {
    const { dictate, list } = await load()
    dictate('Bal felső négyes okkluzális kompozit tömés, A2. Jobb alsó hatos gyökérkezelés.'); expect(list()).toEqual(['24:tomes', '46:gyoker'])
    dictate('Bal felső négyes okkluzális kompozit tömés, A2. Gyökérkezelés.'); expect(list()).toEqual(['24:gyoker', '24:tomes'])
    dictate('Bal felső négyes tömés. Majd ugyanitt gyökérkezelés.'); expect(list()).toEqual(['24:gyoker', '24:tomes'])
  })
})

describe('B-150: a Tisztázandó tétel jóváhagyása után az összefoglaló frissül', () => {
  it('a tényrész az új tétellel és anyagaival; az elavult AI-szöveg nem látszik, újragenerálódik', async () => {
    const { db, dictate, save } = await load()
    dictate('Jobban sohatos gyökérkezelés. 26-os okkluzális kompozit tömés, A2. Érzéstelenítés két ampulla artikainnal.')
    const rec = save()
    const c = rec.clarify!.find(x => x.typeIds.includes('gyoker'))!
    rec.summary!.pro = { text: 'Régi szöveg: 26-os tömés.', ai: 'Régi szöveg: 26-os tömés.', edited: false }
    const mats0 = rec.materials.length
    expect(fillClarify(db, rec.id, c.id, { tooth: 45 }, 'asszisztens')).toBe(true)
    expect(approveClarify(db, rec.id, c.id, 'dr')).toBeTruthy()
    const done = rec.summary!.text.split('\n').find(l => l.startsWith('Elvégzett kezelés:'))!
    expect(done).toContain('45-ös fog – Gyökérkezelés'); expect(done).toContain('26-os fog'); expect(done.match(/Felhasznált anyag:/g)!.length).toBe(1)
    expect(rec.materials.length).toBeGreaterThan(mats0)
    expect(rec.summary!.proRegen).toBe('run')
    const fetcher = (async () => ({ ok: true, json: async () => ({ ok: true, text: 'Új szöveg: 26-os tömés, 45-ös gyökérkezelés.', model: 'teszt' }) })) as unknown as typeof fetch
    expect(await regenRecordPro(db, rec.id, { ai: true, device: 'd', by: 'dr', input: s => s, fetcher })).toBe('done')
    expect(rec.summary!.pro!.text).toContain('45-ös'); expect(rec.summary!.proRegen).toBeUndefined(); expect(rec.summary!.approval!.later!.length).toBe(1)
  })
  it('AI nélkül: a régi szöveg rejtve marad (hibajelzés), a tételes összefoglaló érvényes', async () => {
    const { db, dictate, save } = await load()
    dictate('Jobban sohatos gyökérkezelés. 26-os okkluzális kompozit tömés.')
    const rec = save(), c = rec.clarify!.find(x => x.typeIds.includes('gyoker'))!
    rec.summary!.pro = { text: 'Régi.', ai: 'Régi.', edited: false }
    fillClarify(db, rec.id, c.id, { tooth: 45 }, 'a'); approveClarify(db, rec.id, c.id, 'dr')
    expect(await regenRecordPro(db, rec.id, { ai: false, device: 'd', by: 'dr', input: s => s })).toBe('err')
    expect(rec.summary!.proRegen).toBe('err')
    expect(src('../app/pages/paciensek/[id].vue')).toContain(':pro="r.summary.proRegen ? undefined : r.summary.pro"')
  })
})
