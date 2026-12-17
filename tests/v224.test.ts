// Demó v2.24 – gyűjtő v2.24 1., 3., 4. pont és B-128–B-132. Minden mondat kitalált (a nyelvi jelenség azonos, az adat nem).
import { afterEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import * as vue from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { closingPick } from '../app/utils/v212'
import { addDays, today } from '../app/utils/dates'
import { defaultItems, defaultTypes } from '../app/utils/defaults'
import { preprocess } from '../app/utils/dict/pipeline'
import { buildVocab } from '../app/utils/dict/vocab'
import { CHUNK_MAX_S, fileEstimate, isAudioFile, joinTexts, splitAudio, trackRecognitionUA } from '../app/utils/dict/fileAudio'
import { lfFacts } from '../app/utils/lfSet'
import { forecastItem, usableStock } from '../app/utils/logic'
import { DEFAULT_STATUS_DICT } from '../app/utils/parser'
import { seed } from '../app/utils/seed'
import { consumeStock, expiredOnly, expiryLimits, expiryRows, expiryText, orderSuggestions, planLots, previewLots, scrapLot } from '../app/utils/stock'
import type { DB } from '../app/utils/types'

const items = defaultItems(), types = defaultTypes(), d = today()
const C = { items, types, statusDict: DEFAULT_STATUS_DICT, vocab: buildVocab({ items, types, statusDict: DEFAULT_STATUS_DICT }) }
const D = (t: string) => lfFacts(t, C).elvégzett!.slice().sort()
const J = (t: string) => lfFacts(t, C).javaslat!.slice().sort()
const src = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8') as string
async function load() {
  vi.resetModules()
  Object.assign(globalThis, { ref: vue.ref, computed: vue.computed, watch: vue.watch, reactive: vue.reactive, shallowRef: vue.shallowRef, useRuntimeConfig: () => ({ public: { dataSource: 'browser' } }), nextTick: vue.nextTick })
  setActivePinia(createPinia())
  const { useDataStore } = await import('../app/stores/data')
  const { useTreatmentStore } = await import('../app/stores/treatment')
  const { useDictStore } = await import('../app/stores/dict')
  const { useInventoryStore } = await import('../app/stores/inventory')
  const data = useDataStore(); await data.load()
  const t = useTreatmentStore(), p = data.db.patients[2]!
  const dictate = (text: string) => { t.startNew(p.id); t.setText(text, 0); t.applyParse() }
  const list = () => t.doneItems.map(i => `${i.tooth}:${i.typeId}:${i.fee}`).sort()
  const sug = () => t.suggestList.map(g => `${g.tooth}:${g.typeId}`).sort()
  const qty = (id: string) => t.rows.filter(r => r.id === id && r.checked).reduce((a, r) => a + r.qty, 0)
  const close = () => t.approve(undefined, closingPick(t.closing()!.rows, {})) as { recordId: string }
  return { data, t, p, dictate, list, sug, qty, close, dict: useDictStore(), inv: useInventoryStore() }
}
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })

describe('B-128–B-130: kerámia héj, nem felszívódó, öltöttem', () => {
  it('B-128: a „kerámia héj” Héj tétel, A3 fogszínnel', async () => {
    const l = await load()
    for (const s of ['15-ös kerámia héj, A3.', '15-ös héj, A3.', '15-ös kerámia héjat ragasztottam, A3.']) { l.dictate(s); expect(l.list(), s).toEqual(['15:fe04:112000']); expect(l.t.itemShade, s).toEqual({ '15:fe04': 'A3' }) }
  })
  it('B-129: a „nem felszívódó” jelző, a valódi tagadás tagadás marad', () => {
    expect(D('15-ös nem felszívódó membrán.')).toEqual(['im07_2']); expect(D('15-ös felszívódó membrán.')).toEqual(['im07'])
    expect(D('15-ös foghúzás, nem felszívódó varrat.')).toEqual(['15:huzas', '15:varras'])
    for (const s of ['15-ös felszívódó membrán nem kellett.', '15-ös nem felszívódó membrán nem kellett.', '15-ös foghúzást nem végeztünk.']) expect(D(s), s).toEqual([])
  })
  it('B-130: öltöttem = sebvarrás, egy varróanyag; tagadva, ellenőrzésnél nem', async () => {
    const l = await load()
    for (const s of ['14-es foghúzás, öltöttem.', '14-es foghúzás, összeöltöttem.', '14-es foghúzás, öltés.']) { l.dictate(s); expect(l.list().map(x => x.split(':')[1]), s).toEqual(['huzas', 'varras']); expect(l.qty('varrat'), s).toBe(1) }
    for (const s of ['14-es foghúzás, nem öltöttem.', '14-es foghúzás, varratok rendben.', '14-es foghúzás, a gyereket beoltottam.', '14-es foghúzás, felöltözött.']) expect(D(s), s).toEqual(['14:huzas'])
    expect(D('14-es varratszedés.').some(x => x.includes('varras'))).toBe(false)
  })
})

