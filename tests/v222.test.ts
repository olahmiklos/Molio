// Demó v2.22 – B-114–B-118 és a v2.22 gyűjtő 3–4. pontja. Minden mondat kitalált (a nyelvi jelenség azonos, az adat nem).
// @ts-expect-error – a Node típusdefiníciói nincsenek telepítve
import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as vue from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { closingPick } from '../app/utils/v212'
import { addDays, today } from '../app/utils/dates'
import { defaultItems, defaultTypes } from '../app/utils/defaults'
import { preprocess } from '../app/utils/dict/pipeline'
import { buildVocab } from '../app/utils/dict/vocab'
import { lfFacts, lfSummary } from '../app/utils/lfSet'
import { APP_VERSION, VERSION_LINE } from '../app/utils/meta'
import { DEFAULT_STATUS_DICT } from '../app/utils/parser'
import { cartonPdf } from '../app/utils/pdf'
import { recordedMat } from '../app/utils/v221'
import { bridgeSpan, shortMatName } from '../app/utils/v222'
import { pdfText } from './helpers/pdfText'

const items = defaultItems(), types = defaultTypes()
const C = { items, types, statusDict: DEFAULT_STATUS_DICT, vocab: buildVocab({ items, types, statusDict: DEFAULT_STATUS_DICT }) }
const D = (t: string) => lfFacts(t, C).elvégzett!.slice().sort()
async function load() {
  vi.resetModules()
  Object.assign(globalThis, { ref: vue.ref, computed: vue.computed, watch: vue.watch, reactive: vue.reactive, shallowRef: vue.shallowRef, useRuntimeConfig: () => ({ public: { dataSource: 'browser' } }), nextTick: vue.nextTick })
  setActivePinia(createPinia())
  const { useDataStore } = await import('../app/stores/data')
  const { useTreatmentStore } = await import('../app/stores/treatment')
  const { useDictStore } = await import('../app/stores/dict')
  const data = useDataStore(); await data.load()
  const t = useTreatmentStore(), p = data.db.patients[2]!
  const dictate = (text: string) => { t.startNew(p.id); t.setText(text, 0); t.applyParse() }
  const price = (id: string) => data.db.types.find(x => x.id === id)!.price
  const list = () => t.doneItems.map(i => `${i.tooth}:${i.typeId}:${i.fee}`).sort()
  return { data, t, p, dictate, price, list, dict: useDictStore() }
}
type L = Awaited<ReturnType<typeof load>>
type AiItem = { tooth: number | null; typeId: string; status: string }
const done = (...l: [number | null, string][]): AiItem[] => l.map(([tooth, typeId]) => ({ tooth, typeId, status: 'done' }))
async function ai(l: L, ...its: [number | null, string][]) {
  vi.stubGlobal('navigator', { onLine: true })
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ok: true, model: 'x', result: { items: done(...its), materials: [] } }))))
  l.dict.init(); l.dict.s.prefs.ai = true
  await l.t.runAi(); expect(l.t.s!.ai.state).toBe('done')
  return l.t.pendingFlags.filter(f => f.kind === 'ai').map(f => f.key)
}
afterEach(() => { vi.unstubAllGlobals() })
const font = (n: string) => readFileSync(new URL(`../public/fonts/raleway/Raleway-${n}.ttf`, import.meta.url)) as unknown as Uint8Array

