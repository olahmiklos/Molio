// Demó v2.27a – gyűjtő v2.27 1. pont (mérce: fog nélküli kezelés, díjlista-változat, okbontás) és 2. pont (biztonsági háló). Kitalált adatok.
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as vue from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { doneWanted, opOk, silentCause, typeOk, type Score } from '../scripts/merce/score'
import { examCases } from '../scripts/merce/uj-vizsga'
import { build } from '../scripts/merce/gen'
import { CORR_RE, NEG_RE, PERIO_RE, netLineText, safetyNet } from '../app/utils/v227'
import { RELEASE_SHORT, VERSION_LINE, VERSION_BADGE } from '../app/utils/meta'

const VAR: Record<string, string> = { ss05_3: 'ss05', ss05_2: 'ss05' }
const sc = (fix: boolean): Score => ({ fix, base: id => VAR[id] || id, isVariant: id => id in VAR })
const op = (tooth: number | null, type: string, next = false) => ({ k: 'op' as const, tooth, type, said: type, ...(next ? { next: true } : {}) })

describe('v2.27 1. pont – a mérce javítása', () => {
  it('1.: fog nélküli elvárt kezelés – a generált készleten fog nélkül helyes, a régin (kérdést vár) nem; a régi számolás sem', () => {
    const done = [{ tooth: null, type: 'opg' }]
    expect(opOk(sc(true), { toothless: 'helyes' }, op(null, 'opg'), done, [])).toBe(true)
    expect(opOk(sc(true), {}, op(null, 'opg'), done, [])).toBe(false)
    expect(opOk(sc(true), { toothless: 'kerdes' }, op(null, 'opg'), done, [])).toBe(false)
    expect(opOk(sc(false), { toothless: 'helyes' }, op(null, 'opg'), done, [])).toBe(false)
    // a fogon lévő tétel nem pótolja a fog nélküli elvárást
    expect(opOk(sc(true), { toothless: 'helyes' }, op(null, 'opg'), [{ tooth: 36, type: 'opg' }], [])).toBe(false)
  })
  it('2.: díjlista-változat – változat-elvárásnál a pontos változat; alaptípus-elvárásnál bármely változata', () => {
    expect(typeOk(sc(true), 'ss05_3', 'ss05_3')).toBe(true)
    expect(typeOk(sc(true), 'ss05', 'ss05_3')).toBe(false)
    expect(typeOk(sc(true), 'ss05_2', 'ss05_3')).toBe(false)
    expect(typeOk(sc(true), 'ss05_3', 'ss05')).toBe(true)
    expect(typeOk(sc(false), 'ss05_3', 'ss05_3')).toBe(false) // a régi számolás hibája
    expect(opOk(sc(true), {}, op(38, 'ss05_3'), [{ tooth: 38, type: 'ss05_3' }], [])).toBe(true)
    expect(doneWanted(sc(true), [op(38, 'ss05_3')], { tooth: 38, type: 'ss05_3' })).toBe(true)
    expect(doneWanted(sc(true), [op(38, 'ss05_3')], { tooth: 38, type: 'huzas' })).toBe(false)
  })
  it('3.: a szótlan veszteség oka', () => {
    expect(silentCause(sc(true), op(37, 'tomes'), [], [])).toBe('kezelés nem lett tétel')
    expect(silentCause(sc(true), op(37, 'tomes'), [{ tooth: 46, type: 'tomes' }], [])).toBe('jó kezelés más fogon')
    expect(silentCause(sc(true), op(37, 'tomes'), [{ tooth: 37, type: 'gyoker' }], [])).toBe('jó fogon más kezelés')
    expect(silentCause(sc(true), op(37, 'tomes'), [], [{ tooth: 37, type: 'tomes' }])).toBe('elvégzett ↔ javaslat csere')
    expect(silentCause(sc(true), op(37, 'tomes', true), [{ tooth: 37, type: 'tomes' }], [])).toBe('elvégzett ↔ javaslat csere')
    expect(silentCause(sc(true), { k: 'mat', item: 'caoh', said: 'Calxyl' }, [], [])).toBe('anyag nem lett')
  })
  it('a készlet jelöli a szabályt: a generált (új vizsga) készlet „helyes”, a régi kézi készletek kérdést várnak', () => {
    const uj = examCases()
    expect(uj.length).toBe(240)
    expect(uj.every(c => c.toothless === 'helyes')).toBe(true)
    expect(uj.some(c => c.want.some(w => w.k === 'op' && w.tooth === null))).toBe(true)
    expect(build('fejl', 20).every(c => c.toothless === undefined)).toBe(true)
  })
})