describe('B-131: új anyag szövegkörnyezet nélkül', () => {
  const mat = (t: string) => preprocess(t, { vocab: C.vocab, materials: items, types }).flags.filter(f => f.kind === 'material').map(f => f.title.replace(/Új anyag: „(.*)”/, '$1'))
  it('vesszővel és „és”-sel, egyedül is', () => {
    for (const s of ['15-ös foghúzás, PRF, sticky bone.', '15-ös foghúzás, PRF és sticky bone.', '15-ös foghúzás, PRF-et és sticky bone-t.']) expect(mat(s), s).toEqual(['PRF', 'Sticky bone'])
    expect(mat('15-ös foghúzás, sticky bone.')).toEqual(['Sticky bone'])
    expect(mat('15-ös foghúzás, Guidor és Fuzykon.')).toEqual(['Guidor', 'Fuzykon'])
  })
  it('köznapi szóra, tagadásra nincs jelzés', () => {
    for (const s of ['15-ös foghúzás, a páciens türelmes, jókedvű és barátságos.', '15-ös foghúzás, hobby, wifi és kávé.', '15-ös foghúzás, PRF nélkül.', '15-ös foghúzás, várakozás és pihenés.', '15-ös foghúzás, taxi és maximum két nap pihenés.', '15-ös tömés, naphosszat dolgozik.', '15-ös foghúzás, jövő héten kontroll.', 'A páciens nyugodt, nylon kesztyű és maszk.']) expect(mat(s), s).toEqual([])
  })
  it('felvétel után nem jelez újra', () => {
    const its = [...items, ...[['prf', 'PRF', 'prf*'], ['sb', 'Sticky bone', 'sticky* bone*']].map(([id, name, k]) => ({ ...items[0]!, id: id!, name: name!, kw: [k!], generic: false }))]
    const v = buildVocab({ items: its, types, statusDict: DEFAULT_STATUS_DICT })
    expect(preprocess('15-ös foghúzás, PRF és sticky bone.', { vocab: v, materials: its, types }).flags.filter(f => f.kind === 'material')).toEqual([])
  })
})

describe('B-132: a híd rögzítése a kész híd beragasztása', () => {
  it('a kimondott fogakra, új híd és díja nélkül; fog nélkül nem a húzott foghoz', async () => {
    const l = await load()
    for (const [s, w] of [['Következő ülésben cirkónium híd rögzítése.', ['null:cementezes']], ['Következő ülésben a 24-es, 26-os cirkónium híd rögzítése.', ['24:cementezes', '26:cementezes']], ['Következő ülésben átadjuk a hidat.', ['null:cementezes']]] as const) {
      l.dictate(`15-ös foghúzás. ${s}`); expect(l.sug(), s).toEqual(w); expect(l.list(), s).toEqual(['15:huzas:33000'])
      const g = l.t.suggestList[0]!; expect(g.note).toBe('híd rögzítése'); expect(l.t.isNextStep(g)).toBe(true); expect(l.t.sugSlot(g)!.date >= addDays(d, 7)).toBe(true)
    }
  })
  it('ma; az előkészített pillérekre; az új híd híd marad', () => {
    expect(D('A 24-es, 26-os cirkónium híd rögzítése.')).toEqual(['24:cementezes', '26:cementezes'])
    expect(J('24-es, 26-os csiszolás. Következő ülésben híd rögzítése.')).toEqual(['24:cementezes', '26:cementezes'])
    expect(D('24-es, 26-os cirkónium híd.')).toEqual(['24+25+26:hid_2']); expect(D('24-es, 26-os ideiglenes híd rögzítése.')).toEqual(['24:ko07', '25:ko07', '26:ko07'])
    expect(J('15-ös foghúzás. Következő ülésben korona rögzítése.')).toEqual(['cementezes']) // v2.25 (B-133): a kihúzott fogra nem kerül
  })
})

