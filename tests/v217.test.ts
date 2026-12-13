// Demó v2.17 – A fázis, 1. rész: B-085 (mentett Leírás váltószavak nélkül), B-087 (📦 sor = levont mennyiség)
// @ts-expect-error – a Node típusdefiníciói nincsenek telepítve
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import * as vue from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { closingPick } from '../app/utils/v212'
import { toothMats } from '../app/utils/v217'
import { isShadeOnly, sentenceDetails, shadePlan } from '../app/utils/v211b'
import { cartonPdf, pdfFileName } from '../app/utils/pdf'
import { pdfText } from './helpers/pdfText'
import { AI_PDF_META } from '../app/utils/v213c'

const FONTS = { regular: readFileSync(new URL('../public/fonts/raleway/Raleway-Regular.ttf', import.meta.url)), bold: readFileSync(new URL('../public/fonts/raleway/Raleway-Bold.ttf', import.meta.url)) }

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
    // B-086: a vektoros PDF szövegéből (Tj / TJ + ToUnicode)
    const all = pdfText(await cartonPdf(L.data.db, rec.patientId, rec.date, { fonts: FONTS })).pages.flat().join(' ')
    expect(all).toContain('Leírás')
    const leiras = all.slice(all.indexOf('Leírás'), all.indexOf('Kezelési összefoglaló'))
    expect(leiras).toContain('36-os fog, meziális okkluzális')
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