describe('B-114: egy mondatban két fogszín', () => {
  it('a tétel, az összefoglaló és a karton (PDF is) fogonként a saját színt mutatja', async () => {
    const l = await load()
    for (const s of ['15-ös tömés A2, 25-ös tömés A3.', '15-ös okkluzális kompozit tömés A2, 25-ös okkluzális kompozit tömés A3.', 'A2-es tömés a 15-ös, A3-as tömés a 25-ös fogon.', '15-ös tömés A2. 25-ös tömés A3.']) {
      l.dictate(s); expect(l.t.itemShade, s).toEqual({ '15:tomes': 'A2', '25:tomes': 'A3' })
      const sum = l.t.summaryLines.map(x => x.text); expect(sum.find(x => x.startsWith('15-ös')), s).toContain('fogszín A2'); expect(sum.find(x => x.startsWith('25-ös')), s).toContain('fogszín A3')
      expect(l.t.rows.filter(r => ['komp', 'komp3'].includes(r.id)).map(r => r.qty)).toEqual([1, 1])
    }
    l.dictate('15-ös tömés A2, 25-ös tömés A3.')
    const res = l.t.approve(undefined, closingPick(l.t.closing()!.rows, {})) as { recordId: string }, rec = l.data.db.records.find(r => r.id === res.recordId)!
    expect(rec.items!.map(i => [i.tooth, i.shade])).toEqual([[15, 'A2'], [25, 'A3']])
    const pdf = pdfText(await cartonPdf(l.data.db, rec.patientId, rec.date, { fonts: { regular: font('Regular'), bold: font('Bold') } })).pages.flat().join(' ').replace(/\s+/g, ' ')
    expect(pdf).toMatch(/15.{0,60}A2.*25.{0,60}A3/)
  })
  it('egy szín mindkét fogé; a közös színű fogak együtt; az összefoglaló-lánc (labor) azonos', async () => {
    const l = await load()
    l.dictate('15-ös és 25-ös tömés, A3.'); expect(l.t.itemShade).toEqual({ '15:tomes': 'A3', '25:tomes': 'A3' })
    l.dictate('15-ös és 16-os tömés A2, 25-ös tömés A3.'); expect(l.t.itemShade).toEqual({ '15:tomes': 'A2', '16:tomes': 'A2', '25:tomes': 'A3' })
    expect(lfSummary('15-ös tömés A2, 25-ös tömés A3.', C).filter(x => x.text.includes('tömés, ')).map(x => x.text.slice(-11))).toEqual(['fogszín A2.', 'fogszín A3.'])
  })
})

describe('B-115: korona átadása = korona rögzítése', () => {
  it('következő teendő, legkorábban 7 nap múlva', async () => {
    const l = await load(), d = today()
    for (const s of ['korona átadása', 'korona átadás', 'a cirkónium korona átadása', 'átadjuk a koronát', 'korona rögzítése']) {
      l.dictate(`15-ös foghúzás. Következő ülésben ${s}.`)
      expect(l.t.suggestList.map(g => [g.tooth, g.typeId]), s).toEqual([[null, 'cementezes']]) // v2.25 (B-133): a kihúzott fogra nem kerül – kérdés
      expect(l.t.askBlock.questions.map(q => [q.group, q.title]), s).toEqual([['fog', 'Következő: Korona rögzítése – melyik fog?']]); expect(l.t.isNextStep(l.t.suggestList[0]!)).toBe(true)
      expect(l.t.sugSlot(l.t.suggestList[0]!)!.date >= addDays(d, 7), s).toBe(true); expect(l.list()).toEqual([`15:huzas:${33000}`])
    }
  })
  it('ma: elvégzett rögzítés; az ideiglenes korona átadása, a kész híd átadása is rögzítés (v2.24, B-132)', () => {
    expect(D('15-ös korona átadása.')).toEqual(['15:cementezes'])
    expect(D('15-ös ideiglenes korona átadása.')).toEqual(['15:ko07'])
    expect(lfFacts('Következő alkalommal híd átadása.', C).javaslat).toEqual(['cementezes'])
    expect(D('15-ös csiszolás koronához.')).toEqual(['15:korona'])
  })
})

