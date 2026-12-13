// Demó v2.17 – A fázis, 1. rész: B-085 (mentett Leírás váltószavak nélkül), B-087 (📦 sor = levont mennyiség)
import { describe, expect, it } from 'vitest'
import * as vue from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { closingPick } from '../app/utils/v212'

const D1 = 'Státuszfelvétel. 18-as fog hiányzik. 17-es fog tömött. 16-os fog ép. 46-os fog korona. Most a kezelés. 36-os fog, meziális okkluzális kompozit tömés. 47-es fog szuvas. A2-es fogszín. A beteg két óráig ne egyen.'

/** a mintaadatbázis nem nullázódik a tesztek között: minden teszt más pácienssel dolgozik (a státusz-változás összevetése a korábbi státusszal történik) */
const NAMES = ['Horváth Júlia', 'Varga Bence', 'Molnár Dávid', 'Szabó Eszter']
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
