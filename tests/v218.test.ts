// Demó v2.18 – gyűjtő v2.18: B-088 (diktált fogállapotok – Lelet / státusz, fogtérkép, karton), B-089 (Státuszfelvétel időpont nélkül), B-090 (AI-összefoglaló automatikus újragenerálása)
// @ts-expect-error – a Node típusdefiníciói nincsenek telepítve
import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as vue from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { closingPick } from '../app/utils/v212'
import { cartonPdf } from '../app/utils/pdf'
import { pdfText } from './helpers/pdfText'

const FONTS = { regular: readFileSync(new URL('../public/fonts/raleway/Raleway-Regular.ttf', import.meta.url)), bold: readFileSync(new URL('../public/fonts/raleway/Raleway-Bold.ttf', import.meta.url)) }
const src = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8') as string

/** a gyűjtő diktálása (Nagy Péter, demó v2.17) */
const D1 = 'Státuszfelvétel. 18-as fog hiányzik. 17-es fog tömött. 16-os fog ép. 46-os fog korona. Most a kezelés. 36-os fog, meziális okkluzális kompozit tömés. 47-es fog szuvas. A2-es fogszín. A beteg két óráig ne egyen.'
/** ugyanez váltószavak nélkül */
const D2 = '18-as fog hiányzik. 17-es fog tömött. 16-os fog ép. 46-os fog korona. 36-os fog, meziális okkluzális kompozit tömés. 47-es fog szuvas. A2-es fogszín. A beteg két óráig ne egyen.'
const LELET = '16 ép, 17 tömött, 18 hiányzik, 46 korona, 47 szuvas.'

async function load(name: string) {
  Object.assign(globalThis, { ref: vue.ref, computed: vue.computed, watch: vue.watch, reactive: vue.reactive, shallowRef: vue.shallowRef, useRuntimeConfig: () => ({ public: { dataSource: 'browser' } }), nextTick: vue.nextTick, onMounted: vue.onMounted })
  setActivePinia(createPinia())
  const { useDataStore } = await import('../app/stores/data')
  const { useTreatmentStore } = await import('../app/stores/treatment')
  const { usePatientStore } = await import('../app/stores/patient')
  const data = useDataStore(); await data.load()
  const p = data.db.patients.find(x => x.name === name)!
  data.db.suggestions = data.db.suggestions.filter(g => g.patientId !== p.id)
  return { t: useTreatmentStore(), data, p, ps: usePatientStore() }
}
type L = Awaited<ReturnType<typeof load>>
let apptN = 0
function start(L: L, typeIds: string[] | null) {
  if (!typeIds) { L.t.startNew(L.p.id); return }
  const a = { ...L.data.db.appointments.find(x => x.patientId === L.p.id) || L.data.db.appointments[0]!, id: `v218-${++apptN}`, patientId: L.p.id, typeIds, items: undefined, planned: null }
  L.data.db.appointments.push(a)
  L.t.startFromAppointment(a.id)
}
function dictate(L: L, text: string) {
  const { t } = L
  t.setText(text, 0); t.applyParse(); t.routeTail(text, false); t.applyParse()
}
function save(L: L) {
  const c = L.t.closing()!
  const res = L.t.approve(undefined, closingPick(c.rows, {})) as { recordId: string }
  return L.data.db.records.find(r => r.id === res.recordId)!
}
const lelet = (L: L) => L.t.summaryLines.filter(l => l.section === 'Lelet / státusz').map(l => l.text)