describe('B-116: a törzsadatban nem szereplő tömőanyag (amalgám)', () => {
  const mat = (t: string) => preprocess(t, { vocab: C.vocab, materials: items, types }).flags.filter(f => f.kind === 'material').map(f => f.title)
  it('„Új anyag” jelzés egybe- és különírva; a tétel sorában és az összefoglalóban az amalgám, kompozit nem fogy', async () => {
    const l = await load()
    for (const s of ['15-ös amalgámtömés.', '15-ös amalgám tömés.', '15-ös okkluzális tömés amalgámból.', '15-ös okkluzális amalgám-tömés.']) {
      l.dictate(s); const f = l.t.pendingFlags.filter(x => x.kind === 'material')
      expect(f.map(x => x.title), s).toEqual(['Új anyag: „Amalgám”']); expect(f[0]!.detail).toContain('kompozit tömésként szerepel')
      expect(l.t.items.find(i => i.tooth === 15)!.note, s).toBe('anyag: amalgám'); expect(l.t.summaryLines.some(x => x.text.includes('anyag: amalgám')), s).toBe(true)
      expect(l.t.rows.some(r => r.id === 'komp' && r.checked)).toBe(false)
    }
  })
  it('felvétel után az amalgám fogy a kompozit helyett, legközelebb nem kérdez', async () => {
    const l = await load(); l.dictate('15-ös okkluzális amalgámtömés.')
    l.t.resolveFlag(l.t.pendingFlags.find(x => x.kind === 'material')!, 'new')
    const it = l.data.db.items.find(i => i.name === 'Amalgám')!
    for (let k = 0; k < 2; k++) {
      expect(l.t.rows.find(r => r.id === it.id)).toMatchObject({ qty: 1, checked: true }); expect(l.t.rows.some(r => r.id === 'komp')).toBe(false); expect(l.t.pendingFlags).toEqual([])
      l.dictate('25-ös okkluzális amalgám tömés.')
    }
  })
  it('ismert anyag, régi tömés cseréje, tagadás: nincs jelzés', () => {
    for (const t of ['15-ös kompozittömés.', '15-ös üvegionomer tömés.', 'Régi amalgámtömés eltávolítása, 15-ös kompozit tömés.', '15-ös amalgám tömés cseréje.', '15-ös tömés, nem amalgám.']) expect(mat(t), t).toEqual([])
  })
})

describe('B-117: AI-eltérés csak valódi eltérésnél', () => {
  it('a szó szerint elhangzott tétel az AI hiánya miatt nem kérdés; az első ülés nem mond ellent a végleges gyökértömésnek', async () => {
    const l = await load()
    l.dictate('13-as végleges gyökértömés, guttapercha, okkluzális kompozit tömés A3.'); expect(l.list().map(x => x.split(':')[1])).toEqual(['gy03', 'tomes'])
    expect(await ai(l, [13, 'gy01'])).toEqual([]); expect(await ai(l, [13, 'tomes'])).toEqual([])
    l.dictate('13-as gyökérkezelés, végleges gyökértömés, kompozit tömés.'); expect(await ai(l, [13, 'gy01'])).toEqual([])
    l.dictate('12-es gyökérkezelés, kalcium-hidroxid betét.'); expect(l.list().some(x => x.startsWith('12:gy04'))).toBe(true); expect(await ai(l, [12, 'gyoker'])).toEqual([])
  })
  it('cirkon híd: nincs másik anyagú híd, ideiglenes korona, lenyomat és fogelőkészítés kártya', async () => {
    const l = await load()
    const hid: [number, string][] = [[24, 'hid'], [26, 'hid'], [24, 'ko07'], [26, 'ko07'], [24, 'lenyomat'], [26, 'lenyomat'], [24, 'korona'], [26, 'korona']]
    for (const s of ['Lenyomattal, ideiglenes koronával készült a bal felső 4-es, 6-os cirkonkerámia híd.', 'Bal felső 4-es, 6-os fogelőkészítés, lenyomat, ideiglenes korona, cirkon híd.', '24-es és 26-os csiszolás, lenyomatvétel, cirkónium híd, ideiglenes korona.']) {
      l.dictate(s); expect(await ai(l, ...hid), s).toEqual([]); expect(await ai(l, [24, 'hid'], [null, 'lenyomat']), s).toEqual([])
    }
  })
  it('14-es: a varrat tétel, nincs kártya', async () => {
    const l = await load(); l.dictate('14-es foghúzás, szutúra.'); expect(await ai(l, [14, 'huzas'], [14, 'varras'])).toEqual([]); expect(await ai(l, [14, 'huzas'])).toEqual([])
  })
  it('a szabály által kihagyott tétel és a valódi eltérés kártyája megmarad', async () => {
    const l = await load()
    l.dictate('14-es foghúzás, beöltöttük.'); expect(await ai(l, [14, 'huzas'], [14, 'varras'])).toEqual(['ai:+14:varras'])
    // v2.23 (B-125): a ki nem mondott művelet kiesik
    expect(await ai(l, [14, 'huzas'], [14, 'lenyomat'])).toEqual([])
    l.dictate('13-as végleges gyökértömés.'); expect(await ai(l, [13, 'gy03'], [13, 'tomes'])).toEqual([])
    l.dictate('24-es, 26-os cirkon híd.'); expect(await ai(l, [24, 'hid_2'], [24, 'ko07'])).toEqual([])
    l.dictate('15-ös gyökérkezelés.'); expect(await ai(l, [15, 'gy01'])).toEqual(['ai:~15:gy01:gyoker'])
    // nem kimondott, csak a felszínből következtetett tömésnél az AI hiánya is kérdés
    l.dictate('36-os MO. 15-ös foghúzás.'); expect(l.t.items.some(i => i.key === '36:tomes')).toBe(true); expect(l.list().some(x => x.startsWith('36:tomes'))).toBe(false) // v2.25 5. pont 1a.: megerősítésig tisztázandó, díj nélkül
     expect(await ai(l, [15, 'huzas'])).toEqual(['ai:-36:tomes'])
  })
})

