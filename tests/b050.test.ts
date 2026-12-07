// B-050 – gyorsút, regressziós teszt: szóval mondott érvénytelen fogszám jelzése; az érvénytelen fogszámú mondat tétele nem kerül másik fogra,
// fog nélküli, jelölt tétel fogválasztó kérdéssel, és elfogadás előtt anyagot nem von le.
import { beforeAll, describe, expect, it } from 'vitest'
import * as vue from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { defaultItems, defaultTypes } from '../app/utils/defaults'
import { analyzeItems, invalidTeeth, tokenize } from '../app/utils/parser'
import { lifeCheck } from '../app/utils/v211'

type Store = Awaited<ReturnType<typeof load>>['t']
async function load() {
  Object.assign(globalThis, { ref: vue.ref, computed: vue.computed, watch: vue.watch, reactive: vue.reactive, shallowRef: vue.shallowRef, useRuntimeConfig: () => ({ public: { dataSource: 'browser' } }), nextTick: vue.nextTick, onMounted: vue.onMounted })
  setActivePinia(createPinia())
  const { useDataStore } = await import('../app/stores/data')
  const { useTreatmentStore } = await import('../app/stores/treatment')
  const data = useDataStore()
  await data.load()
  data.db.patients.push({ id: 'pA', name: 'Szabó Eszter', birth: '1980-01-01', taj: '', phone: '', email: '', address: '', healthWarning: '', internalNote: '', needsBuffer: false, dentition: 'permanent' as const, dentitionHistory: [], statuses: [], created: '2026-01-01', remind: 'none' as never, doctorId: data.db.doctors[0]!.id })
  return { t: useTreatmentStore(), data }
}
const st = { items: defaultItems(), types: defaultTypes() }
const life = (text: string) => lifeCheck({ text, items: st.items, types: st.types, done: [], surfaces: {}, qty: {}, status: {}, age: 40, ageLimit: 14 }).filter(n => n.kind === 'fogszam').map(n => n.tooth)
const pairs = (t: Store) => t.items.map(i => `${i.tooth ?? '–'}:${i.typeId}`).sort()
const run = (t: Store, text: string) => { t.dropDraft('pA', null); t.startNew('pA'); t.setText(text, 0); t.applyParse() }

describe('B-050: érvénytelen fogszám – felismerés', () => {
  it('szóval mondott érvénytelen fogszám is jelzés (tizenkilenc, huszonkilenc, ötvenkilenc); számjeggyel továbbra is', () => {
    expect(life('fog tizenkilenc, kompozit tomes.')).toEqual([19])
    expect(life('fog huszonkilenc, kompozit tomes.')).toEqual([29])
    expect(life('otvenkilences fog, kompozit tomes.')).toEqual([59])
    expect(life('fog 29, amalgam tomes.')).toEqual([29])
    expect(life('19-es fogon tomes.')).toEqual([19])
  })
  it('érvényes fogszám, kerek tízes és mennyiség nem jelzés', () => {
    expect(life('fog harminchat, kompozit tomes. hid tizennegytol tizenhatig.')).toEqual([])
    expect(life('polirpaszta husz adag. harom hatos ampulla. ket het mulva kontroll.')).toEqual([])
    expect(invalidTeeth(tokenize('munkahossz huszonkilenc mm'))).toEqual([])
  })
  it('az értelmező: a tétel fog nélküli, jelölt (nem a később / korábban említett fogra)', () => {
    expect(analyzeItems('fog tizenkilenc, kompozit tomes. hid tizennegytol tizenhatig.', st).done).toEqual([{ tooth: null, typeId: 'tomes', invalid: 19 }, { tooth: 14, typeId: 'hid', range: [14, 15, 16] }])
    expect(analyzeItems('fog 11, kompozit tomes. fog 29, amalgam tomes.', st).done).toEqual([{ tooth: 11, typeId: 'tomes' }, { tooth: null, typeId: 'tomes', invalid: 29 }])
  })
})

