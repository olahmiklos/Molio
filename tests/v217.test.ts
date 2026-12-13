// Demó v2.17 – A fázis, 1. rész: B-085 (mentett Leírás váltószavak nélkül), B-087 (📦 sor = levont mennyiség)
// @ts-expect-error – a Node típusdefiníciói nincsenek telepítve
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import * as vue from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { closingPick } from '../app/utils/v212'
import { toothMats } from '../app/utils/v217'
import { isShadeOnly, sentenceDetails, shadePlan } from '../app/utils/v211b'

const D1 = 'Státuszfelvétel. 18-as fog hiányzik. 17-es fog tömött. 16-os fog ép. 46-os fog korona. Most a kezelés. 36-os fog, meziális okkluzális kompozit tömés. 47-es fog szuvas. A2-es fogszín. A beteg két óráig ne egyen.'

/** a mintaadatbázis nem nullázódik a tesztek között: minden teszt más pácienssel dolgozik (a státusz-változás összevetése a korábbi státusszal történik) */
const NAMES = ['Horváth Júlia', 'Varga Bence', 'Molnár Dávid', 'Szabó Eszter', 'Kovács Mária']
async function load(name = 'Horváth Júlia') {
  Object.assign(globalThis, { ref: vue.ref, computed: vue.computed, watch: vue.watch, reactive: vue.reactive, shallowRef: vue.shallowRef, useRuntimeConfig: () => ({ public: { dataSource: 'browser' } }), nextTick: vue.nextTick, onMounted: vue.onMounted })
  setActivePinia(createPinia())
  const { useDataStore } = await import('../app/stores/data')
  const { useTreatmentStore } = await import('../app/stores/treatment')
  const data = useDataStore(); await data.load()
  const p = data.db.patients.find(x => x.name === name)!
  return { t: useTreatmentStore(), data, p }
}
type L = Awaited<ReturnType<typeof load>>
let apptN = 0
function appt(L: L, typeIds: string[]) {
  const a = { ...L.data.db.appointments.find(x => x.patientId === L.p.id) || L.data.db.appointments[0]!, id: `v217-${++apptN}-${typeIds.join('-')}`, patientId: L.p.id, typeIds, items: undefined, planned: null }
  L.data.db.appointments.push(a)
  L.t.startFromAppointment(a.id)
}
function dictate(L: L, text: string) {
  const { t } = L
  const cur = t.s!.text.trim()
  t.setText((cur ? cur.replace(/([^.!?])$/, '$1.') + ' ' : '') + text, 0)
  t.applyParse()
  t.routeTail(text, false)
  t.applyParse()
}
function save(L: L) {
  const c = L.t.closing()!
  const res = L.t.approve(undefined, closingPick(c.rows, {})) as { recordId: string }
  return L.data.db.records.find(r => r.id === res.recordId)!
}

describe('B-085: a mentett Leírás nem tartalmazza a váltószavakat', () => {
  it('karton Leírás: nincs „Státuszfelvétel.” / „Most a kezelés.”, a tartalom megmarad', async () => {
    const L = await load(NAMES[0])
    appt(L, ['statuszfelvetel', 'tomes'])
    dictate(L, D1)
    const rec = save(L)
    expect(rec.text).not.toMatch(/Státuszfelvétel\.|Most a kezelés/)
    expect(rec.text).toContain('18-as fog hiányzik.')
    expect(rec.text).toContain('36-os fog, meziális okkluzális kompozit tömés.')
    // a hatás megmarad: a kezelés tétel és a státusz-tétel
    expect(rec.items?.some(i => i.typeId === 'tomes' && i.tooth === 36)).toBe(true)
  })
  it('PDF-szöveg: a Leírás szakasz a váltószavak nélkül kerül a lapra', async () => {
    const L = await load(NAMES[1])
    appt(L, ['statuszfelvetel', 'tomes'])
    dictate(L, D1)
    const rec = save(L)
    const drawn: string[] = []
    const ctx = new Proxy({}, { get: (_t, k) => k === 'measureText' ? (s: string) => ({ width: String(s).length * 8 }) : k === 'fillText' ? (s: string) => { drawn.push(String(s)) } : k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {}, set: () => true })
    Object.assign(globalThis, { document: { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) } })
    const { pdfPages } = await import('../app/utils/pdf')
    pdfPages(L.data.db, rec.patientId, rec.date)
    const all = drawn.join(' ')
    expect(all).toContain('Leírás')
    const leiras = all.slice(all.indexOf('Leírás'), all.indexOf('Kezelési összefoglaló'))
    expect(leiras).toContain('36-os fog, meziális okkluzális kompozit tömés.')
    expect(leiras).not.toMatch(/Státuszfelvétel|Most a kezelés/)
  })
})