describe('B-118: érthető rövid anyagnév', () => {
  it('a Lezárás 📦 sora: „Sebészi varróanyag 1 db”; a „PRF” alak marad', async () => {
    const l = await load(); l.dictate('38-as foghúzás, szutúra, a sebbe PRF.')
    l.t.resolveFlag(l.t.pendingFlags.find(f => f.kind === 'material')!, 'new')
    const s = l.t.closing()!.rows.find(r => r.kind === 'stock')!.text
    expect(s).toContain('Sebészi varróanyag 1 db'); expect(s).toContain('PRF 1 db')
    expect(recordedMat('Kompozit tömőanyag, univerzális (A2)')).toBe('Kompozit')
  })
  it('egyik törzsadat-anyag rövid neve sem puszta jelző', () => {
    expect(Object.fromEntries(['varrat', 'topik', 'tu', 'ideig', 'impl41', 'obl', 'amp', 'gez'].map(id => [id, shortMatName(items.find(i => i.id === id)!.name)]))).toEqual({
      varrat: 'Sebészi varróanyag', topik: 'Felületi érzéstelenítő gél', tu: 'Injekciós tű', ideig: 'Ideiglenes tömőanyag', impl41: 'Titán implantátum', obl: 'Gyökérkezelő öblítő oldat', amp: 'Artikain', gez: 'Gézlap' })
  })
})

