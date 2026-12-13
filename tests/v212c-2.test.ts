// Demó v2.12c (2/2) – gyűjtő v2.12 7. pont (tétel felvétele és törlése, az anyagok automatikus követésével; B-062)
// és 11. pont (státusz és parodontális státusz a kezelési diktálásban: szóbeli jelzés, külön kattintás nélkül).
// @ts-expect-error – a Node típusdefiníciói nincsenek telepítve (a tesztek Node-ban futnak)
import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import * as vue from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { classifySentence, recBadge, restTeeth, routeDictation, splitStatus, statusOfSentences } from '../app/utils/v212c'
import { closingPick, closingRows } from '../app/utils/v212'
import { contentFilter } from '../app/utils/v26'
import { perioRun } from '../app/utils/perio'
import { defaultItems, defaultTypes } from '../app/utils/defaults'
import { DEFAULT_STATUS_DICT } from '../app/utils/parser'
import { preprocess } from '../app/utils/dict/pipeline'

const src = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8')
const C = { types: defaultTypes(), items: defaultItems(), statusDict: DEFAULT_STATUS_DICT }
const MIXED = 'Harminchét szuvas, tömés. Tizennyolc hiányzik. Tasakmérés. Negyvenhat bukkális: négy három négy. Vissza a kezeléshez. Kérek két tampont.'

async function load() {
  Object.assign(globalThis, { ref: vue.ref, computed: vue.computed, watch: vue.watch, reactive: vue.reactive, shallowRef: vue.shallowRef, useRuntimeConfig: () => ({ public: { dataSource: 'browser' } }), nextTick: vue.nextTick, onMounted: vue.onMounted })
  setActivePinia(createPinia())
  const { useDataStore } = await import('../app/stores/data')
  const { useTreatmentStore } = await import('../app/stores/treatment')
  const { usePerioStore } = await import('../app/stores/perio')
  const { useDictStore } = await import('../app/stores/dict')
  const data = useDataStore()
  await data.load()
  ;['q1', 'q2', 'q3', 'q4', 'q5', 'q6', 'q7', 'q8'].forEach(id => data.db.patients.push({ id, name: 'Teszt ' + id, birth: '1980-01-01', taj: '', phone: '', email: '', address: '', healthWarning: '', internalNote: '', needsBuffer: false, dentition: 'permanent' as const, dentitionHistory: [], statuses: [], created: '2026-01-01', remind: 'none' as never, doctorId: data.db.doctors[0]!.id }))
  return { t: useTreatmentStore(), pe: usePerioStore(), dict: useDictStore(), data }
}
type L = Awaited<ReturnType<typeof load>>
const row = (t: L['t'], id: string) => t.rows.find(r => r.id === id)