describe('B-050: a kezelés tételei (a hibanapló példamondatai)', () => {
  let t: Store
  beforeAll(async () => { t = (await load()).t })
  it('a teljes diktálás: 11 tömés, 14–16 híd, fog nélküli jelölt tömés – nincs 16-os tömés; a „három hatos injekció” és a mennyiség-jelzés marad', () => {
    run(t, 'Fog tizenkilenc, kompozit tömés. Fog tizenegy, okkluzális kompozit tömés. Híd tizennégytől tizenhatig. Három hatos injekció. Polírpaszta húsz adag. Két hét múlva kontroll.')
    expect(pairs(t)).toEqual(['11:tomes', '14:hid', '–:tomes'])
    expect(t.lifeOpen.find(n => n.key === 'life:fog:19')).toMatchObject({ kind: 'fogszam', ask: 'tooth' })
    expect(t.lifeOpen.some(n => n.key === 'life:menny:polir')).toBe(true)
    // a jelölt tétel csomagja elfogadás előtt nem vonódik le: csak a 11-es tömés kompozitja
    expect(t.rows.find(r => r.id === 'komp')?.qty).toBe(1)
    expect(t.rows.find(r => r.id === 'amp')?.qty).toBe(3)
    expect(t.items.find(i => i.typeId === 'hid')!.note).toMatch(/14–16/)
    t.cancel()
  })
  it('„Fog tizenkilenc, kompozit tömés. Híd tizennégytől tizenhatig.” – a tömés nem kerül a 14 / 16-ra', () => {
    run(t, 'Fog tizenkilenc, kompozit tömés. Híd tizennégytől tizenhatig.')
    expect(pairs(t)).toEqual(['14:hid', '–:tomes'])
    expect(t.rows.some(r => r.id === 'komp' && r.checked)).toBe(false)
    t.cancel()
  })
  it('„Fog 29, amalgám tömés.” egy másik foggal együtt: jelzés és fog nélküli tétel, nem 14-es tömés', () => {
    run(t, 'Fog 29, amalgám tömés. Híd tizennégytől tizenhatig.')
    expect(pairs(t)).toEqual(['14:hid', '–:tomes'])
    expect(t.lifeOpen.some(n => n.key === 'life:fog:29' && n.ask === 'tooth')).toBe(true)
    t.cancel()
  })
  it('„Fog 11, kompozit tömés. Fog 29, amalgám tömés.” – a 29-es mondat nem olvad a 11-esbe', () => {
    run(t, 'Fog 11, kompozit tömés. Fog 29, amalgám tömés.')
    expect(pairs(t)).toEqual(['11:tomes', '–:tomes'])
    t.cancel()
  })
  it('fogválasztás után a tétel a választott fogra kerül, a jelzés elfogadott, az anyag levonható', () => {
    run(t, 'Fog huszonkilenc, kompozit tömés.')
    expect(pairs(t)).toEqual(['–:tomes'])
    expect(t.rows.some(r => r.id === 'komp' && r.checked)).toBe(false)
    t.answerLoose(29, 28)
    expect(pairs(t)).toEqual(['28:tomes'])
    expect(t.lifeOpen.some(n => n.kind === 'fogszam')).toBe(false)
    expect(t.rows.find(r => r.id === 'komp')?.qty).toBe(1)
    t.cancel()
  })
  it('„Rendben” (elfogadás fog nélkül): a tétel fog nélkül marad, az anyaga elfogadás után levonható', () => {
    run(t, 'Fog tizenkilenc, kompozit tömés.')
    t.acceptLife('life:fog:19', 'ok')
    expect(pairs(t)).toEqual(['–:tomes'])
    expect(t.rows.find(r => r.id === 'komp')?.qty).toBe(1)
    t.cancel()
  })
  it('érvényes fogszámú, fog nélküli mondat működése nem változik („Fog 36. Kompozit tömés.”)', () => {
    run(t, 'Fog harminchat. Kompozit tömés.')
    expect(pairs(t)).toEqual(['36:tomes'])
    t.cancel()
  })
})