describe('3. pont: a két kimondott pillér közötti pótolt fog a hídhoz tartozik', () => {
  it('1–2., 4.: 24, 26 → három tag, szerepekkel; 3 × 118 000 Ft; a 25-ös hídtag a fogtérképen', async () => {
    const l = await load()
    for (const s of ['24-es, 26-os cirkónium híd.', 'Bal felső 4-es, 6-os cirkon híd.', '24-es és 26-os cirkónium híd.']) {
      l.dictate(s); expect(l.list(), s).toEqual(['24:hid_2:354000']); expect(l.price('hid_2')).toBe(118000)
      expect(l.t.items[0]!.note, s).toBe('24, 25, 26 (3 tag: pillér 24 és 26, hídtag 25)'); expect(l.t.statusSketch, s).toEqual({ 25: ['hidtag'] })
    }
    for (const s of ['24-es, 26-os híd.', 'Elkészült a 24-es, 26-os híd.']) expect(D(s), s).toEqual(['24+25+26:hid'])
    expect(lfFacts('Következő ülésben 24-es, 26-os híd.', C).javaslat).toEqual(['24+25+26:hid'])
    expect(D('Foghúzás 24, 26-os híd.')).toEqual(['24:huzas', '26:hid'])
  })
  it('a fogív átnyúlik a középvonalon; több pillér; más fogív nem; tejfog', () => {
    expect(lfFacts('12-es, 21-es híd.', C)).toMatchObject({ elvégzett: ['12+11+21:hid'], állapot: ['11:hidtag'] })
    expect(bridgeSpan([24, 26, 28])).toEqual({ range: [24, 25, 26, 27, 28], pontic: [25, 27] }); expect(lfFacts('24-es, 26-os, 28-as híd.', C).állapot).toEqual(['25:hidtag', '27:hidtag'])
    expect(bridgeSpan([16, 46])).toBeNull(); expect(bridgeSpan([26, 24])).toEqual({ range: [26, 25, 24], pontic: [25] }); expect(bridgeSpan([24, 25])!.pontic).toEqual([])
  })
  it('3.: a fogelőkészítés csak a kimondott pilléreké', async () => {
    const l = await load()
    for (const s of ['24-es, 26-os fogelőkészítés, cirkónium híd.', '24-es és 26-os csiszolás, cirkon híd.']) { l.dictate(s); expect(l.list(), s).toEqual(['24:hid_2:354000', '24:korona:45000', '26:korona:45000']) }
  })
  it('5.: más műveletnél a köztes fog nem kerül be; a tartománnyal mondott híd változatlan', async () => {
    const l = await load()
    l.dictate('Bal felső 4-es, 6-os okkluzális tömés.'); expect(l.list()).toEqual(['24:tomes:39500', '26:tomes:39500']); expect(l.t.statusSketch).toBeNull()
    expect(D('24-es, 26-os foghúzás.')).toEqual(['24:huzas', '26:huzas'])
    l.dictate('14-től 16-ig cirkónium híd.'); expect(l.list()).toEqual(['14:hid_2:354000']); expect(l.t.items[0]!.note).toBe('14–16 (3 tag: pillér 14 és 16, hídtag 15)'); expect(l.t.statusSketch).toEqual({ 15: ['hidtag'] })
  })
  it('az AI-összevetésben a híd egy tétel, a pótolt fogra adva is', async () => {
    const l = await load(); l.dictate('24-es, 26-os cirkónium híd.')
    for (const r of [[[24, 'hid_2']], [[25, 'hid_2']], [[24, 'hid_2'], [25, 'hid_2'], [26, 'hid_2']]] as [number, string][][]) expect(await ai(l, ...r)).toEqual([])
  })
})