describe('7. pont: tétel felvétele és törlése – anyagszabályok (B-062)', () => {
  let L: L
  beforeAll(async () => { L = await load() })

  it('kézi felvétel diktált kezelésnél: a csomag azonnal levonandó (nem javaslat), a díj frissül', () => {
    const { t } = L
    t.startNew('q1'); t.setText('Fog harminchat, okkluzális kompozit tömés. Kérek két tampont.', 0); t.applyParse()
    const fee0 = t.itemTotal
    t.addItem(46, 'gyoker')
    const gy = C.types.find(x => x.id === 'gyoker')!
    gy.mats.forEach(m => { const r = row(t, m.item); expect(r, m.item).toBeTruthy(); expect(r!.sug, m.item).toBeFalsy(); expect(r!.checked, m.item).toBe(true) })
    expect(t.itemTotal).toBeGreaterThan(fee0)
    expect(t.items.find(i => i.tooth === 46 && i.typeId === 'gyoker')?.state).toBe('done')
    t.cancel(); t.dropDraft('q1', null)
  })

  it('törlés: a csomag kikerül; a diktált mennyiség marad, de a sor ⚠ (megerősítésig a mentés vár); a díj azonnal frissül', () => {
    const { t } = L
    t.startNew('q2'); t.setText('Fog harminchat, okkluzális kompozit tömés, két kapszula kompozit.', 0); t.applyParse()
    const it = t.items.find(i => i.tooth === 36 && i.typeId === 'tomes')!
    expect(it).toBeTruthy()
    expect(row(t, 'komp')?.qty).toBe(2)
    expect(t.removeItem(it.key)).toBe(true)
    expect(t.items.some(i => i.key === it.key)).toBe(false)
    expect(t.itemTotal).toBe(0)
    const r = row(t, 'komp')!
    expect(r.qty).toBe(2); expect(r.rmWarn).toBe(true)
    expect(t.rowsReview).toBeGreaterThan(0)
    t.confirmRow('komp')
    expect(row(t, 'komp')!.rmWarn).toBeFalsy()
    t.cancel(); t.dropDraft('q2', null)
  })

  it('törlés: a kézzel átírt mennyiség marad (⚠), a csak csomagból jövő anyag kikerül', () => {
    const { t } = L
    t.startNew('q3'); t.addItem(26, 'tomes')
    const mats = C.types.find(x => x.id === 'tomes')!.mats.map(m => m.item)
    const [a, b] = mats
    t.setQty(a!, 7)
    const key = t.items.find(i => i.tooth === 26)!.key
    t.removeItem(key)
    expect(row(t, a!)?.qty).toBe(7); expect(row(t, a!)?.rmWarn).toBe(true)
    if (b) expect(row(t, b)).toBeUndefined()
    t.cancel()
  })

  it('a tervezett tétel törlése a tervből is törli; „Visszavonás” visszaállítja', () => {
    const { t } = L
    t.startNew('q4')
    t.s!.planItems = [{ tooth: 16, typeId: 'tomes', surfaces: ['O'] }]; t.s!.hasPlan = true; t.s!.planned = { teeth: [16], surfaces: { 16: ['O'] } }; t.s!.teeth = [16]
    const k = t.items.find(i => i.origin === 'planned')!.key
    t.removeItem(k)
    expect(t.s!.planItems).toHaveLength(0)
    expect(t.items.some(i => i.key === k)).toBe(false)
    expect(t.s!.planned?.teeth).not.toContain(16)
    expect(t.undoRemove()).toBe(true)
    expect(t.s!.planItems).toHaveLength(1)
    expect(t.items.find(i => i.key === k)?.origin).toBe('planned')
    t.cancel()
  })

  it('a diktált tétel törlése az öntanulás naplójába kerül; visszavonáskor a bejegyzés kikerül', () => {
    const { t, dict } = L
    t.startNew('q5'); t.setText('Fog harminchat, extrakció.', 0); t.applyParse()
    const n0 = dict.s.log.length
    const k = t.items.find(i => i.typeId === 'huzas')!.key
    t.removeItem(k)
    expect(dict.s.log.length).toBe(n0 + 1)
    expect(dict.s.log.at(-1)!.final).toContain('törölt tétel: 36')
    t.undoRemove()
    expect(dict.s.log.length).toBe(n0)
    t.cancel(); t.dropDraft('q5', null)
  })

  it('felület: „+ Hozzáad” a tétellista végén, 🗑 minden tételen (a terv kártyáin is), törlés „Visszavonás” értesítéssel, megerősítő ablak nélkül', () => {
    const k = src('../app/pages/kezeles.vue')
    expect(k).toMatch(/<AddButton class="add-end" title="Tétel hozzáadása kezelés közben" data-test="tetel-plusz"/)
    ;['data-test="terv-torol"', 'data-test="tetel-torol"', 'data-test="fog-torol"'].forEach(x => expect(k).toContain(x))
    expect(k).toMatch(/label: 'Visszavonás', fn: \(\) => \{ tx\.undoRemove\(\) \}/)
    const del = k.slice(k.indexOf('function delItem'), k.indexOf('function delItem') + 200)
    expect(del).not.toContain('confirm(')
    expect(k).toContain('list="muvelet-lista"')
  })
})

