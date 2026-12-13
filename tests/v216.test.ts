// Demó v2.16 – gyorsút (gyűjtő v2.16): B-081 (a „Most a kezelés.” váltószó ne legyen szabad közlés) és B-082 (Státuszfelvétel tétel és a Mai feladat sáv)
// Tesztadat: az élő ellenőrzés diktálása (teszt ág, demó v2.15, Nagy Péter, dec. 15-i „Státuszfelvétel + tömés” időpont).
// @ts-expect-error – a Node típusdefiníciói nincsenek telepítve (a tesztek Node-ban futnak)
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import * as vue from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { classifySentence, dropViewCmds, isViewCmd, routeDictation } from '../app/utils/v212c'
import { contentFilter } from '../app/utils/v26'
import { preprocess } from '../app/utils/dict/pipeline'
import { defaultItems, defaultTypes } from '../app/utils/defaults'
import { DEFAULT_STATUS_DICT } from '../app/utils/parser'
import { LF_ROWS, lfFacts, lfSummary, lfVerdict } from '../app/utils/lfSet'
import { sumVerdict } from '../app/utils/v211c'

const src = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8')
const C = { types: defaultTypes(), items: defaultItems(), statusDict: DEFAULT_STATUS_DICT }

/** az élő ellenőrzés diktálása */
const D1 = 'Státuszfelvétel. 18-as fog hiányzik. 17-es fog tömött. 16-os fog ép. 46-os fog korona. Most a kezelés. 36-os fog, meziális okkluzális kompozit tömés.'

/* ---------- integráció ---------- */
async function load() {
  Object.assign(globalThis, { ref: vue.ref, computed: vue.computed, watch: vue.watch, reactive: vue.reactive, shallowRef: vue.shallowRef, useRuntimeConfig: () => ({ public: { dataSource: 'browser' } }), nextTick: vue.nextTick, onMounted: vue.onMounted })
  setActivePinia(createPinia())
  const { useDataStore } = await import('../app/stores/data')
  const { useTreatmentStore } = await import('../app/stores/treatment')
  const data = useDataStore(); await data.load()
  const p = data.db.patients.find(x => x.name === 'Horváth Júlia')!
  return { t: useTreatmentStore(), data, p }
}
type L = Awaited<ReturnType<typeof load>>
let apptN = 0
/** időpont a megadott (fog nélküli) tervezett kezelésekkel */
function appt(L: L, typeIds: string[]) {
  const a = { ...L.data.db.appointments.find(x => x.patientId === L.p.id) || L.data.db.appointments[0]!, id: `v216-${++apptN}-${typeIds.join('-')}`, patientId: L.p.id, typeIds, items: undefined, planned: null }
  L.data.db.appointments.push(a)
  L.t.startFromAppointment(a.id)
}
/** kezelés időpont és terv nélkül */
function noPlan(L: L) {
  L.data.db.suggestions = L.data.db.suggestions.filter(g => g.patientId !== L.p.id)
  L.t.startNew(L.p.id)
}
/** egy diktálás: a szöveg a diktált szöveghez fűződik, a diktálás vége (feldolgozás + szétosztás) */
function dictate(L: L, text: string) {
  const { t } = L
  const cur = t.s!.text.trim()
  t.setText((cur ? cur.replace(/([^.!?])$/, '$1.') + ' ' : '') + text, 0)
  t.applyParse()
  t.routeTail(text, false)
  t.applyParse()
}

