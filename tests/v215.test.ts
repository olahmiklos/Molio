// Demó v2.15 – gyűjtő v2.15 hibajavító pontjai: 1. (B-076), 2. (B-077), 3. (B-078), 4. (B-079), 5. (B-080) és a verziójelzés
// Tesztadat: a gyűjtő élő ellenőrzésének diktálásai (teszt ág, demó v2.14, Nagy Péter, dec. 15-i Státuszfelvétel + tömés időpont, fog nélkül tervezett tömés).
// @ts-expect-error – a Node típusdefiníciói nincsenek telepítve (a tesztek Node-ban futnak)
import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as vue from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { classifySentence, recBadge, routeDictation, splitStatus } from '../app/utils/v212c'
import { viewAfter, viewBadge } from '../app/utils/v214b'
import { checkLaySurfaces, fillPlan, fixLaySurfaces, isRequest, laySurfaceTerms, planAskText, politeRequests, surfaceGloss } from '../app/utils/v215'
import { toSecondPerson } from '../app/utils/v214'
import { layCheck } from '../app/utils/v210'
import { checkProSummary } from '../app/utils/v213c'
import { defaultItems, defaultTypes } from '../app/utils/defaults'
import { DEFAULT_STATUS_DICT } from '../app/utils/parser'
import { LF_ROWS, lfFacts, lfVerdict } from '../app/utils/lfSet'
import { PRO_SURF_NAMES, PRO_SYSTEM, PRO_TERMS, SUM_SYSTEM } from '../worker/index'

const src = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8')
const C = { types: defaultTypes(), items: defaultItems(), statusDict: DEFAULT_STATUS_DICT }