describe('B-084: a Lelet / státusz egyetlen összevont sor, előzmény nélkül', () => {
  it('ugyanaznapi korábbi kezelés + státusz-diktálás → nincs előzmény, egy összevont sor fogszám szerint', async () => {
    const L = await load(NAMES[2])
    L.data.db.records.push({ id: 'elozo-36', patientId: L.p.id, date: '2026-12-13', time: '08:00', teeth: [36], typeIds: ['tomes'], surfaces: { 36: ['M', 'O'] }, items: [{ id: 'i1', tooth: 36, typeId: 'tomes', surfaces: ['M', 'O'], state: 'done' }], materials: [], text: '' } as never)
    appt(L, ['statuszfelvetel', 'tomes'])
    dictate(L, D1)
    const lel = L.t.summaryLines.filter(l => l.section === 'Lelet / státusz')
    expect(lel.map(l => l.text)).toEqual(['16 ép, 17 tömött, 18 hiányzik, 46 korona, 47 szuvas.'])
    expect(L.t.summaryLines.some(l => l.id.startsWith('hist:') || /2026-12 /.test(l.text))).toBe(false)
    expect(L.t.proSrc.facts.join(' ')).not.toMatch(/2026-12 MO/)
    expect(L.t.proSrc.facts.join(' ')).toContain('Lelet / státusz: 16 ép, 17 tömött, 18 hiányzik, 46 korona, 47 szuvas.')
  })
  it('a mentett kartonösszefoglaló: a Lelet / státusz külön sorban', async () => {
    const L = await load(NAMES[3])
    appt(L, ['statuszfelvetel', 'tomes'])
    dictate(L, D1)
    const rec = save(L)
    const lines = rec.summary!.text.split('\n')
    expect(lines.find(l => l.startsWith('Lelet / státusz:'))).toBe('Lelet / státusz: 16 ép, 17 tömött, 18 hiányzik, 46 korona, 47 szuvas.')
  })
})

describe('B-087: a tételkártya 📦 sora a levont mennyiséget mutatja', () => {
  const types = [{ id: 'tomes', mats: [{ item: 'kompozit', qty: 1 }, { item: 'bond', qty: 1 }] }, { id: 'tomes2', mats: [{ item: 'kompozit', qty: 1 }] }]
  const items = [{ id: 'kompozit', name: 'Kompozit tömőanyag, univerzális', unit: 'kapszula' }, { id: 'bond', name: 'Bond (adhezív)', unit: 'adag' }]
  it('diktált / javított mennyiség (2 kapszula, 2 adag) – nem a csomag alapértéke', () => {
    const rows = [{ id: 'kompozit', qty: 2, checked: true, st: 'dict' }, { id: 'bond', qty: 2, checked: true, st: 'dict' }]
    const it = [{ typeId: 'tomes', state: 'done' }]
    expect(toothMats(types, items, it, it, rows).map(m => [m.name, m.qty, m.unit])).toEqual([['Kompozit tömőanyag, univerzális', 2, 'kapszula'], ['Bond', 2, 'adag']])
  })
  it('több tételnél a tételre jutó mennyiség; a nem bontható anyag csak névvel', () => {
    const a = { typeId: 'tomes', state: 'done' }, b = { typeId: 'tomes2', state: 'done' }
    // csomag szerinti összeg (1 + 1 = 2) → tételenként 1
    expect(toothMats(types, items, [a, b], [a], [{ id: 'kompozit', qty: 2, checked: true }, { id: 'bond', qty: 1, checked: true }]).map(m => [m.id, m.qty])).toEqual([['kompozit', 1], ['bond', 1]])
    // diktált, a tételekre nem bontható (3) → név mennyiség nélkül
    expect(toothMats(types, items, [a, b], [a], [{ id: 'kompozit', qty: 3, checked: true }, { id: 'bond', qty: 1, checked: true }]).map(m => [m.id, m.qty])).toEqual([['kompozit', null], ['bond', 1]])
  })
  it('a le nem vont anyag nem szerepel', () => {
    const it = [{ typeId: 'tomes', state: 'done' }]
    expect(toothMats(types, items, it, it, [{ id: 'kompozit', qty: 2, checked: true }, { id: 'bond', qty: 0, checked: true }]).map(m => m.id)).toEqual(['kompozit'])
  })
  it('integráció: diktált „kompozit két kapszula” → a 📦 sorban és a Felhasznált anyagokban is 2 kapszula', async () => {
    const L = await load(NAMES[4])
    appt(L, ['tomes'])
    dictate(L, '36-os fog, meziális okkluzális kompozit tömés, kompozit két kapszula.')
    const row = L.t.rows.find(r => r.id === 'komp')!
    expect(row.qty).toBe(2)
    const fm = toothMats(L.data.db.types, L.data.db.items, L.t.items, L.t.items.filter(i => i.tooth === 36), L.t.rows).find(m => m.id === 'komp')!
    expect(fm.qty).toBe(2)
    const rec = save(L)
    expect(rec.materials.find(m => m.item === 'komp')!.qty).toBe(2)
    expect(rec.summary!.text).toMatch(/Kompozit[^.]* 2 kapszula/)
  })
  it('felület: a kezelés oldal a toothMats-ot használja', () => {
    expect(readFileSync(new URL('../app/pages/kezeles.vue', import.meta.url), 'utf8')).toContain('toothMats(')
  })
})