describe('B-081: a nézetváltó szavak csak a nézetet váltják – nem szabad közlés, nem kerülnek a páciens-változatba és az AI-hívásba', () => {
  it('felismerés: a nézetváltó / szerkezeti mondatok és rokon alakjaik', () => {
    for (const s of ['Most a kezelés.', 'Kezelés következik.', 'És most a kezelés.', 'Státuszfelvétel.', 'Státusz.', 'Most a státusz.', 'Paro-státusz.', 'Parodontális státusz.', 'Most a paro.', 'Státusz vége.', 'Státuszfelvétel vége.', 'Státuszfelvétel kész.', 'Paro kész.', 'Vissza a kezeléshez.']) expect(isViewCmd(s), s).toBe(true)
    // tartalmas mondat nem váltószó
    for (const s of ['36-os fog, meziális okkluzális kompozit tömés.', 'Parodontális státusz: tizenhat bukkális három kettő három.', 'A kezelést jól tűrte.', 'A páciens a kezelés után panaszmentes.', '18-as fog hiányzik.']) expect(isViewCmd(s), s).toBe(false)
    // a „Státusz vége.” a kezelési nézetbe vált, a „Paro-státusz.” (kötőjellel) a parodontális módba
    expect(classifySentence('Státusz vége.', C, false, { status: true })).toBe('treatIn')
    expect(classifySentence('Paro-státusz.', C)).toBe('perioIn')
    const r = routeDictation('Státuszfelvétel. 18-as fog hiányzik. Státusz vége. 36-os fog, okkluzális kompozit tömés.', C, {})
    expect(r.segs.map(s => s.kind)).toEqual(['statusIn', 'status', 'treatIn', 'treat'])
  })
  it('tartalmi szűrő: a váltószó a szövegben marad (a nézetet váltja), de nem Megjegyzés-jelölt, nem szabad közlés', () => {
    const cf = contentFilter(D1)
    expect(cf.commands).toEqual(['Státuszfelvétel.', 'Most a kezelés.'])
    expect(cf.kept).toContain('Most a kezelés.')
    expect(cf.doubtful).toEqual([])
    expect(cf.free).toEqual([])
    expect(preprocess(D1).commands).toEqual(['Státuszfelvétel.', 'Most a kezelés.'])
    expect(dropViewCmds(D1)).toBe('18-as fog hiányzik. 17-es fog tömött. 16-os fog ép. 46-os fog korona. 36-os fog, meziális okkluzális kompozit tömés.')
  })
  it('az élő eset (időpont: Státuszfelvétel + tömés): nincs Megjegyzés-jelölt / „nem feldolgozott diktálás” sor, a páciens-változat és az AI-hívás szabad szövege üres', async () => {
    const L = await load(); const { t } = L
    appt(L, ['statuszfelvetel', 'tomes'])
    dictate(L, D1)
    expect(t.freeStmts).toEqual([])
    expect(t.freeLines).toEqual([])
    expect(t.layFree).toEqual([])
    expect(t.summaryLines.filter(l => l.section === 'Megjegyzés')).toEqual([])
    expect(t.summaryLines.some(l => /kezel[eé]s\.?$/i.test(l.text) && /most/i.test(l.text))).toBe(false)
    // az AI-hívásba (szakmai összefoglaló) sem kerül
    expect(t.proSrc.dictated).not.toMatch(/Most a kezelés|Státuszfelvétel\./)
    expect(t.proSrc.dictated).toContain('36-os fog, meziális okkluzális kompozit tömés.')
    expect(t.sumNeedsAi).toBe(false)
    // a fejlesztői részletekben látszik, hogy váltószóként lett kiszűrve
    expect(t.sumDiag.valtoszokentKiszurve).toEqual(['Státuszfelvétel.', 'Most a kezelés.'])
    expect(t.pipe.commands).toEqual(['Státuszfelvétel.', 'Most a kezelés.'])
    // a nézetváltás működik: a kezelés tétel lett, a státusz fogállapot
    expect(t.doneItems.filter(i => i.typeId === 'tomes').map(i => [i.tooth, i.surfaces.join('')])).toEqual([[36, 'MO']])
    expect(Object.fromEntries(t.statusChanges.map(c => [c.tooth, c.to]))).toMatchObject({ 16: ['ep'], 17: ['tomott'], 18: ['hianyzik'], 46: ['korona'] })
  })
  it('a szöveges szimulátor összefoglalója (azonos lánc): Megjegyzés sor nincs; LF-051 a lefedettségi listában ✓', () => {
    const sum = lfSummary(D1, C)
    expect(sum.filter(l => l.section === 'Megjegyzés')).toEqual([])
    const r = LF_ROWS.find(x => x.id === 'LF-051')!
    expect(r.text).toBe(D1)
    expect(r.round).toBe('v2.16 (B-081)')
    expect(lfVerdict(r.facts, lfFacts(r.text, C)).verdict).toBe('✓')
    expect(sumVerdict(r.sum!, sum).verdict).toBe('✓')
  })
  it('felület: a fejlesztői nézet (Feldolgozási lánc) mutatja a váltószóként kiszűrt mondatokat', () => {
    expect(src('../app/components/dev/DevDiag.vue')).toContain('Váltószóként kiszűrve')
  })
})