/** az élő ellenőrzés diktálása (1. pont) */
const D1 = 'Státuszfelvétel. 18-as fog hiányzik. 17-es fog tömött. 16-os fog ép. 46-os fog korona. Most a kezelés. 36-os fog, meziális okkluzális kompozit tömés.'
/** a súgó példája + kezelési mondat (2. pont) */
const D2 = '18-as hiányzik, 16-os korona, a többi ép. 36-os fog, meziális okkluzális kompozit tömés.'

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
/** időpont a megadott (fog nélküli) tervezett kezelésekkel */
let apptN = 0
function appt(L: L, typeIds: string[]) {
  const a = { ...L.data.db.appointments.find(x => x.patientId === L.p.id) || L.data.db.appointments[0]!, id: `v215-${++apptN}-${typeIds.join('-')}`, patientId: L.p.id, typeIds, items: undefined, planned: null }
  L.data.db.appointments.push(a)
  L.t.startFromAppointment(a.id)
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
const rows = (L: L) => L.t.items.map(i => [i.tooth, i.typeId, i.surfaces.join(''), i.state, i.fee])

describe('1. pont (B-076): a „<fogszám>-as fog <állapot>” státusz-mondat fogállapot, nem kezelési tétel', () => {
  it('besorolás: státusz-nézetben / státuszfelvétel után a „korona” fogállapot – a „fog” szó megléte nem számít', () => {
    for (const s of ['46-os fog korona.', '46-os korona.', '46-os fog implantátum.', '46-os fog korona, 47-es fog hiányzik.']) expect(classifySentence(s, C, false, { status: true })).toBe('status')
    // művelet-igével / kezelésnévvel kezelés
    expect(classifySentence('46-os fog korona készült.', C, false, { status: true })).toBe('treat')
    expect(classifySentence('46-os fogon koronát rögzítettünk.', C, false, { status: true })).toBe('treat')
    expect(classifySentence('36-os fog, meziális okkluzális kompozit tömés.', C, false, { status: true })).toBe('treat')
    // kezelési nézetben a v2.12c működése marad („Tizenhat korona.” egyedül kezelés)
    expect(classifySentence('Tizenhat korona.', C)).toBe('treat')
    // a szóbeli jelzések
    expect(classifySentence('Státuszfelvétel.', C)).toBe('statusIn')
    expect(classifySentence('Most a kezelés.', C)).toBe('treatIn')
  })
  it('a teljes diktálás mondatonként: státusz-jelzés → fogállapotok → kezelés-jelzés → kezelés', () => {
    const r = routeDictation(D1, C, {})
    expect(r.segs.map(s => s.kind)).toEqual(['statusIn', 'status', 'status', 'status', 'status', 'treatIn', 'treat'])
    const sp = splitStatus('allapotfelmeres. 18-as fog hianyzik. 46-os fog korona. most a kezeles. 36-os fog, okkluzalis kompozit tomes.'.replace('allapotfelmeres', 'statuszfelvetel'), C)
    expect(sp.status).toEqual(['18-as fog hianyzik.', '46-os fog korona.'])
    expect(sp.cmds).toEqual(['statusIn', 'treatIn'])
    expect(sp.treat).toBe('36-os fog, okkluzalis kompozit tomes.')
  })
  it('az élő eset (időpont: Státuszfelvétel + fog nélküli tömés): a státusz rögzül, koronaelőkészítés és „Állapotfelmérés, kontroll” nincs, a korona nem kerül át a 36-ra', async () => {
    const L = await load(); const { t } = L
    appt(L, ['statuszfelvetel', 'tomes'])
    expect(t.s!.view).toBe('status')
    dictate(L, D1)
    const ch = Object.fromEntries(t.statusChanges.map(c => [c.tooth, c.to]))
    expect(ch).toMatchObject({ 16: ['ep'], 17: ['tomott'], 18: ['hianyzik'], 46: ['korona'] })
    expect(t.items.some(i => i.typeId === 'korona')).toBe(false)
    expect(t.items.some(i => i.typeId === 'kontroll')).toBe(false)
    expect(t.doneItems.filter(i => i.typeId === 'tomes').map(i => [i.tooth, i.surfaces.join('')])).toEqual([[36, 'MO']])
    // a státuszfelvétel a rögzített státusszal elvégzett; a díj: státuszfelvétel + egy (kétfelszínes) tömés
    expect(t.recordedKinds).toEqual(['status', 'treat'])
    t.autoConfirmVisit()
    expect(t.itemTotal).toBe(12000 + 43000)
  })
  it('terv nélkül a kimondott „Státuszfelvétel” Státuszfelvétel tétel (v2.18, B-089 – korábban „Állapotfelmérés, kontroll”); a státusz-mondatok fogállapotok', async () => {
    const L = await load(); const { t, p, data } = L
    data.db.suggestions = data.db.suggestions.filter(g => g.patientId !== p.id)
    t.startNew(p.id)
    dictate(L, D1)
    expect(t.items.map(i => i.typeId).sort()).toEqual(['statuszfelvetel', 'tomes'])
    expect(t.statusChanges.find(c => c.tooth === 46)?.to).toEqual(['korona'])
  })
  it('lefedettségi lista: LF-050 (a labor szöveges sora) ✓', () => {
    const r = LF_ROWS.find(x => x.id === 'LF-050')!
    expect(r.round).toBe('v2.15 (1. pont)')
    expect(lfVerdict(r.facts, lfFacts(r.text, C)).verdict).toBe('✓')
  })
})

describe('2. pont (B-077): a jelvény az utolsó felismert mondat fajtáját követi', () => {
  it('tiszta függvények: státusz → kezelés → státusz; a kezelési mondat jelvénye „Kezelés”', () => {
    const seq = ['18-as hiányzik, 16-os korona, a többi ép.', '36-os fog, meziális okkluzális kompozit tömés.', '17-es fog tömött.']
    let v: 'status' | 'treat' | 'perio' = 'status'
    const seen = seq.map(s => { v = viewAfter(routeDictation(s, C, { status: v === 'status' }).segs, false, v); return viewBadge(v) })
    expect(seen).toEqual(['🦷 Státusz', 'Kezelés', '🦷 Státusz'])
    expect(recBadge('treat', null)).toBe('Kezelés')
    expect(recBadge('statusIn', null)).toBe('🦷 Státusz')
  })
  it('státusz-nézettel nyíló kezelés: a jelvény minden lépésben helyes (egy diktálásban és külön diktálásokban is)', async () => {
    const L = await load(); const { t } = L
    appt(L, ['statuszfelvetel', 'tomes'])
    expect(viewBadge(t.s!.view!)).toBe('🦷 Státusz')
    dictate(L, D2)
    expect(viewBadge(t.s!.view!)).toBe('Kezelés')
    dictate(L, '17-es fog tömött.')
    expect(viewBadge(t.s!.view!)).toBe('🦷 Státusz')
    dictate(L, '37-es fog, okkluzális kompozit tömés.')
    expect(viewBadge(t.s!.view!)).toBe('Kezelés')
  })
  it('a nézet a szöveg más úton (gépelés, javítás) történő változásakor is követi az utolsó felismert mondatot', async () => {
    const L = await load(); const { t } = L
    appt(L, ['statuszfelvetel'])
    t.setText('18-as hiányzik. 36-os fog, okkluzális kompozit tömés.', 0); t.applyParse()
    expect(t.s!.view).toBe('treat')
    // a kézi nézetváltást a változatlan szöveg újrafeldolgozása nem írja felül
    t.setView('status'); t.applyParse()
    expect(t.s!.view).toBe('status')
  })
  it('felület: a felvétel közbeni jelvény is a nézet szerinti besorolással', () => {
    expect(src('../app/pages/kezeles.vue')).toMatch(/classifySentence\(last, \{[^}]*\}, false, \{ status: s\.value\.view === 'status' \}\)/)
  })
})