describe('B-088: a diktált fogállapotok a Lelet / státusz sorba, a fogtérképre, a kartonra és a PDF-re kerülnek', () => {
  const CASES: [string, string[] | null, string][] = [
    ['időpont nélkül', null, D1],
    ['váltószó nélkül', null, D2],
    ['Státuszfelvétel + tömés időpontból', ['statuszfelvetel', 'tomes'], D1],
  ]
  for (const [label, appt, text] of CASES) {
    it(`${label}: első és ismételt diktálás (a korábbival egyező státusz) → Lelet sor az öt foggal, előzmény nélkül`, async () => {
      const L = await load('Nagy Péter')
      for (let round = 0; round < 2; round++) {
        start(L, appt)
        dictate(L, text)
        const { t } = L
        expect(lelet(L)).toEqual([LELET])
        expect(t.summaryLines.some(l => l.id.startsWith('hist:') || /\d{4}-\d{2} /.test(l.text))).toBe(false)
        // fogtérkép (vázlat)
        expect(t.statusSketch).toEqual({ 16: ['ep'], 17: ['tomott'], 18: ['hianyzik'], 46: ['korona'], 47: ['szuvas'] })
        // az AI-forrásszövegbe a Lelet sor kerül, előzmény nem
        expect(t.proSrc.facts).toContain(`Lelet / státusz: ${LELET}`)
        // a kezelés tétele megmarad
        expect(t.items.some(i => i.tooth === 36 && i.typeId === 'tomes' && i.state === 'done')).toBe(true)
        const rec = save(L)
        expect(rec.summary!.text.split('\n')).toContain(`Lelet / státusz: ${LELET}`)
        // karton (státusz) – a kezelés napjával
        const st = L.ps.latestStatus(L.p.id)!.teeth
        expect([st[16], st[17], st[18], st[46], st[47]]).toEqual([['ep'], ['tomott'], ['hianyzik'], ['korona'], ['szuvas']])
        if (round === 1) {
          const all = pdfText(await cartonPdf(L.data.db, rec.patientId, rec.date, { fonts: FONTS })).pages.flat().join(' ')
          expect(all).toContain('16 ép, 17 tömött, 18 hiányzik, 46 korona, 47')
        }
      }
    })
  }
  it('a vázlatban a korábbival egyező fogállapot „(változatlan)” jelölést kap; a „többi fog” sorból csak a változó fog kerül be', async () => {
    expect(src('../app/pages/kezeles.vue')).toContain('data-test="statusz-valtozatlan"')
    const L = await load('Kiss Anna')
    start(L, null); dictate(L, '16-os fog korona, a többi ép.'); save(L)
    start(L, null); dictate(L, '16-os fog korona, a többi ép.')
    expect(L.t.statusChanges.map(c => c.tooth)).toEqual([16])
    expect(lelet(L)).toEqual(['16 korona.'])
  })
})

describe('B-089: időpont nélkül a kimondott „Státuszfelvétel” Státuszfelvétel tételt hoz létre', () => {
  it('„Státuszfelvétel. … Most a kezelés. 36-os fog … tömés.” → Státuszfelvétel tétel + tömés, vizit: Státuszfelvétel + Kezelés', async () => {
    const L = await load('Nagy Péter')
    start(L, null)
    dictate(L, D1)
    const { t } = L
    expect(t.items.map(i => [i.tooth, i.typeId, i.state]).sort()).toEqual([[36, 'tomes', 'done'], [null, 'statuszfelvetel', 'done']].sort())
    expect(t.items.some(i => i.typeId === 'kontroll')).toBe(false)
    expect(t.items.find(i => i.typeId === 'statuszfelvetel')!.fee).toBe(12000)
    expect(t.visitNow).toEqual(['status', 'treat'])
    const c = t.closing()!
    expect(c.rows.find(r => r.kind === 'visit')!.text).toBe('Ez a vizit: Státuszfelvétel + Kezelés')
    const rec = save(L)
    expect(rec.items!.map(i => i.typeId).sort()).toEqual(['statuszfelvetel', 'tomes'])
    expect(rec.visitKinds).toEqual(['status', 'treat'])
  })
  it('rokon alakok („Most a státusz.”, „Státusz.”) is; az alapszótár nem írja át „állapotfelmérés”-re', async () => {
    const { preprocess } = await import('../app/utils/dict/pipeline')
    for (const w of ['Státuszfelvétel.', 'Státusz felvétel.', 'Most a státusz.']) {
      const pp = preprocess(`${w} 18-as fog hiányzik.`, {})
      expect(pp.text.toLowerCase()).not.toMatch(/llapotfelm/)
    }
    const L = await load('Nagy Péter')
    start(L, null); dictate(L, 'Most a státusz. 18-as fog hiányzik.')
    expect(L.t.items.map(i => i.typeId)).toEqual(['statuszfelvetel'])
  })
  it('az „Állapotfelmérés” / „kontroll” kimondására továbbra is „Állapotfelmérés, kontroll” tétel', async () => {
    const L = await load('Nagy Péter')
    start(L, null); dictate(L, 'Állapotfelmérés. 18-as fog hiányzik.')
    expect(L.t.items.map(i => i.typeId)).toEqual(['kontroll'])
    start(L, null); dictate(L, 'Kontroll.')
    expect(L.t.items.map(i => i.typeId)).toEqual(['kontroll'])
  })
  it('Státuszfelvétel-időpontból indítva változatlan (egy tétel, elvégzett)', async () => {
    const L = await load('Nagy Péter')
    start(L, ['statuszfelvetel', 'tomes'])
    dictate(L, D1)
    expect(L.t.items.filter(i => i.typeId === 'statuszfelvetel').map(i => i.state)).toEqual(['done'])
    expect(L.t.items.some(i => i.typeId === 'kontroll')).toBe(false)
  })
})