describe('v2.27 2. pont – biztonsági háló (tiszta függvény)', () => {
  const T: Record<string, number[]> = { harminchetes: [37], harminchatos: [36], '36': [36], '37': [37], '46': [46], '18': [18], '24': [24], tizenkettes: [12], tizenegyes: [11] }
  const teethOf = (c: string) => [...new Set(Object.entries(T).filter(([k]) => new RegExp(`(?<![0-9a-z])${k}`, 'i').test(c)).flatMap(([, v]) => v))]
  const run = (text: string, covered: number[] = [], o: { noItem?: boolean; mats?: string[]; kinds?: Record<number, string> } = {}) =>
    safetyNet(text.split(/(?<=\.)\s+/).map((t, k) => ({ text: t, kind: o.kinds?.[k] || 'treat', to: o.kinds?.[k] === 'perio' ? 'perio' : 'treat' })), { teethOf, matsOf: c => (o.mats || []).filter(m => c.toLowerCase().includes(m)), covered: n => covered.includes(n), noItem: !!o.noItem, mats: true }).map(netLineText)
  it('1.: a kimondott fogszám, amiből semmi nem lett, „Nem értettem” sor a kimondott szöveggel és a foggal', () => {
    expect(run('A 36-os fog, betömtük. A 37-es okkluzális tömés.', [37])).toEqual(['36. fog: „A 36-os fog, betömtük.”'])
    expect(run('A 36-os fog, betömtük. A 37-es okkluzális tömés.', [36, 37])).toEqual([])
  })
  it('3.: nem jelez a javító „nem” előtti rész, a tagadott tétel, a paro-szakasz és a státusz-mondat', () => {
    const c = run('Harminchetes... nem, bocs, harminchatos, foghúzás.', [])
    expect(c).toHaveLength(1); expect(c[0]).toMatch(/^36\. fog: „/)
    expect(run('Tizenkettes, bocsánat, tizenegyes, üvegionomer tömés.', [11])).toEqual([])
    expect(run('A 36-ost ma nem tömtük be.', [])).toEqual([])
    expect(run('Tasakmérés. 46 bukkális: 4 3 4.', [], { kinds: { 0: 'perioIn', 1: 'perio' } })).toEqual([])
    expect(run('Jobb alsó hatos 46 bukkális: három kettő három.', [])).toEqual([])
    expect(run('18 hiányzik.', [], { kinds: { 0: 'status' } })).toEqual([])
    expect(CORR_RE.test('ja nem')).toBe(true); expect(CORR_RE.test('nem bocs')).toBe(true); expect(NEG_RE.test('nem tomtuk be')).toBe(true); expect(NEG_RE.test('nem, bocs')).toBe(false)
    expect(PERIO_RE.test('16: harom ketto harom')).toBe(true); expect(PERIO_RE.test('a 36-os fog betomve')).toBe(false)
  })
  it('2.: anyag kezelés nélkül – csak ha a diktálásban nincs tétel, amelyhez tartozhat', () => {
    expect(run('Calxyl betét.', [], { noItem: true, mats: ['calxyl'] })).toEqual(['Anyag tétel nélkül: „Calxyl betét.”'])
    expect(run('Calxyl betét.', [], { noItem: false, mats: ['calxyl'] })).toEqual([])
  })
})