describe('3. pont (B-078): fog nélkül tervezett tömés + diktált tömés – egy tétel, a diktált foggal', () => {
  it('fillPlan: egy jelölt → kitöltés; több jelölt → kérdés; válasz után a többi új tétel', () => {
    const plan = [{ tooth: null, typeId: 'tomes', surfaces: [] }]
    expect(fillPlan(plan, [{ tooth: 36, typeId: 'tomes' }]).plan).toEqual([{ tooth: 36, typeId: 'tomes', surfaces: [] }])
    const two = fillPlan(plan, [{ tooth: 36, typeId: 'tomes' }, { tooth: 37, typeId: 'tomes' }])
    expect(two.plan[0]!.tooth).toBeNull()
    expect(two.asks).toEqual([{ key: '0:tomes', typeId: 'tomes', cands: [36, 37] }])
    expect(planAskText(two.asks[0]!, 'tömés')).toBe('A tervezett tömés a 36-os fog?')
    expect(fillPlan(plan, [{ tooth: 36, typeId: 'tomes' }, { tooth: 37, typeId: 'tomes' }], { ans: { '0:tomes': 37 } }).plan[0]!.tooth).toBe(37)
    // más művelet / már foggal tervezett fog nem jelölt
    expect(fillPlan([...plan, { tooth: 36, typeId: 'tomes', surfaces: [] }], [{ tooth: 36, typeId: 'tomes' }]).plan[0]!.tooth).toBeNull()
    expect(fillPlan(plan, [{ tooth: 36, typeId: 'gyoker' }]).plan[0]!.tooth).toBeNull()
  })
  it('az élő eset: egy „36 MO Esztétikus (kompozit) tömés” tétel, a felszín szerinti díjjal (43 000 Ft; v2.19a díjlista) – nincs dupla díj', async () => {
    const L = await load(); const { t } = L
    appt(L, ['statuszfelvetel', 'tomes'])
    dictate(L, D1)
    expect(t.items.filter(i => i.typeId === 'tomes').map(i => [i.tooth, i.surfaces.join(''), i.origin, i.state, i.fee])).toEqual([[36, 'MO', 'planned', 'done', 43000]])
    const c = t.closing()!
    // a Lezárás ablak: egy „36 MO tömés” sor (nem „36 MO tömés, státuszfelvétel, tömés”); a díjban a tömés egyszer (43 000 Ft; v2.19a díjlista)
    // v2.16 (B-082): a kimondott „Státuszfelvétel” a tervezett státuszfelvételt azonnal elvégzetté teszi (korábban csak a mentés előtti ellenőrzés tette) – a díjban egyszer (12 000 Ft)
    expect(c.rows.find(r => r.kind === 'chart')!.text).toBe('36 MO tömés, státuszfelvétel')
    expect(c.rows.find(r => r.kind === 'status')!.text).toBe('Státusz: 4 fog')
    expect(t.itemTotal).toBe(12000 + 43000)
  })
  it('csak tömés tervezve, a diktálás egy fogat mond: a tervezett tétel töltődik ki', async () => {
    const L = await load(); const { t } = L
    appt(L, ['tomes'])
    dictate(L, '36-os fog, meziális okkluzális kompozit tömés.')
    expect(rows(L)).toEqual([[36, 'tomes', 'MO', 'done', 43000]])
    expect(t.itemTotal).toBe(43000)
    expect(t.planAsks).toEqual([])
  })
  it('két tömés elhangzik, egy tervezett: kérdés („A tervezett … a 36-os fog?”); válaszig a terv tervezett, a válasz után a másik „kezelés közben hozzáadva”', async () => {
    const L = await load(); const { t } = L
    appt(L, ['tomes'])
    dictate(L, '36-os fog, okkluzális kompozit tömés. 37-es fog, okkluzális kompozit tömés.')
    expect(t.planAsks).toHaveLength(1)
    expect(t.planAsks[0]!.text).toBe('A tervezett esztétikus tömés a 36-os fog?')
    expect(t.items.find(i => i.origin === 'planned')).toMatchObject({ tooth: null, state: 'planned' })
    expect(t.doneItems.map(i => i.tooth)).toEqual([36, 37])
    t.answerPlanAsk(t.planAsks[0]!.key, 37)
    expect(t.planAsks).toEqual([])
    expect(rows(L)).toEqual([[36, 'tomes', 'O', 'done', 39500], [37, 'tomes', 'O', 'done', 39500]])
    expect(t.items.map(i => i.origin)).toEqual(['added', 'planned'])
    expect(t.itemTotal).toBe(79000)
  })
  it('a fog nélküli diktálás („a tömés kész”) továbbra is megerősíti a tervezett tételt', async () => {
    const L = await load(); const { t } = L
    appt(L, ['tomes'])
    dictate(L, 'A tömés elkészült.')
    expect(t.items.filter(i => i.typeId === 'tomes').map(i => [i.tooth, i.state])).toEqual([[null, 'done']])
  })
  it('felület: egy koppintásos kérdés a tételek fölött', () => {
    const k = src('../app/pages/kezeles.vue')
    expect(k).not.toContain('data-test="terv-fog-kerdes"') // v2.25 5. pont 1a.: a kérdésblokkban
    expect(src('../app/stores/treatment.ts')).toContain('run: c => answerPlanAsk(a.key, Number(c))')
  })
})