describe('B-083: a diktált fogszín a kezelés fogszínt igénylő tételéhez kerül', () => {
  it('a referencia-diktálás: a fogszín a 36-os tömésen; nincs „Hiányzik: fogszín”, nincs külön Megjegyzés; karton, PDF, páciens-változat', async () => {
    const L = await load('Nagy Péter')
    appt(L, ['statuszfelvetel', 'tomes'])
    dictate(L, D1)
    const { t } = L
    expect(t.reqMissing.filter(m => m.field === 'fogszin')).toEqual([])
    expect(t.reqLine).not.toMatch(/fogszín/)
    expect(t.itemShade['36:tomes']).toBe('A2')
    expect(t.shadeAsks).toEqual([])
    const sl = t.summaryLines.map(l => `${l.section}|${l.text}`)
    expect(sl).toContain('Elvégzett kezelés|36-es fog – Esztétikus (kompozit) tömés (MO), fogszín A2.')
    expect(sl.filter(l => /A2/.test(l))).toHaveLength(1)
    expect(sl.some(l => l.startsWith('Megjegyzés|'))).toBe(false)
    // a szakmai összefoglaló AI-forrásadata
    expect(t.proSrc.facts).toContain('Elvégzett kezelés: 36-es fog – Esztétikus (kompozit) tömés (MO), fogszín A2.')
    const rec = save(L)
    expect(rec.items!.find(i => i.typeId === 'tomes')!.shade).toBe('A2')
    expect(rec.summary!.text).toContain('(MO), fogszín A2.')
    expect(rec.summary!.text).not.toMatch(/Megjegyzés/)
    expect(rec.patientInfo!.text).toContain('A tömés színe: A2.')
    expect(rec.patientInfo!.text.match(/A2/g)).toHaveLength(1)
  })
  it('fogszám nélkül, két fogszínt igénylő tételnél egy koppintásos kérdés; a válasz után a választott fogon', async () => {
    const L = await load('Kiss Anna')
    appt(L, ['tomes'])
    dictate(L, '36-os és 37-es fog, okkluzális kompozit tömés. A2-es fogszín.')
    const { t } = L
    expect(t.shadeAsks).toHaveLength(1)
    expect(t.shadeAsks[0]).toMatchObject({ shade: 'A2', cands: [36, 37] })
    expect(Object.keys(t.itemShade)).toEqual([])
    t.answerShadeAsk(t.shadeAsks[0]!.key, 37)
    expect(t.shadeAsks).toEqual([])
    expect(t.itemShade).toEqual({ '37:tomes': 'A2' })
    expect(t.summaryLines.some(l => l.section === 'Megjegyzés')).toBe(false)
    expect(t.reqMissing.map(m => m.label)).toContain('fogszín (36)')
    t.cancel()
  })
  it('a legutóbbi fogszínt igénylő tétel (a köztes státusz-mondat foga nem jelölt)', async () => {
    const L = await load('Tóth Gábor')
    appt(L, ['tomes'])
    dictate(L, '36-os fog, okkluzális kompozit tömés. 37-es fog, okkluzális kompozit tömés. 47-es fog szuvas. Fogszín A3.')
    expect(L.t.itemShade).toEqual({ '37:tomes': 'A3' })
    expect(L.t.shadeAsks).toEqual([])
    L.t.cancel()
  })
  it('tiszta függvények: a fogszín alakjai, a csak-fogszín mondat, a célfog', () => {
    expect(['A2-es fogszín.', 'Fogszín A2.', 'A2-es színnel.', 'A tömés színe A2.', 'Színkulcs A2.'].map(x => sentenceDetails(x).fogszin)).toEqual(['A2', 'A2', 'A2', 'A2', 'A2'])
    expect(['A2-es fogszín.', 'Fogszín A2.', 'A2-es színnel.', 'A tömés színe A2-es.'].every(isShadeOnly)).toBe(true)
    expect(isShadeOnly('A2-es fogszín, a páciens világosabbat kért.')).toBe(false)
    expect(isShadeOnly('A beteg két óráig ne egyen.')).toBe(false)
    const teethOf = (s: string) => (s.match(/\b[1-4][1-8]\b/g) || []).map(Number)
    // státusz-mondat (47) a tömés (36) után: a fogszín a 36-hoz
    expect(shadePlan('36-os fog tömés. 47-es fog szuvas. A2-es fogszín.', teethOf, [36]).to).toEqual({ 2: [36] })
    // a mondat elején, említés nélkül: az egyetlen jelölt
    expect(shadePlan('A2-es fogszín. 36-os fog tömés.', teethOf, [36]).to).toEqual({ 0: [36] })
    // fogszínt igénylő tétel nélkül: nincs hozzárendelés (a régi működés)
    expect(shadePlan('A2-es fogszín.', teethOf, [])).toEqual({ to: {}, asks: [] })
    // fogszámos mondat: a mondat foga (detailFacts), nincs terv
    expect(shadePlan('36-os fog tömés, fogszín A2.', teethOf, [36]).to).toEqual({})
    const p = shadePlan('36-os és 37-es fog tömés. A2-es fogszín.', teethOf, [36, 37])
    expect(p.asks.map(a => a.cands)).toEqual([[36, 37]])
    expect(shadePlan('36-os és 37-es fog tömés. A2-es fogszín.', teethOf, [36, 37], { [p.asks[0]!.key]: 36 }).to).toEqual({ 1: [36] })
  })
  it('a lefedettségi lista: LF-052 ✓ (felismerés és összefoglaló), Megjegyzés sor nincs', async () => {
    const { LF_ROWS, lfFacts, lfSummary, lfVerdict } = await import('../app/utils/lfSet')
    const { sumVerdict } = await import('../app/utils/v211c')
    const { defaultItems, defaultTypes } = await import('../app/utils/defaults')
    const { DEFAULT_STATUS_DICT } = await import('../app/utils/parser')
    const { buildVocab } = await import('../app/utils/dict/vocab')
    const items = defaultItems(), types = defaultTypes()
    const C = { items, types, vocab: buildVocab({ items, types, statusDict: DEFAULT_STATUS_DICT }), statusDict: DEFAULT_STATUS_DICT }
    const r = LF_ROWS.find(x => x.id === 'LF-052')!
    expect(r.text).toBe(D1)
    const sum = lfSummary(r.text, C)
    expect(sum.some(l => l.section === 'Megjegyzés')).toBe(false)
    expect(sum.map(l => l.text)).toContain('36-es fog – Esztétikus (kompozit) tömés (MO), fogszín A2.')
    expect(lfVerdict(r.facts, lfFacts(r.text, C)).verdict).toBe('✓')
    expect(sumVerdict(r.sum!, sum).verdict).toBe('✓')
  })
  it('felület: a kérdés sora és a tétel fogszíne a Kezelés képernyőn, a kartonon', () => {
    const kz = readFileSync(new URL('../app/pages/kezeles.vue', import.meta.url), 'utf8')
    expect(kz).toContain('data-test="fogszin-kerdes"')
    expect(kz).toContain('tx.itemShade[i.key]')
    expect(readFileSync(new URL('../app/pages/paciensek/[id].vue', import.meta.url), 'utf8')).toContain('i.shade')
  })
})