describe('11. pont: kezelés / státusz / paro egy diktálásban', () => {
  it('mondatonkénti felismerés: kezelés, státusz, paro (be / ki szóban), kétértelmű mérés', () => {
    expect(classifySentence('Harminchat MO tömés.', C)).toBe('treat')
    expect(classifySentence('Tizenhat korona.', C)).toBe('treat')
    expect(classifySentence('Tizenháromtól huszonháromig ép.', C)).toBe('status')
    expect(classifySentence('Tizennyolc és huszonnyolc hiányzik, tizenhat korona, a többi ép.', C)).toBe('status')
    expect(classifySentence('Harminchét szuvas, tömés.', C)).toBe('treat')
    expect(classifySentence('Most a paro.', C)).toBe('perioIn')
    expect(classifySentence('Parodontális státusz következik.', C)).toBe('perioIn')
    expect(classifySentence('Paro kész.', C)).toBe('perioOut')
    expect(classifySentence('Vissza a kezeléshez.', C)).toBe('perioOut')
    expect(classifySentence('Tizenhat bukkális: három kettő három.', C)).toBe('perio')
    expect(classifySentence('Tizenhat tasak három kettő négy.', C)).toBe('perio')
    expect(classifySentence('Tizenhat három kettő három.', C)).toBe('perioAmb')
    // a parodontális módban a kezelési mondat kiléptet
    expect(classifySentence('Harminchat MO tömés.', C, true)).toBe('treat')
    expect(classifySentence('Kettő kettő három.', C, true)).toBe('perio')
  })

  it('vegyes diktálás (kezelés + státusz + paro egy szövegben): mindegyik a maga helyére, kattintás nélkül', () => {
    const r = routeDictation(MIXED, C)
    expect(r.entered).toBe(true); expect(r.exited).toBe(true); expect(r.endPerio).toBe(false)
    expect(r.perio).toBe('Negyvenhat bukkális: négy három négy.')
    expect(r.treat).toContain('Harminchét szuvas, tömés.'); expect(r.treat).toContain('Tizennyolc hiányzik.'); expect(r.treat).toContain('Kérek két tampont.')
    expect(r.treat).not.toMatch(/tasakm|negyvenhat|vissza/i)
    expect(perioRun(r.perio).teeth[46]!.pd.slice(0, 3)).toEqual([4, 3, 4])
  })

  it('magától be (egyértelmű mérés) és ki (kezelési mondat); írásjel nélküli (böngésző) szövegben a parancsnál kettéválik', () => {
    const a = routeDictation('Fog harminchat, kompozit tömés. Tizenhat bukkális: három kettő három, vérzik. Kettő kettő három. Harminchat MO tömés.', C)
    expect(a.segs.map(s => s.to)).toEqual(['treat', 'perio', 'perio', 'treat'])
    const b = routeDictation('harminchat kompozit tömés parodontális státusz tizenhat bukkális három kettő három paro kész kérek két tampont', C)
    expect(b.perio).toBe('tizenhat bukkális három kettő három.')
    expect(b.treat).toBe('harminchat kompozit tömés. kérek két tampont.')
    // a parodontális módban indult felvétel: a „paro kész” után a kezelésbe
    const c = routeDictation('Három kettő három. Paro kész. Harminchat MO tömés.', C, { perio: true })
    expect(c.perio).toBe('Három kettő három.'); expect(c.treat).toBe('Harminchat MO tömés.'); expect(c.exited).toBe(true)
  })

  it('kétértelmű mérés: kérdés (egy koppintás); kikapcsolt paro: szóbeli jelzésre sem vált', () => {
    const r = routeDictation('Fog harminchat, kompozit tömés. Tizenhat három kettő három.', C)
    expect(r.ask).toEqual(['Tizenhat három kettő három.']); expect(r.entered).toBe(false)
    const off = routeDictation('Most a paro. Tizenhat bukkális: három kettő három.', C, { perioOn: false })
    expect(off.entered).toBe(false); expect(off.perio).toBe(''); expect(off.endPerio).toBe(false)
  })

  it('státusz-mondat: nem jelöl ki kezelést; tartomány, „a többi” (⚠ ellentmondó korábbi státusznál)', () => {
    const p = preprocess('Fog harminchat, kompozit tömés. Tizennyolc és huszonnyolc hiányzik, tizenhat korona, a többi ép.', { contentFilter: false }).text
    const sp = splitStatus(p, C)
    expect(sp.status).toHaveLength(1); expect(sp.treat).toContain('harminchat')
    const st = statusOfSentences(sp.status, C.statusDict)
    expect(st.teeth).toEqual({ 16: ['korona'], 18: ['hianyzik'], 28: ['hianyzik'] })
    expect(st.rest).toEqual(['ep'])
    const rest = restTeeth([11, 16, 21, 36, 46], [16, 36], ['ep'], { 46: ['korona'], 21: ['ep'] })
    expect(rest.map(r => r.tooth)).toEqual([11, 21, 46])
    expect(rest.find(r => r.tooth === 46)!.warn).toBe(true); expect(rest.find(r => r.tooth === 11)!.warn).toBe(false)
    // a tartalmi szűrő a státusz-mondatot nem dobja el
    expect(contentFilter('Tizenháromtól huszonháromig ép. A többi ép.').removed).toEqual([])
  })

  it('kis jelvény a rögzítés fajtájáról; záró összesítő: „Státusz” és „Paro” sor, kivehető pipával', () => {
    expect(recBadge('status', null)).toBe('🦷 Státusz')
    expect(recBadge(null, { tooth: 16, side: 0 })).toBe('Paro ▸ 16 bukkális')
    // v2.15 2. pont (B-077): a kezelési mondat után a jelvény „Kezelés” (korábban üres volt, és a régi nézet jelvénye maradt)
    expect(recBadge('treat', null)).toBe('Kezelés')
    const rows = closingRows({ done: [], mats: [], next: [], recall: [], date: '2026-12-10', infoChannels: [], status: { teeth: 6, warn: 1 }, perio: { teeth: 28 } })
    expect(rows.find(r => r.id === 'status')).toMatchObject({ text: 'Státusz: 6 fog', warn: 1, checked: true })
    expect(rows.find(r => r.id === 'perio')).toMatchObject({ text: 'Paro: 28 fog', checked: true })
    expect(closingPick(rows, { status: false })).toMatchObject({ status: false, perio: true })
  })

  it('store: a kezelési diktálás státusz-mondata vázlat (nem tétel), a „többi ép” a záró összesítőben; a lezárással a kartonra', async () => {
    const L = await load(); const { t, data } = L
    const pat = data.db.patients.find(p => p.id === 'q6')!
    pat.statuses = [{ id: 'st0', date: '2026-01-01', dentition: 'permanent', teeth: { 46: ['korona'] }, note: '' } as never]
    t.startNew('q6'); t.setText('Fog harminchat, kompozit tömés. Tizennyolc és huszonnyolc hiányzik, tizenhat korona, a többi ép.', 0); t.applyParse()
    expect(t.items.map(i => `${i.tooth}:${i.typeId}`)).toEqual(['36:tomes'])
    expect(t.s!.teeth).not.toContain(16)
    const ch = t.statusChanges
    expect(ch.find(c => c.tooth === 16)?.to).toEqual(['korona'])
    expect(ch.find(c => c.tooth === 36)).toBeUndefined() // a ma kezelt fog nem „többi”
    expect(ch.find(c => c.tooth === 46)).toMatchObject({ rest: true, warn: true })
    expect(ch.filter(c => c.rest).length).toBeGreaterThan(20)
    const c = t.closing()!
    expect(c.rows.find(r => r.id === 'status')?.text).toBe(`Státusz: ${ch.length} fog`)
    expect(t.summaryLines.some(l => l.text.startsWith('A többi fog ('))).toBe(true)
    // a „többi” vázlat egyben elvethető
    t.dropRest(); expect(t.statusChanges.some(c => c.rest)).toBe(false)
    t.cancel(); t.dropDraft('q6', null)
  })

  it('store: a diktálás végén a parodontális rész a diagramra kerül, a kezelési rész a diktálásba; a kétértelmű kérdés egy koppintással', async () => {
    const L = await load(); const { t, pe } = L
    t.startNew('q7')
    t.setText(MIXED, 0)
    const r = t.routeTail(MIXED, false)!
    expect(r.entered && r.exited).toBe(true)
    expect(t.s!.text).not.toMatch(/negyvenhat bukk/i)
    expect(pe.patientId).toBe('q7'); expect(pe.active).toBe(false)
    expect(pe.state.teeth[46]!.pd.slice(0, 3)).toEqual([4, 3, 4])
    t.applyParse()
    expect(t.items.map(i => `${i.tooth}:${i.typeId}`)).toEqual(['37:tomes'])
    expect(t.statusChanges.map(c => c.tooth)).toEqual(expect.arrayContaining([18, 37]))
    expect(t.closing()!.rows.find(x => x.id === 'perio')?.text).toBe('Paro: 1 fog')
    // kétértelmű mérés: kérdés, „Paro” → a diagramra
    t.setText(t.s!.text + ' Tizenhat három kettő három.', 0)
    t.routeTail('Tizenhat három kettő három.', false)
    expect(t.s!.perioAsk).toEqual(['Tizenhat három kettő három.'])
    t.answerPerioAsk(0, true)
    expect(t.s!.perioAsk).toEqual([]); expect(pe.state.teeth[16]!.pd.slice(0, 3)).toEqual([3, 2, 3])
    t.cancel(); pe.discard()
    // kikapcsolt parodontális funkció (Beállítások): a szóbeli jelzésre sem vált, minden a kezelési diktálásba kerül
    L.data.db.settings.perioEnabled = false
    t.startNew('q8'); t.setText('Most a paro. Tizenhat bukkális: három kettő három.', 0)
    const off = t.routeTail('Most a paro. Tizenhat bukkális: három kettő három.', false)!
    expect(off.entered).toBe(false); expect(pe.active).toBe(false); expect(pe.text).toBe('')
    expect(t.s!.text).toContain('Tizenhat bukkális')
    t.cancel(); L.data.db.settings.perioEnabled = true
  })

  it('felület: a „Státuszfelvétel” / „Paro-státusz” kisebb, másodlagos gomb; jelvény; kérdés-sor; a fogtérképen vázlat', () => {
    const k = src('../app/pages/kezeles.vue')
    expect(k).toMatch(/class="btn sm ghost" data-test="statusz-gomb"/)
    expect(k).toMatch(/class="btn sm ghost" data-test="paro-gomb"/)
    ;['data-test="rogzites-jelveny"', 'data-test="paro-kerdes"', ':draft="tx.statusSketch"', 'data-test="statusz-tobbi"'].forEach(x => expect(k).toContain(x))
    expect(src('../app/components/modals/ClosingModal.vue')).toContain('data-test="zaro-statusz-jelzes"')
  })
})