describe('4. pont (B-079): páciensnek küldött változat – „Kérjük,” csak kérés / tanács elé', () => {
  it('a gyűjtő esete: „Megjegyzés: A fogszín A2-es.” nem kap „Kérjük”-et; a hibás alak természetesen átfogalmazva', () => {
    expect(toSecondPerson('Megjegyzés: A fogszín A2-es.')).toBe('Megjegyzés: A fogszín A2-es.')
    expect(layCheck('Kérjük, a fogszín A2-es.').text).toBe('A tömés színe: A2.')
    expect(politeRequests('Megjegyzés: Kérjük, a fogszín A2-es.')).toBe('Megjegyzés: A tömés színe: A2.')
  })
  it('tanács (kérés) – a „Kérjük” marad / bekerül; tájékoztatás (kijelentő) – nem', () => {
    expect(toSecondPerson('A beteg két óráig ne egyen.')).toBe('Kérjük, két óráig ne egyen.')
    expect(layCheck('Kérjük, öblítse ki a száját langyos vízzel.').text).toBe('Kérjük, öblítse ki a száját langyos vízzel.')
    expect(layCheck('Kérjük, fájdalom esetén jelentkezzen.').text).toBe('Kérjük, fájdalom esetén jelentkezzen.')
    expect(layCheck('Kérjük, a kezelés kockázatairól tájékoztattuk.').text).toBe('A kezelés kockázatairól tájékoztattuk.')
    expect(layCheck('Kérjük, a kezelés jól sikerült.').text).toBe('A kezelés jól sikerült.')
    expect(toSecondPerson('A beteg jól tűrte a kezelést.')).toBe('Jól tűrte a kezelést.')
    expect(isRequest('két óráig ne egyen.')).toBe(true)
    expect(isRequest('a fogszín A2-es.')).toBe(false)
    // idempotens
    const once = toSecondPerson('Kérjük, a fogszín A2-es. A beteg két óráig ne egyen.')
    expect(once).toBe('A tömés színe: A2. Kérjük, két óráig ne egyen.')
    expect(toSecondPerson(once)).toBe(once)
  })
  it('a kiküldött e-mail (patientInfoDraft) megjegyzése kijelentő marad, a tanácsa kérő', async () => {
    await load()
    const { patientInfoDraft } = await import('../app/utils/office')
    const { useDataStore } = await import('../app/stores/data')
    const db = useDataStore().db
    const rec = { patientId: db.patients[0]!.id, doctorId: db.doctors[0]!.id, date: '2026-12-15', typeIds: ['tomes'], teeth: [36] }
    const txt = patientInfoDraft(db, rec, { advice: ['A beteg két óráig ne egyen.'], notes: ['Kérjük, a fogszín A2-es.'] })
    expect(txt).toContain('• Kérjük, két óráig ne egyen.')
    expect(txt).toContain('Megjegyzés a kezelésről: A tömés színe: A2.')
    expect(txt).not.toMatch(/Kérjük, a fogszín/)
  })
  it('a Worker laikus utasítása: „Kérjük” csak kérés / tanács elé', () => {
    expect(SUM_SYSTEM).toMatch(/a „Kérjük,” csak kérés, tanács, teendő elé kerüljön/)
    expect(SUM_SYSTEM).toMatch(/A tömés színe: A2\./)
  })
})