describe('4. pont: a kimondott ideiglenes korona és sebvarrás külön díjtétel', () => {
  it('1.: ideiglenes korona fogelőkészítés mellett egy, hídnál tagonként (a pótolt fogra is)', async () => {
    const l = await load()
    l.dictate('15-ös csiszolás, ideiglenes korona.'); expect(l.list()).toEqual(['15:ko07:9500', '15:korona:45000'])
    for (const s of ['24-es, 26-os cirkónium híd, ideiglenes korona.', 'Ideiglenes koronával készült a 24-es, 26-os cirkónium híd.', 'Ideiglenes korona, 24-es, 26-os cirkónium híd.', '24-től 26-ig cirkónium híd, ideiglenes korona.']) {
      l.dictate(s); const t = l.t.doneItems.filter(i => i.typeId === 'ko07')
      expect(t.map(i => i.tooth), s).toEqual([24, 25, 26]); expect(t.reduce((a, i) => a + i.fee, 0)).toBe(28500); expect(l.t.itemTotal, s).toBe(354000 + 28500); expect(l.t.statusSketch, s).toEqual({ 25: ['hidtag'] })
    }
    l.dictate('24-es, 26-os csiszolás, lenyomatvétel, ideiglenes korona, cirkon híd.')
    expect(l.list()).toEqual(['24:hid_2:354000', '24:ko07:9500', '24:korona:45000', '25:ko07:9500', '26:ko07:9500', '26:korona:45000'])
  })
  it('1.: csak a kimondott fogra; a rögzítése, ragasztása nem korona-rögzítés; a levétele nem új korona', () => {
    expect(D('24-es, 26-os híd. 36-os csiszolás, ideiglenes korona.')).toEqual(['24+25+26:hid', '36:ko07', '36:korona'])
    for (const s of ['15-ös csiszolás, ideiglenes korona rögzítése.', '15-ös csiszolás, ideiglenes korona, ragasztás.']) expect(D(s), s).toEqual(['15:ko07', '15:korona'])
    expect(D('15-ös ideiglenes korona eltávolítása.')).toEqual(['15:ko06'])
  })
  it('2.: varrat, szutúra, sebvarrás → Sebvarrás a kezelt fogon, a varróanyag egyszer', async () => {
    const l = await load()
    for (const s of ['38-as foghúzás, szutúra.', '38-as foghúzás, varrat.', '38-as foghúzás, sebvarrás.', 'A 38-ast kihúztuk, bevarrtuk.', '38-as foghúzás. Varrattal zártuk a sebet.', '38-as foghúzás. 36-os okkluzális tömés. Varrat.']) {
      l.dictate(s); expect(l.list().filter(x => /varras/.test(x)), s).toEqual(['38:varras:12000']); expect(l.list().some(x => x.startsWith('38:huzas')), s).toBe(true)
      expect(l.t.rows.filter(r => r.id === 'varrat').map(r => [r.qty, r.checked]), s).toEqual([[1, true]])
    }
    l.dictate('38-as foghúzás, két varrat.'); expect(l.t.rows.find(r => r.id === 'varrat')).toMatchObject({ qty: 2, checked: true }); expect(l.t.summaryLines.some(x => x.text.includes('szokásosnál'))).toBe(false)
  })
  it('3–4.: varratszedés, tagadott, következő ülésre mondott, meglévő és ki nem mondott varratból nincs tétel', async () => {
    const l = await load()
    for (const s of ['38-as varratszedés.', '38-as, szutúraszedés.', 'A 38-ason a varratot kiszedtem.', '38-as foghúzás, varrat nélkül.', '38-as foghúzás, varrat nem kellett.', '38-as foghúzás. Következő ülésben varrat.', '38-as foghúzás. Következő ülésben varratszedés.', '38-as kontroll, a varratok rendben.', '38-as foghúzás.']) { l.dictate(s); expect(l.list().filter(x => /:varras:/.test(x)), s).toEqual([]) }
    expect(D('15-ös csiszolás.')).toEqual(['15:korona']); expect(D('24-es, 26-os híd.')).toEqual(['24+25+26:hid'])
  })
  it('5.: a lenyomatvétel a fogelőkészítés mellett nem külön tétel; önállóan és tervezettként igen', async () => {
    const l = await load()
    for (const s of ['15-ös koronához fogelőkészítés és lenyomatvétel.', '15-ös csiszolás, lenyomatvétel.', '15-ös lenyomatvétel, csiszolás.']) { l.dictate(s); expect(l.list(), s).toEqual(['15:korona:45000']) }
    l.dictate('15-ös lenyomatvétel.'); expect(l.list()).toEqual(['15:lenyomat:15000'])
    expect(D('15-ös csiszolás, 36-os lenyomatvétel.')).toEqual(['15:korona', '36:lenyomat'])
  })
})

it('Demó v2.25 – a v2.25 módosítási gyűjtő alapján', () => { expect(APP_VERSION).toBe('2.27.0'); expect(VERSION_LINE).toBe('Demó v2.27a – a v2.27 módosítási gyűjtő alapján készült') })