/* ---------- 3–4. pont ---------- */
type L = [string, number, number] // LOT, lejárat napokban, mennyiség
function withLots(db: DB, id: string, lots: L[], untracked = 0) {
  db.lots = db.lots.filter(l => l.item !== id).concat(lots.map(([lot, n, qty]) => ({ id: lot, item: id, lot, expiry: addDays(d, n), qty, received: addDays(d, -100), unitPrice: 100 })))
  const it = db.items.find(i => i.id === id)!; it.stock = lots.reduce((s, l) => s + l[2], untracked); return it
}
describe('3. pont: lejárt tételből nem von le', () => {
  it('lejárt + érvényes; több érvényes; a lejárat napja; LOT nélküli maradék', () => {
    const db = seed(), use = (n: number) => previewLots(db, 'amp', n).map(u => [u.lot, u.qty])
    withLots(db, 'amp', [['R', -1, 10], ['A', 0, 3], ['B', 400, 5]])
    expect(use(2)).toEqual([['A', 2]]); expect(use(6)).toEqual([['A', 3], ['B', 3]])
    expect(planLots(db, 'amp', 8).expired).toEqual([]); expect(planLots(db, 'amp', 9)).toMatchObject({ missing: 1, expired: [{ lot: 'R', qty: 1, expired: true }] })
    const it = db.items.find(i => i.id === 'amp')!
    expect(consumeStock(db, it, 6).map(u => u.lot)).toEqual(['A', 'B']); expect(it.stock).toBe(12); expect(db.lots.find(l => l.lot === 'R')!.qty).toBe(10)
    withLots(db, 'amp', [['R', -5, 10]], 4)
    expect(planLots(db, 'amp', 4)).toEqual({ lots: [], missing: 0, expired: [] }); expect(planLots(db, 'amp', 5).missing).toBe(1)
  })
  it('a sor, a levonás és a karton LOT-ja azonos, kérdés nélkül', async () => {
    const l = await load(); withLots(l.data.db, 'amp', [['R', -1, 10], ['B', 300, 1], ['C', 400, 50]])
    l.dictate('26-os foghúzás, két ampulla artikain.')
    const shown = l.t.lotPreview('amp', l.qty('amp')); expect(shown.map(u => u.lot)).toEqual(['B', 'C']); expect(l.t.precheck()).toBeNull()
    const rid = l.close().recordId, rec = l.data.db.records.find(r => r.id === rid)!
    expect(rec.materials.find(m => m.item === 'amp')!.lots).toEqual(shown); expect(l.data.db.movements.at(-1)).toBeTruthy()
    expect(l.data.db.lots.filter(x => x.item === 'amp').map(x => [x.lot, x.qty])).toEqual([['R', 10], ['C', 49]])
    // a lezárt kezelés LOT-adata szerkesztéskor sem változik
    l.t.editRecord(rec.id); expect(l.t.lotPreview('amp', 2)).toEqual(shown)
  })
  it('csak lejárt: kérdés; „Igen, ezt” → megjelölve a kartonba', async () => {
    const l = await load(); withLots(l.data.db, 'amp', [['R', -1, 10]])
    l.dictate('26-os foghúzás, két ampulla artikain.')
    expect(l.t.precheck()).toMatchObject({ lotAsk: { item: 'amp', lots: [{ lot: 'R' }] } })
    const blocked = l.t.approve(); expect(blocked).toHaveProperty('lotAsk'); expect(l.data.db.lots.find(x => x.lot === 'R')!.qty).toBe(10)
    l.t.confirmExpired('amp'); expect(l.t.precheck()).toBeNull(); expect(l.t.lotPreview('amp', 2)).toMatchObject([{ lot: 'R', qty: 2, expired: true }])
    const rid = l.close().recordId, rec = l.data.db.records.find(r => r.id === rid)!
    expect(rec.materials.find(m => m.item === 'amp')!.lots).toMatchObject([{ lot: 'R', qty: 2, expired: true }]); expect(l.data.db.lots.find(x => x.lot === 'R')!.qty).toBe(8)
  })
  it('„Nem, új tétel”: bevételezés után az új tételből, a kezelés megmarad', async () => {
    const l = await load(); withLots(l.data.db, 'amp', [['R', -1, 10]])
    l.dictate('26-os foghúzás, két ampulla artikain.'); expect(l.t.precheck()).toHaveProperty('lotAsk')
    l.inv.receive('amp', { qty: 20, unitPrice: 300, lot: 'UJ', expiry: addDays(d, 500) })
    expect(l.t.s!.text).toContain('foghúzás'); expect(l.t.precheck()).toBeNull()
    const rid = l.close().recordId, rec = l.data.db.records.find(r => r.id === rid)!
    expect(rec.materials.find(m => m.item === 'amp')!.lots).toEqual([{ lot: 'UJ', expiry: addDays(d, 500), qty: 2 }])
    expect(src('../app/pages/kezeles.vue')).toContain("onNew: () => ui.open(ReceiptModal, { itemId: q.item })")
  })
})
describe('4. pont: lejárati előjelzés', () => {
  const bare = () => { const db = seed(); db.appointments = []; db.movements = []; db.orders = []; return db }
  it('két lépcső, anyagonként állítható; hosszú beszerzési idő', () => {
    expect(expiryLimits({ lead: 7 })).toEqual({ warn: 60, red: 30 }); expect(expiryLimits({ lead: 40 })).toEqual({ warn: 60, red: 54 }); expect(expiryLimits({ lead: 60 })).toEqual({ warn: 74, red: 74 })
    expect(expiryLimits({ lead: 7, expWarn: 100, expRed: 10 })).toEqual({ warn: 100, red: 10 }); expect(expiryLimits({ lead: 7, expWarn: null, expRed: null })).toEqual({ warn: 60, red: 30 })
  })
  it('sárga csak megmaradó mennyiségnél; a szövegben a várható maradék', () => {
    const db = bare(), it = withLots(db, 'amp', [['S', 50, 20]]), row = () => expiryRows(db).find(r => r.lot.lot === 'S')!
    expect(row()).toMatchObject({ level: 'yellow', left: 20 }); expect(expiryText(row())).toContain('LOT S: 50 nap múlva lejár, kb. 20')
    // heti 16 db fogyás: a lejáratig elfogy
    db.movements.push({ id: 'm', item: 'amp', date: addDays(d, -5), qty: -256, kind: 'use', note: '' })
    expect(row()).toMatchObject({ level: 'green', left: 0 })
    // v2.25 3. pont: 30 napon belül is csak akkor piros, ha nem fogy el addig
    withLots(db, 'amp', [['S', 20, 20]]); expect(row().level).toBe('green'); withLots(db, 'amp', [['S', 20, 500]]); expect(row().level).toBe('red'); withLots(db, 'amp', [['S', -1, 20]]); expect(row().level).toBe('red'); expect(expiryText(row())).toContain('lejárt')
    expect(it.expWarn).toBeUndefined()
  })
  it('menüjelvény igen, Teendők nem; anyagonként egyszer', async () => {
    const l = await load(), db = l.data.db; db.lots = []; const n = l.inv.badge
    const { todoAlerts } = await import('../app/utils/v24'), todo = todoAlerts(db).total
    const it = withLots(db, 'lido', [['X', 10, 5], ['Y', 12, 500]]); expect(l.inv.alerts.some(i => i.id === it.id)).toBe(false)
    expect(l.inv.badge).toBe(n + 1); expect(l.inv.badgeTitle).toContain('LOT X: 10 nap múlva lejár'); expect(todoAlerts(db).total).toBe(todo)
  })
  it('a lejárt készlet nem használható: a javaslat utánrendelést kér', () => {
    const db = bare(), it = withLots(db, 'amp', [['R', -1, 500]])
    expect(usableStock(db, it)).toBe(0); expect(forecastItem(db, it)).toMatchObject({ runOut: d, level: 'red', low: true })
    const s = orderSuggestions(db).find(x => x.item.id === 'amp')!; expect(s.qty).toBe(it.target); expect(s.reason).toContain('lejárt')
    withLots(db, 'amp', [['B', 600, 500]]); expect(orderSuggestions(db).some(x => x.item.id === 'amp')).toBe(false)
  })
  it('a lefoglalt kezelés előtt lejáró tétel sem számít', () => {
    const db = seed(), it = withLots(db, 'amp', [['S', 5, 500]]), a = db.appointments[0]!
    db.appointments = [{ ...a, id: 'z', date: addDays(d, 20), typeIds: [db.types.find(t => t.mats.some(m => m.item === 'amp'))!.id], status: undefined as never }]
    expect(forecastItem(db, it).runOut).toBe(addDays(d, 20)); withLots(db, 'amp', [['S', 25, 500]]); expect(forecastItem(db, it).runOut).toBeNull()
  })
  it('a kezelés indításakor szól, ha csak lejárt van', async () => {
    const l = await load(), db = l.data.db, ty = db.types.find(t => t.mats.some(m => m.item === 'amp'))!
    db.appointments.push({ ...db.appointments[0]!, id: 'ma', patientId: l.p.id, date: d, typeIds: [ty.id], items: undefined, planned: { teeth: [26], surfaces: {} } as never })
    withLots(db, 'amp', [['R', -2, 10]]); l.t.startFromAppointment('ma'); expect(l.t.startExpired.map(q => q.item)).toContain('amp')
    withLots(db, 'amp', [['R', -2, 10], ['B', 100, 10]]); expect(l.t.startExpired.map(q => q.item)).not.toContain('amp')
  })
  it('selejtezés: a készletről lekerül, a mozgásnaplóban nyoma marad; érvényes tétel nem selejtezhető', () => {
    const db = bare(), it = withLots(db, 'amp', [['R', -1, 10], ['B', 100, 5]])
    expect(scrapLot(db, 'B')).toBeNull(); expect(scrapLot(db, 'R')).toMatchObject({ kind: 'scrap', qty: -10, lot: 'R' })
    expect(it.stock).toBe(5); expect(db.lots.filter(l => l.item === 'amp').map(l => l.lot)).toEqual(['B']); expect(db.movements.at(-1)!.kind).toBe('scrap')
    expect(expiredOnly(db, [{ item: 'amp', qty: 99 }])).toEqual([])
  })
})