describe('5. pont (B-080): szakmai összefoglaló – a felszín csak hivatalos alakban', () => {
  // a v2.14 3. pont diktálása (a gyűjtő mikrofonos diktálása) és a tételek
  const DICT = '36-os fog. Meziális okkluzális kompozit tömés. A2-es fogszín. Egy ampulla injekció. A beteg két óráig ne egyen.'
  const SRC = { dictated: DICT, facts: ['Elvégzett kezelés: 36-os fog – Esztétikus (kompozit) tömés (MO).', 'Felszín (hivatalos alak): 36-os fog – meziális-okkluzális (MO)'], teeth: [36], surfaces: { 36: ['M', 'O'] as ('M' | 'O')[] } }
  const AI_BAD = 'A beteg a 36-os fog közép és harapó felszínén (meziális-okkluzális) kompozit tömést kapott, A2 fogszínnel. Az érzéstelenítés 1 ampullával történt. A beteg két óráig ne egyen.'
  it('az ellenőrző szabály jelez: „közép és harapó felszínén” a meziális / okkluzális mellett', () => {
    const c = checkProSummary(AI_BAD, SRC)
    expect(c.ok).toBe(false)
    expect(c.layTerms).toEqual(['közép és harapó felszínén'])
    expect(c.flags.join(' ')).toMatch(/nem hivatalos felszínnév: „közép és harapó felszínén” – hivatalos alak: meziális-okkluzális \(MO\) \(kódtábla: meziális = a fogív közepe felé néző, okkluzális = rágófelszín\)/)
  })
  it('csere a tételből vett hivatalos alakra, a rag megmarad, a zárójeles magyarázat nem ismétlődik', () => {
    const f = fixLaySurfaces(AI_BAD, SRC.surfaces)
    expect(f.text).toContain('a 36-os fog meziális-okkluzális (MO) felszínén kompozit tömést kapott')
    expect(f.fixes).toEqual([{ from: 'közép és harapó felszínén (meziális-okkluzális)', to: 'meziális-okkluzális (MO) felszínén' }])
    expect(checkProSummary(f.text, SRC).flags).toEqual([])
  })
  it('a hivatalos alak és a kódtábla helyes neve nem jelez; a köznyelvi szavak sem', () => {
    expect(checkLaySurfaces('A 36-os fogon meziális-okkluzális (MO) kompozit tömés készült.', SRC.surfaces).flags).toEqual([])
    expect(checkLaySurfaces('A 36-os fog rágófelszínén kompozit tömés készült.', SRC.surfaces).flags).toEqual([])
    expect(laySurfaceTerms('A kezelés első alkalommal, a beteg oldalán állva történt.')).toEqual([])
    expect(checkLaySurfaces('A 36-os fog elülső oldalán tömés.', SRC.surfaces).terms).toEqual(['elülső oldalán'])
    expect(surfaceGloss(36, ['M', 'O'])).toBe('meziális = a fogív közepe felé néző, okkluzális = rágófelszín')
  })
  it('a Worker-utasítás kimondja: saját felszínnév nem, csak a kódtábla szerinti helyes név', () => {
    expect(PRO_TERMS).toContain(PRO_SURF_NAMES)
    expect(PRO_SYSTEM).toContain(PRO_SURF_NAMES)
    expect(PRO_SURF_NAMES).toMatch(/NE „közép és harapó felszínén”/)
    expect(PRO_SURF_NAMES).toMatch(/meziális = a fogív közepe felé néző/)
  })
  it('integráció: az AI szövegében a laikus felszínnév cserélődik (a csere látszik); a bemenetben betegazonosító nincs', async () => {
    const L = await load(); const { t, p } = L
    const calls: { url: string; body: string }[] = []
    vi.stubGlobal('navigator', { onLine: true })
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: { body?: string }) => {
      calls.push({ url, body: String(init?.body || '') })
      if (url === '/api/osszefoglalo/szakmai') return new Response(JSON.stringify({ ok: true, model: '@cf/meta/llama', text: AI_BAD }), { status: 200 })
      return new Response(JSON.stringify({ ok: false, error: 'nincs' }), { status: 502 })
    }))
    t.startNew(p.id); t.setText(DICT, 0); t.applyParse(); t.rows.forEach(r => t.confirmRow(r.id))
    await t.runProSum(true)
    expect(t.s!.pro!.text).toContain('36-os fog meziális-okkluzális (MO) felszínén')
    expect(t.s!.pro!.fixes).toEqual(expect.arrayContaining([{ from: 'közép és harapó felszínén (meziális-okkluzális)', to: 'meziális-okkluzális (MO) felszínén' }]))
    expect(t.proCheck!.layTerms).toEqual([])
    const body = calls.find(c => c.url === '/api/osszefoglalo/szakmai')!.body
    expect(body).not.toContain(p.name)
    if (p.taj) expect(body).not.toContain(p.taj)
  })
})
afterEach(() => { vi.unstubAllGlobals() })

describe('verziójelzés (v2.15)', () => {
  it('Demó v2.18 – a v2.18 módosítási gyűjtő alapján készült (v2.18-tól); egy verzióforrás (meta.ts); a v2.15 Névjegy-sor megmarad', async () => {
    const m = await import('../app/utils/meta')
    expect(m.RELEASE_SHORT).toBe('v2.26b')
    expect(m.VERSION_LINE).toBe('Demó v2.26b – a v2.26 módosítási gyűjtő alapján készült')
    expect(m.APP_VERSION).toBe('2.26.1')
    const n = src('../app/pages/nevjegy.vue')
    expect(n).toMatch(/<b>Új a v2\.15 módosítási gyűjtőben:<\/b> hibajavítások/)
    expect(n.indexOf('Új a v2.15')).toBeGreaterThan(n.indexOf('Új a v2.14'))
  })
})