async function load() {
  vi.resetModules()
  Object.assign(globalThis, { ref: vue.ref, computed: vue.computed, watch: vue.watch, reactive: vue.reactive, shallowRef: vue.shallowRef, useRuntimeConfig: () => ({ public: { dataSource: 'browser' } }), nextTick: vue.nextTick })
  setActivePinia(createPinia())
  const { useDataStore } = await import('../app/stores/data')
  const { useTreatmentStore } = await import('../app/stores/treatment')
  const data = useDataStore(); await data.load()
  data.db.patients.push({ ...data.db.patients[2]!, id: 'p227a', name: 'Próba Páciens', birth: '1985-01-01', healthWarning: '' })
  const t = useTreatmentStore()
  const dictate = (text: string) => { t.startNew('p227a'); t.setText(text, 0); t.applyParse(); return { net: [...t.netLines], nu: [...t.askBlock.notUnderstood], items: t.doneItems.map(i => `${i.tooth}:${i.typeId}`).sort() } }
  return { t, dictate }
}
afterEach(() => { vi.unstubAllGlobals(); delete (globalThis as { __molioNetMats?: boolean }).__molioNetMats })

describe('v2.27 2. pont – a kezelési store-ban (kérdésblokk „Nem értettem” sorai)', () => {
  it('a 37-es fogból (felülírva) és a 36-osból semmi nem lett → csak a javítás utáni 36 jelez; semmi nem kerül be magától', async () => {
    const { dictate } = await load()
    const r = dictate('Harminchetes... nem, bocs, harminchatos, foghúzás.')
    if (!r.items.includes('36:huzas')) {
      expect(r.net.some(l => l.startsWith('36. fog: „'))).toBe(true)
      expect(r.nu.some(l => l.startsWith('36. fog: „'))).toBe(true)
    }
    expect(r.net.some(l => l.startsWith('37'))).toBe(false)
  })
  it('a teljesen értelmezett diktálás nem kap háló-sort; a diagnózis, a fog nélküli helyhez kötött tétel (fogkő) és a paro-mérés sem', async () => {
    const { dictate } = await load()
    expect(dictate('A 36-os okkluzális kompozit tömés. A 46-os gyökérkezelés.').net).toEqual([])
    expect(dictate('Negyvenhatos fog, pulpitisz.').net).toEqual([])
    expect(dictate('A 46-oson lévő fogkövet eltávolítottuk, majd polírozás.').net).toEqual([])
    expect(dictate('Elsőnek tizenhat: három kettő három, négy három három.').net).toEqual([])
    expect(dictate('Tizennyolc, huszonnyolc hiányzik, a harminchat tömött.').net).toEqual([])
    expect(dictate('A 36-ost ma nem tömtük be.').net).toEqual([])
  })
  it('a háló sora a „Nem értettem” sorok elején, és a benne foglalt nem értett rész nem ismétlődik', async () => {
    const { dictate } = await load()
    const r = dictate('Jobb felső egyes fog, fraktúrás.')
    expect(r.net).toEqual(['11. fog: „Jobb felső egyes fog, fraktúrás.”'])
    expect(r.nu[0]).toBe(r.net[0])
    expect(r.nu.filter(l => l.includes('Jobb felső egyes'))).toHaveLength(1)
    expect(r.items).toEqual([])
  })
  it('2. alpont: anyag kezelés nélkül jelez; a mérce kapcsolója kikapcsolja', async () => {
    // v2.30b (A változat): ha a kezelésnek pontosan egy illő tétele van (kalcium-hidroxid → ideiglenes gyógyszeres gyökértömés), az anyag oda kerül „következtetve” – tétel nélkül a sor marad
    const a = await load()
    expect(a.dictate('Savazó gél, bond, Gradia Flow.').net.some(l => l.startsWith('Anyag tétel nélkül'))).toBe(true)
    ;(globalThis as { __molioNetMats?: boolean }).__molioNetMats = false
    const b = await load()
    expect(b.dictate('Savazó gél, bond, Gradia Flow.').net).toEqual([])
  })
})

describe('v2.27a verziójelzés', () => {
  it('Demó v2.28 – a specifikáció v2.28 alapján készült, a build dátumával', () => {
    expect(RELEASE_SHORT).toBe('v2.30b')
    expect(VERSION_LINE).toBe('Demó v2.30b – a v2.30 módosítási gyűjtő alapján készült')
    expect(VERSION_BADGE).toMatch(/^Demó v2\.30b · gyűjtő 2\.30 · \d{4}-\d{2}-\d{2}$/)
  })
})