/* ---------- 1. pont ---------- */
const RATE = 1000
/** beszéd (zajos szinusz) a megadott szünetekkel [kezdet, hossz] mp */
function speech(sec: number, pauses: [number, number][] = []) {
  const x = new Float32Array(sec * RATE)
  for (let i = 0; i < x.length; i++) { const t = i / RATE; x[i] = pauses.some(([a, l]) => t >= a && t < a + l) ? 0 : 0.4 * Math.sin(i * 1.3) }
  return x
}
describe('1. pont: darabolás', () => {
  it('rövid felvétel egy darab; a leghosszabb szünet közepén vág, hézag és átfedés nélkül', () => {
    expect(splitAudio(speech(20), RATE)).toEqual([{ from: 0, to: 20000, overlap: false }]); expect(splitAudio(new Float32Array(0), RATE)).toEqual([])
    const c = splitAudio(speech(50, [[21, 0.3], [25, 1]]), RATE); expect(c.length).toBe(2); expect(c[0]!.to).toBeGreaterThan(25300); expect(c[0]!.to).toBeLessThan(25700); expect(c[1]).toEqual({ from: c[0]!.to, to: 50000, overlap: false })
  })
  it('szünet nélkül átfed; minden minta benne van, egy darab sem hosszabb a korlátnál', () => {
    const long = speech(900, Array.from({ length: 128 }, (_v, i) => [i * 7 + 3, 0.5] as [number, number]))
    for (const x of [speech(120), long, new Float32Array(70000)]) {
      const c = splitAudio(x, RATE); expect(c[0]!.from).toBe(0); expect(c.at(-1)!.to).toBe(x.length)
      expect(c.every((p, i) => p.to > p.from && p.to - p.from <= CHUNK_MAX_S * RATE && (!i || (p.overlap ? p.from < c[i - 1]!.to : p.from === c[i - 1]!.to)))).toBe(true)
    }
    expect(splitAudio(speech(120), RATE).slice(1).every(p => p.overlap)).toBe(true)
    const c = splitAudio(long, RATE); expect(fileEstimate(c, RATE)).toMatchObject({ neurons: 699 }); expect(c.length).toBeLessThanOrEqual(45)
  })
})
describe('1. pont: az átiratok összefűzése', () => {
  const j = (a: string, b: string, overlap = true) => joinTexts([{ text: a, overlap: false }, { text: b, overlap }])
  it('átfedő határ: a közös szavak egyszer, a csonka szó egészben', () => {
    expect(j('36-os kompozit tömés, két ampulla', 'Két ampulla artikain.')).toBe('36-os kompozit tömés, két ampulla artikain.')
    expect(j('kérek öt tam', 'öt tampont, polírozás')).toBe('kérek öt tampont, polírozás')
    expect(j('kérek öt tampont', 'pont polírozás')).toBe('kérek öt tampont pont polírozás')
    expect(j('36-os fog meziális', 'ziális tömés')).toContain('tömés')
    expect(j('A 36-os fogon.', 'fogon tömés.')).toBe('A 36-os fogon tömés.')
  })
  it('szünetnél vágva a valódi ismétlés megmarad; közös szó nélkül semmi nem vész el; üres darab', () => {
    expect(j('Kérek egy tampont.', 'Tampont kérek.', false)).toBe('Kérek egy tampont. Tampont kérek.')
    expect(j('alma körte', 'szilva barack')).toBe('alma körte szilva barack')
    expect(joinTexts([{ text: 'Egy.', overlap: false }, { text: ' ', overlap: false }, { text: 'Kettő.', overlap: false }])).toBe('Egy. Kettő.')
  })
  it('fájltípus; a hangsávos felismerés csak asztali Chrome / Edge 135-től', () => {
    for (const n of ['a.MP3', 'b.m4a', 'c.wav']) expect(isAudioFile({ name: n })).toBe(true)
    expect(isAudioFile({ name: 'x.zip', type: 'application/zip' })).toBe(false)
    const w = (v: string) => `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${v}.0.0.0 Safari/537.36`
    expect([trackRecognitionUA(w('134')), trackRecognitionUA(w('135')), trackRecognitionUA(w('140') + ' Edg/140.0'), trackRecognitionUA(w('140') + ' OPR/120'), trackRecognitionUA('Mozilla/5.0 (Macintosh) Version/18.0 Safari/605.1'), trackRecognitionUA('Mozilla/5.0 (X11) Gecko/20100101 Firefox/140.0')]).toEqual([false, true, true, false, false, false])
    expect(trackRecognitionUA(w('140'), [{ brand: 'Google Chrome', version: '140' }])).toBe(true); expect(trackRecognitionUA(w('140'), [{ brand: 'Brave', version: '140' }])).toBe(false); expect(trackRecognitionUA(w('140'), undefined, true)).toBe(false)
  })
})
describe('1. pont: a betöltött felvétel a diktálási láncon', () => {
  async function file(sec: number, answer: (n: number) => { status?: number; body: object }) {
    const l = await load()
    const x = speech(sec, Array.from({ length: Math.ceil(sec / 5) }, (_v, i) => [i * 5 + 4, 0.6] as [number, number]))
    vi.stubGlobal('window', { AudioContext: class { state = 'running'; decodeAudioData = async () => ({ duration: sec, sampleRate: RATE, numberOfChannels: 1, getChannelData: () => x }); close = async () => {} } })
    let n = 0; const sent: number[] = []
    vi.stubGlobal('navigator', { onLine: true, userAgent: 'x' })
    vi.stubGlobal('fetch', vi.fn(async (u: string, o: { body: Uint8Array }) => { if (!String(u).includes('atiras')) return new Response('{}'); sent.push(o.body.length); const a = answer(n++); return new Response(JSON.stringify(a.body), { status: a.status || 200 }) }))
    const { useFileDictStore } = await import('../app/stores/fileDict'), { useVoiceStore } = await import('../app/stores/voice')
    const fd = useFileDictStore(), voice = useVoiceStore()
    await fd.load({ name: 'rendelo.mp3', size: 1, arrayBuffer: async () => new ArrayBuffer(1) } as never)
    const until = async (f: () => boolean) => { for (let i = 0; i < 400 && !f(); i++) await new Promise(r => setTimeout(r, 10)) }
    const run = () => { fd.mode = 'fast'; expect(fd.arm(l.p.id)).toBe(true); fd.begin({ prompt: () => '', onDone: r => { res.push(r); l.t.finishDictation(r as never) } }) }
    const res: { text: string; noSpeech: boolean }[] = []
    return { ...l, fd, voice, sent, res, run, until }
  }
  const SAY = ['36-os kompozit tömés.', 'Két ampulla artikain.', 'Kérek öt tampont.']
  it('gyors mód: sorrendben, csak Whisper; a végén ugyanaz a feldolgozás; a hang nem marad meg', async () => {
    const f = await file(70, n => ({ body: { ok: true, text: SAY[n], model: 'w' } })); expect(f.fd.phase).toBe('ready'); expect(f.fd.est.requests).toBe(3)
    f.run(); expect(f.voice.fileOn).toBe(true); await f.until(() => f.fd.phase === 'done')
    expect(f.res.map(r => r.text)).toEqual([SAY.join(' ')]); expect(f.fd.both).toBe(false); expect(f.voice.fileOn).toBe(false)
    expect(f.sent.every(b => b <= 44 + 30 * 16000 * 2)).toBe(true); expect(f.t.s!.text).toBe(SAY.join(' ')); expect(f.list().map(x => x.split(':').slice(0, 2).join(':'))).toEqual(['36:tomes'])
    expect(f.voice.lastRecording()).toBeNull(); expect(f.voice.hasRecording()).toBe(false); expect(f.voice.lastWavUrl).toBe('')
    // a javított szöveg újrafuttatása új kezelésen
    f.fd.rerun('46-os foghúzás.', r => f.t.finishDictation(r as never)); expect(f.t.s!.text).toBe('46-os foghúzás.'); expect(f.t.s!.fromFile).toBe(true); expect(f.list().some(x => x.startsWith('46:huzas'))).toBe(true)
  })
  it('hiba közben: a kész rész megmarad, a hiányzó darabtól folytatható', async () => {
    let bad = true
    const f = await file(70, n => (n === 1 && bad ? { status: 429, body: { ok: false, error: 'eszközönként legfeljebb 60 kérés / óra', limited: true } } : { body: { ok: true, text: SAY[n > 1 ? n - 1 : n] } }))
    f.run(); await f.until(() => f.fd.phase === 'error'); expect(f.fd.failed).toBe(1); expect(f.fd.doneText).toBe(SAY[0]); expect(f.fd.error).toContain('óránkénti'); expect(f.res).toEqual([])
    bad = false; f.fd.retry(); await f.until(() => f.fd.phase === 'done'); expect(f.res[0]!.text).toBe(SAY.join(' ')); expect(f.sent.length).toBe(4)
  })
  it('hiba után befejezve csak a kész rész; túl hosszú és ismeretlen fájl', async () => {
    const f = await file(70, n => (n ? { status: 502, body: { ok: false, error: 'x' } } : { body: { ok: true, text: SAY[0] } }))
    f.run(); await f.until(() => f.fd.phase === 'error'); f.fd.finish(); expect(f.res[0]!.text).toBe(SAY[0]); expect(f.fd.phase).toBe('done')
    const g = await file(905, () => ({ body: {} })); expect(g.fd.phase).toBe('empty'); expect(g.fd.error).toContain('részletekben')
    await g.fd.load({ name: 'a.zip', size: 1 } as never); expect(g.fd.error).toContain('nem tudja megnyitni')
  })
  it('élő mód: lejátszás, szünet, folytatás, leállításkor az addigi rész; a böngésző hangsávot kap, nem mikrofont', async () => {
    const f = await file(70, n => ({ body: { ok: true, text: SAY[n] } })), srcs: { onended: null | (() => void); on: boolean }[] = [], starts: unknown[] = []
    let now = 0, susp = 0
    const track = { kind: 'audio' }
    class AC { state = 'running'; get currentTime() { return now } destination = {}; resume = async () => {}; suspend = async () => { susp++ }; close = async () => {}; createMediaStreamDestination = () => ({ stream: { getAudioTracks: () => [track] } }); createBuffer = (_c: number, n: number) => ({ getChannelData: () => new Float32Array(n) }); createBufferSource = () => { const s = { buffer: null, onended: null as null | (() => void), on: false, connect() {}, start() { s.on = true }, stop() { s.on = false } }; srcs.push(s); return s } }
    class SR { ev: Record<string, (() => void)[]> = {}; onresult: ((e: unknown) => void) | null = null; onend: (() => void) | null = null
      start(t: unknown) { starts.push(t); if (t !== track) throw new TypeError('x'); queueMicrotask(() => { this.ev.start?.forEach(h => h()); this.onresult?.({ resultIndex: 0, results: [Object.assign([{ transcript: 'élő szöveg' }], { isFinal: true })] }) }) }
      stop() { queueMicrotask(() => { this.onend?.(); this.ev.end?.forEach(h => h()) }) } abort() {}
      addEventListener(k: string, h: () => void) { (this.ev[k] = this.ev[k] || []).push(h) } }
    vi.stubGlobal('window', { AudioContext: AC, SpeechRecognition: SR }); vi.stubGlobal('navigator', { onLine: true, userAgent: 'x (Windows NT 10.0) Chrome/140.0.0.0 Safari/537.36' })
    f.fd.arm(f.p.id); f.fd.begin({ prompt: () => '', onDone: r => f.res.push(r) })
    await f.until(() => !!srcs[0]?.on); expect(f.fd.both).toBe(true); expect(starts).toEqual([{}, track]); expect(f.voice.live).toContain('élő')
    await f.fd.pause(); expect(susp).toBe(1); expect(f.fd.phase).toBe('pause'); await f.fd.resume(); expect(f.fd.phase).toBe('run')
    srcs[0]!.onended!(); await f.until(() => !!srcs[1]?.on && f.fd.parts[0]!.state === 'done'); expect(f.fd.doneText).toBeTruthy(); expect(f.res).toEqual([])
    now = 5; await f.until(() => f.fd.pos > 20); f.voice.stop(); await f.until(() => f.fd.phase === 'done')
    expect(f.sent.length).toBe(2); expect(f.sent[1]!).toBeLessThan(44 + 6 * 32000); expect(f.res.length).toBe(1); expect(starts.slice(1).every(t => t === track)).toBe(true); expect(f.voice.fileOn).toBe(false)
  })
  it('öntanulás nincs; új kezelésnél visszaáll', async () => {
    const l = await load(); l.dict.init(); l.dictate('36-os tömés.'); l.t.s!.fromFile = true; const n = l.dict.s.personal.length
    expect(l.t.learnFromCorrection('kompozid tömés', 'kompozit tömés').n).toBe(0); expect(l.dict.learnInterp({ phrase: 'kérek öt tampont', cat: 'anyag', item: 'tampon', qty: 5, from: 'a', to: 'b' } as never)).toBeNull(); expect(l.dict.s.personal.length).toBe(n)
    l.t.startNew(l.p.id); expect(l.dict.noLearn).toBe(!!l.t.s!.fromFile)
  })
  it('csak a teszt ágon', () => {
    expect(src('../app/pages/kezeles.vue')).toContain("__MOLIO_DEV__ ? defineAsyncComponent(() => import('~/components/dev/FilePanel.vue'))"); expect(src('../app/components/dev/DictLab.vue')).toContain('<LabFile />')
  })
})