describe('B-086: a karton-PDF vektoros, beágyazott betűvel', () => {
  // 1×1-es PNG (csatolt kép)
  const PNG = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='), c => c.charCodeAt(0))
  const raw = (b: Uint8Array) => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return s }
  let L: L, rec: ReturnType<typeof save>, bytes: Uint8Array, out: ReturnType<typeof pdfText>, all: string
  it('mintakarton (a referencia-diktálással, AI-jelölt szakmai összefoglalóval, figyelmeztetéssel, csatolt képpel)', async () => {
    L = await load('Tóth Bálint')
    appt(L, ['statuszfelvetel', 'tomes'])
    dictate(L, D1)
    rec = save(L)
    rec.summary!.pro = { text: 'A 36-os fogon MO kompozit tömés készült, fogszín A2.', ai: 'A 36-os fogon MO kompozit tömés készült, fogszín A2.', edited: false } as never
    const p = L.data.db.patients.find(x => x.id === rec.patientId)!
    p.healthWarning = 'Penicillin-allergia – ŐSZI ŰRLAP: ő, ű, Ő, Ű.'
    L.data.db.attachments.push({ id: 'att-v217', patientId: p.id, recordId: rec.id, sessKey: null, type: 'foto', name: 'intraorális.png', mime: 'image/png', size: PNG.length, date: rec.date, note: '' })
    bytes = await cartonPdf(L.data.db, rec.patientId, rec.date, { fonts: FONTS, imgs: { 'att-v217': { bytes: PNG, type: 'png' } }, info: { title: 'ugyfelkarton_x', ai: true } })
    out = pdfText(bytes); all = out.pages.flat().join(' ')
    expect(raw(bytes.subarray(0, 8))).toBe('%PDF-1.7')
  })
  it('valódi PDF-szöveg (Tj / TJ operátorok), beágyazott TrueType betű (Raleway), nem JPEG-oldalkép', () => {
    const s = raw(bytes)
    expect(out.contents.every(c => /\bBT\b[\s\S]*?(Tj|TJ)[\s\S]*?\bET\b/.test(c))).toBe(true)
    expect(s).toMatch(/\/FontFile2 \d+ 0 R/)
    expect(s).toMatch(/\/BaseFont \/[A-Za-z0-9+-]*Raleway-Regular/)
    expect(s).toMatch(/\/BaseFont \/[A-Za-z0-9+-]*Raleway-Bold/)
    expect(s).toMatch(/\/Subtype \/CIDFontType2/)
    expect(s).not.toContain('/DCTDecode')
    // a csatolt kép (PNG) képként, a lapok szövegként
    expect(out.objs.filter(o => /\/Subtype \/Image/.test(o.dict) && /\/SMask \d+ 0 R/.test(o.dict))).toHaveLength(1)
    expect(out.contents.join('\n')).toMatch(/ Do\b/)
    // kisebb fájl, mint a régi (oldalanként ~0,3–0,5 MB-os JPEG-lapok)
    expect(bytes.length).toBeLessThan(80_000)
  })
  it('a magyar ékezetek helyesen kódolódnak (ToUnicode: ő, ű, Ő, Ű), a szöveg kiolvasható', () => {
    const u = new Set(out.cmaps.flatMap(m => [...m.values()]))
    for (const ch of ['ő', 'ű', 'Ő', 'Ű', 'á', 'é', 'í', 'ó', 'ö', 'ú', 'ü']) expect(u.has(ch)).toBe(true)
    expect(all).toContain('Penicillin-allergia – ŐSZI ŰRLAP: ő, ű, Ő, Ű.')
    expect(all).toContain('Kompozit tömőanyag, univerzális')
    expect(all).not.toContain('�')
  })
  it('a tartalom és a szerkezet: fejléc, cím, páciensadat, figyelmeztetés, kezelés, tételek árral, Leírás, összefoglalók, anyagok, aláírás, lábléc', () => {
    const pg = out.pages.flat()
    const order = ['Cooldent Kft.', 'Ügyfélkarton – kezelési lap', 'Név', 'EGÉSZSÉGÜGYI FIGYELMEZTETÉS', '1. kezelés – ', 'Orvos:', 'Kezelés:', 'Érintett fogak és felszínek:', 'Kezelési tételek (fog × művelet)', 'Leírás', 'Szakmai összefoglaló', 'AI segítségével készült, orvos által jóváhagyva.', 'Kezelési összefoglaló', 'Felhasznált anyagok', 'Csatolmányok']
    const idx = order.map(t => pg.findIndex(x => x.startsWith(t)))
    expect(idx.every(i => i >= 0)).toBe(true)
    expect([...idx].sort((a, b) => a - b)).toEqual(idx)
    expect(all).toContain('1114 Budapest, Bartók Béla út 56.')
    expect(pg).toContain('• 36 MO: Esztétikus (kompozit) tömés, fogszín A2')
    expect(pg.some(x => /^32\s000 Ft$/.test(x))).toBe(true)
    // a kezelési összefoglaló soronként (a Lelet / státusz külön sor)
    const lel = rec.summary!.text.split('\n').find(l => l.startsWith('Lelet / státusz: '))!
    expect(pg[pg.indexOf('Lelet / státusz:') + 1]).toBe(lel.slice('Lelet / státusz: '.length))
    // anyag: a név és a mennyiség külön (jobbra igazítva)
    expect(pg).toContain('2 kapszula')
    expect(pg.some(x => / aláírása$/.test(x))).toBe(true)
    expect(pg.some(x => x.startsWith('Kelt: '))).toBe(true)
    out.pages.forEach((p, i) => expect(p).toContain(`${i + 1}. oldal / ${out.pages.length}`))
  })
  it('jól olvasható: a törzsszöveg 10–11 pt, közel fekete; a halvány szürke csak a másodlagos címkéknél', () => {
    const runs = out.runs.flat()
    const lum = (c: number[]) => 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!
    const body = runs.find(r => r.t.startsWith('18-as fog hiányzik.'))!
    expect(body.size).toBeGreaterThanOrEqual(10); expect(body.size).toBeLessThanOrEqual(11)
    expect(lum(body.rgb)).toBeLessThan(0.15)
    for (const t of ['• 36 MO: Esztétikus (kompozit) tömés, fogszín A2', '2 kapszula', 'Dr. Csempesz', 'Dr. Oláh']) {
      const r = runs.find(x => x.t === t); if (r) expect(lum(r.rgb)).toBeLessThan(0.15)
    }
    expect(lum(runs.find(r => r.t === 'Orvos:')!.rgb)).toBeGreaterThan(0.3)
  })
  it('helyes oldaltörés: a hosszú Leírás sorközi tördeléssel több oldalra kerül, szöveg nem vész el', async () => {
    const long = Array.from({ length: 120 }, (_, i) => `${i + 1}. mondat: a 36-os fogon meziális okkluzális kompozit tömés készült, ő és ű.`).join(' ')
    const r2 = { ...rec, id: 'hosszu', time: '23:59', text: long }
    L.data.db.records.push(r2)
    const o2 = pdfText(await cartonPdf(L.data.db, rec.patientId, rec.date, { fonts: FONTS }))
    expect(o2.pages.length).toBeGreaterThanOrEqual(3)
    const txt = o2.pages.flat().join(' ')
    for (const n of [1, 60, 120]) expect(txt).toContain(`${n}. mondat:`)
    L.data.db.records.splice(L.data.db.records.indexOf(r2), 1)
  })
  it('géppel olvasható AI-jelölés (PDF Info), fájlnév változatlan', () => {
    const s = raw(bytes)
    expect(s).toContain(`/Keywords (${AI_PDF_META})`)
    expect(s).toContain(`/Subject (${AI_PDF_META})`)
    expect(s).toContain('/Title (ugyfelkarton_x)')
    expect(pdfFileName('Nagy Péter', '2026-12-13')).toBe('ugyfelkarton_nagy_peter_2026-12-13.pdf')
  })
  it('a betűfájl a buildben (nem CDN), a service worker precache-ében; a letöltés a vektoros PDF-et használja, nem tárolja', () => {
    const up = readFileSync(new URL('../app/composables/usePdf.ts', import.meta.url), 'utf8')
    expect(up).toContain('cartonPdf(')
    expect(up).not.toMatch(/pdfPages|buildPdf|https?:\/\//)
    expect(up).not.toMatch(/db\.(records|attachments)\.push|saveFile|files\.(put|save)/)
    expect(readFileSync(new URL('../nuxt.config.ts', import.meta.url), 'utf8')).toMatch(/globPatterns: \[[^\]]*ttf/)
    expect(readFileSync(new URL('../public/fonts/raleway/OFL.txt', import.meta.url), 'utf8')).toContain('SIL Open Font License')
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
    expect(pkg.dependencies['pdf-lib']).toBeTruthy(); expect(pkg.dependencies['@pdf-lib/fontkit']).toBeTruthy()
  })
})

describe('verziójelzés: demó v2.17', () => {
  it('Demó v2.17 – a v2.17 módosítási gyűjtő alapján készült; Névjegy v2.17 sor; a régi sorok változatlanok', async () => {
    const m = await import('../app/utils/meta')
    expect(m.APP_VERSION).toBe('2.17.0')
    expect(m.RELEASE_SHORT).toBe('v2.17')
    expect(m.COLLECTOR).toBe('v2.17')
    expect(m.VERSION_LINE).toBe('Demó v2.17 – a v2.17 módosítási gyűjtő alapján készült')
    expect(m.EXPORT_VERSION).toBe('demó v2.17 · gyűjtő v2.17')
    expect(JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version).toBe('2.17.0')
    const nv = readFileSync(new URL('../app/pages/nevjegy.vue', import.meta.url), 'utf8')
    expect(nv).toContain('<b>Új a v2.17 módosítási gyűjtőben:</b>')
    expect(nv).toContain('<b>Új a v2.16 módosítási gyűjtőben:</b> hibajavítások – a „Most a kezelés.”')
    expect(nv).toContain('<b>Új a v2.15 módosítási gyűjtőben:</b>')
  })
})
