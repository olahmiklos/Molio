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

describe('B-082: Státuszfelvétel tétel csak előzetes kiválasztással vagy kimondott „Státuszfelvétel”-lel; a Mai feladat sáv a tétel állapotát követi', () => {
  const marks = (L: L) => L.t.planMarksNow.map(m => [m.typeId, m.state, m.rec ?? null])
  const doneN = (L: L) => `${L.t.planMarksNow.filter(m => m.state === 'done').length}/${L.t.planMarksNow.length}`
  it('1. tervezett Státuszfelvétel + kimondott „Státuszfelvétel.” + kezelés: a tervezett tétel elvégezve, nincs második státusz-tétel, sáv ✓, 2/2 kész', async () => {
    const L = await load(); const { t } = L
    appt(L, ['statuszfelvetel', 'tomes'])
    dictate(L, D1)
    const st = t.items.filter(i => i.typeId === 'statuszfelvetel' || i.typeId === 'kontroll')
    expect(st.map(i => [i.typeId, i.origin, i.state])).toEqual([['statuszfelvetel', 'planned', 'done']])
    expect(t.items.filter(i => i.typeId === 'tomes').map(i => [i.tooth, i.surfaces.join(''), i.state])).toEqual([[36, 'MO', 'done']])
    expect(marks(L)).toEqual([['statuszfelvetel', 'done', null], ['tomes', 'done', null]])
    expect(doneN(L)).toBe('2/2')
    expect(t.pendingPlan).toEqual([])
    expect(t.itemTotal).toBe(12000 + 32000)
    // ha a státusz-vázlat minden sorát elvetik, a kimondott szóval elvégzett tétel a tételek között marad
    t.statusChanges.map(c => c.tooth).forEach(n => t.setStatusChange(n, null))
    expect(t.statusChanges).toEqual([])
    expect(marks(L)).toEqual([['statuszfelvetel', 'done', null], ['tomes', 'done', null]])
  })
  it('2. tervezett Státuszfelvétel + fogállapotok kulcsszó nélkül: a tétel „megerősítésre vár”, a sáv „fogállapot rögzítve”; elvetéskor vissza „még nincs rögzítve”', async () => {
    const L = await load(); const { t } = L
    appt(L, ['statuszfelvetel'])
    dictate(L, '18-as fog hiányzik. 46-os fog korona.')
    expect(t.items.map(i => [i.typeId, i.state])).toEqual([['statuszfelvetel', 'planned']])
    expect(t.pendingPlan.map(i => i.typeId)).toEqual(['statuszfelvetel'])
    expect(marks(L)).toEqual([['statuszfelvetel', 'missing', 2]])
    // a mentés előtti ellenőrzés sem teszi magától elvégzetté – kérdés (megerősítés)
    expect(t.precheck()).toMatchObject({ ask: expect.anything() })
    expect(t.items.map(i => [i.typeId, i.state])).toEqual([['statuszfelvetel', 'planned']])
    expect(t.items.some(i => i.typeId === 'kontroll')).toBe(false)
    // egy koppintással megerősíthető; a „kész” számláló a tétel állapotát követi
    t.setItemState('0:statuszfelvetel', 'done')
    expect(marks(L)).toEqual([['statuszfelvetel', 'done', null]])
    t.setItemState('0:statuszfelvetel', 'planned')
    // a státusz-vázlat minden sorának elvetése: vissza „még nincs rögzítve”
    t.statusChanges.map(c => c.tooth).forEach(n => t.setStatusChange(n, null))
    expect(marks(L)).toEqual([['statuszfelvetel', 'missing', null]])
  })
  it('3. tervezés nélküli kezelés + pár fog állapota: nincs Állapotfelmérés tétel és díj, a 16-os állapota rögzül, a tömés tétel létrejön, státusz-feladat nincs', async () => {
    const L = await load(); const { t } = L
    noPlan(L)
    dictate(L, '16-os fog korona. 36-os fog, meziális okkluzális kompozit tömés.')
    expect(t.items.map(i => [i.tooth, i.typeId, i.surfaces.join(''), i.state])).toEqual([[36, 'tomes', 'MO', 'done']])
    expect(t.statusChanges.find(c => c.tooth === 16)?.to).toEqual(['korona'])
    expect(t.planMarksNow).toEqual([])
    expect(t.itemTotal).toBe(32000)
    // a „16-os fog korona” puszta kijelentés kezelési nézetben is fogállapot; a „fog” szó nélküli „Tizenhat korona.” kezelés marad (v2.12c)
    expect(classifySentence('16-os fog korona.', C)).toBe('status')
    expect(classifySentence('16-os fog implantátum.', C)).toBe('status')
    expect(classifySentence('Tizenhat korona.', C)).toBe('treat')
    expect(classifySentence('16-os fog korona készült.', C)).toBe('treat')
    expect(classifySentence('16-os fogon koronát rögzítettünk.', C)).toBe('treat')
  })
  it('4. tervezés nélkül, kimondott „Státuszfelvétel.”: „Állapotfelmérés, kontroll” tétel (a v2.15 szerinti működés marad)', async () => {
    const L = await load(); const { t } = L
    noPlan(L)
    dictate(L, 'Státuszfelvétel. 18-as fog hiányzik.')
    expect(t.items.map(i => [i.typeId, i.state])).toEqual([['kontroll', 'done']])
    expect(L.data.db.types.find(x => x.id === 'kontroll')!.name).toBe('Állapotfelmérés, kontroll')
    expect(t.statusChanges.find(c => c.tooth === 18)?.to).toEqual(['hianyzik'])
    expect(t.planMarksNow).toEqual([])
  })
  it('felület: a Mai feladat sáv rövid jelzése („fogállapot rögzítve – N fog, megerősítésre vár”)', () => {
    const tb = src('../app/components/TaskBar.vue')
    expect(tb).toContain('fogállapot rögzítve – {{ m.rec }} fog, megerősítésre vár')
    expect(tb).toContain('{{ doneN }}/{{ marks.length }} kész')
  })
})

describe('verziójelzés: demó v2.16', () => {
  it('Demó v2.16 – a v2.16 módosítási gyűjtő alapján készült; Névjegy v2.16 sor; a v2.15 sor változatlan', async () => {
    const m = await import('../app/utils/meta')
    expect(m.APP_VERSION).toBe('2.16.0')
    expect(m.RELEASE_SHORT).toBe('v2.16')
    expect(m.COLLECTOR).toBe('v2.16')
    expect(m.VERSION_LINE).toBe('Demó v2.16 – a v2.16 módosítási gyűjtő alapján készült')
    expect(JSON.parse(src('../package.json')).version).toBe('2.16.0')
    const nv = src('../app/pages/nevjegy.vue')
    expect(nv).toContain('<b>Új a v2.16 módosítási gyűjtőben:</b>')
    expect(nv).toContain('<b>Új a v2.15 módosítási gyűjtőben:</b> hibajavítások – a státusz-diktálás')
  })
})
