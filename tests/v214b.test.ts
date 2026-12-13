// Demó v2.14 (2/2) – gyűjtő v2.14 3. (B-071), 4. (B-072), 6. (B-074), 7. (B-075) és 8. pont
// Tesztadat a 3–4. ponthoz: a gyűjtő mikrofonos diktálása (teszt ág, demó v2.13, 2026-12-13) és az AI akkori szakmai összefoglalója.
// @ts-expect-error – a Node típusdefiníciói nincsenek telepítve (a tesztek Node-ban futnak)
import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as vue from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { approvalLog, approvalText, checkProSummary, markSentences } from '../app/utils/v213c'
import { approvalUnits, checkSurfaces, fixSurfaceTerms, nextPlanType, proSignature, startView, surfaceFacts, surfaceOfficial, surfaceTerms, typeVisitKind, viewAfter, visitLabel, visitLine, visitMismatch } from '../app/utils/v214b'
import { PRO_NO_NEW, PRO_SYSTEM, PRO_TERMS } from '../worker/index'
import { defaultItems, defaultTypes } from '../app/utils/defaults'
import { DEFAULT_STATUS_DICT } from '../app/utils/parser'
import { routeDictation } from '../app/utils/v212c'
import { closingPick } from '../app/utils/v212'
import { LF_ROWS } from '../app/utils/lfSet'

const src = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8')

/** a gyűjtő mikrofonos diktálása (Whisper: „Mezió okkluzális”) */
const DICT = '36-os fog. Mezió okkluzális kompozit tömés. A2-es fogszín. Egy ampulla injekció. A beteg két óráig ne egyen.'
/** az AI akkori szakmai összefoglalója (elírt felszín + nem diktált jelentkezés / lelet) */
const AI_BAD = 'A beteg a 36-os fogjával kapcsolatban jelentkezett, melynek lelete alapján meio-okkluzális kompozit tömést kapott. A beavatkozás során 1 ampulla Artikain érzéstelenítést alkalmaztunk. A beteg két óráig ne egyen.'
const SRC = { dictated: DICT, facts: ['Elvégzett kezelés: 36-es fog – Esztétikus (kompozit) tömés (MO).', 'Felszín (hivatalos alak): 36-es fog – meziális-okkluzális (MO)'], teeth: [36], surfaces: { 36: ['M', 'O'] as ('M' | 'O')[] } }

describe('3. pont (B-071): a felszín a tételből, hivatalos alakban; az ellenőrző szabály a felszínt is összeveti', () => {
  it('hivatalos alak: „meziális-okkluzális (MO)”; frontfogon metszőél, a nyelvi oldal az állcsont szerint', () => {
    expect(surfaceOfficial(36, ['O', 'M'])).toBe('meziális-okkluzális (MO)')
    expect(surfaceOfficial(11, ['M', 'O'])).toBe('meziális-incizális (MI)')
    expect(surfaceOfficial(16, ['L'])).toBe('palatinális (L)')
    expect(surfaceOfficial(46, ['D', 'L'])).toBe('disztális-lingvális (DL)')
    expect(surfaceFacts({ 36: ['M', 'O'] })).toEqual(['Felszín (hivatalos alak): 36-es fog – meziális-okkluzális (MO)'])
  })
  it('az elírt „meio-okkluzális” ismeretlen szakkifejezés → jelzés; a helyes alakok és a köznyelvi „-ális” szavak nem jeleznek', () => {
    const c = checkSurfaces(AI_BAD, SRC.surfaces)
    expect(c.bad).toEqual(['meio-okkluzális'])
    expect(c.flags[0]).toMatch(/ismeretlen \/ elírt szakkifejezés: „meio-okkluzális” \(a tétel szerint: meziális-okkluzális \(MO\)\)/)
    expect(checkSurfaces('A 36-os fogon meziális-okkluzális (MO) kompozit tömés készült.', SRC.surfaces).flags).toEqual([])
    expect(checkSurfaces('A 36-os fogon mezio-okkluzális tömés készült, normális lefolyás, apikális elváltozás nélkül.', SRC.surfaces).flags).toEqual([])
    expect(surfaceTerms('meziálsi tömés').map(t => t.bad)).toEqual([true])
  })
  it('a tételtől eltérő vagy kimaradt felszín is jelez', () => {
    expect(checkSurfaces('A 36-os fogon disztális tömés készült.', SRC.surfaces).flags.join(' ')).toMatch(/nem szereplő felszín: D/)
    expect(checkSurfaces('A 36-os fogon kompozit tömés készült.', SRC.surfaces).missing).toEqual([36])
  })
  it('checkProSummary a gyűjtő diktálásával: a felszín-eltérés „⚠ Eltérés” jelzést ad', () => {
    const c = checkProSummary(AI_BAD, SRC)
    expect(c.ok).toBe(false)
    expect(c.badTerms).toEqual(['meio-okkluzális'])
  })
  it('csere a tételből vett helyes alakra (az azonos kód nem ismétlődik)', () => {
    const f = fixSurfaceTerms(AI_BAD, SRC.surfaces)
    expect(f.text).toContain('meziális-okkluzális (MO) kompozit tömést')
    expect(f.text).not.toMatch(/meio/)
    expect(f.fixes).toEqual([{ from: 'meio-okkluzális', to: 'meziális-okkluzális (MO)' }])
    expect(fixSurfaceTerms('A 36-os fogon meio-okkluzális (MO) tömés.', SRC.surfaces).text).toBe('A 36-os fogon meziális-okkluzális (MO) tömés.')
    // több fognál a felismert felszín szerinti tétel
    expect(fixSurfaceTerms('A 37-es fogon disztállis tömés.', { 36: ['M', 'O'], 37: ['D'] }).text).toBe('A 37-es fogon disztális (D) tömés.')
  })
  it('a Worker-utasítás: a felszín a tényekből, hivatalos alakban', () => {
    expect(PRO_SYSTEM).toContain(PRO_TERMS)
    expect(PRO_TERMS).toMatch(/meziális-okkluzális \(MO\)/)
    expect(PRO_TERMS).toMatch(/Felszín \(hivatalos alak\)/)
  })
})

describe('4. pont (B-072): nem diktált tartalom (jelentkezés oka, panasz, lelet)', () => {
  it('a gyűjtő esete: „jelentkezett … lelete alapján” → új klinikai tartalom jelzés', () => {
    const c = checkProSummary(AI_BAD, SRC)
    expect(c.newTerms).toEqual(expect.arrayContaining(['jelentkezés oka', 'lelet']))
    expect(c.flags.join(' ')).toMatch(/új klinikai tartalom \(jelentkezés oka\) – a diktálásban és a tételekben nem szerepel/)
  })
  it('ha a diktálásban / a tételekben szerepel (panasz, lelet), nem jelez', () => {
    const s2 = { ...SRC, dictated: DICT + ' Panasz: hidegre érzékeny.', facts: [...SRC.facts, 'Lelet / státusz: 36: szuvas.'] }
    expect(checkProSummary('A beteg panasza hidegre érzékenység volt. A lelet: 36 szuvas. A 36-os fogon meziális-okkluzális (MO) kompozit tömés készült, 1 ampulla érzéstelenítéssel.', s2).newTerms).toEqual([])
  })
  it('a helyes összefoglaló a gyűjtő diktálásával rendben', () => {
    expect(checkProSummary('A 36-os fogon meziális-okkluzális (MO) kompozit tömés készült, A2 fogszínnel, 1 ampulla érzéstelenítésben. A beteg két óráig ne egyen.', SRC)).toMatchObject({ ok: true, flags: [] })
  })
  it('a Worker-utasítás kifejezetten tiltja a nem diktált elemeket', () => {
    expect(PRO_SYSTEM).toContain(PRO_NO_NEW)
    expect(PRO_NO_NEW).toMatch(/Panaszt, a jelentkezés okát, leletet, diagnózist vagy prognózist CSAK akkor/)
    expect(PRO_NO_NEW).toMatch(/jelentkezett/)
  })
})

describe('7. pont (B-075): a lenyomat és a jóváhagyási napló egységei', () => {
  it('a lenyomat csak a diktálásból, a tételekből és az anyagokból – a sorrend és a szóközök nem számítanak', () => {
    const a = proSignature({ dictated: 'Fog 36  tömés.', items: [{ tooth: 36, typeId: 'tomes', surfaces: ['O', 'M'] }], mats: [{ item: 'komp', qty: 2 }, { item: 'amp', qty: 1 }] })
    const b = proSignature({ dictated: 'Fog 36 tömés.', items: [{ tooth: 36, typeId: 'tomes', surfaces: ['M', 'O'] }], mats: [{ item: 'amp', qty: 1 }, { item: 'komp', qty: 2 }] })
    expect(a).toBe(b)
    expect(proSignature({ dictated: 'Fog 36 tömés.', items: [{ tooth: 37, typeId: 'tomes' }] })).not.toBe(b)
  })
  it('darabszám egyértelmű egységekkel: AI-mondat (szakmai összefoglaló) és AI-javaslat sor (tételes összefoglaló)', () => {
    const ai = 'Első mondat. Második mondat. Harmadik mondat.'
    const l = approvalLog('Dr. Oláh', [{ id: 'pro', kind: 'pro', ai, final: ai }, { id: 'free:1', kind: 'line', ai: 'Tanács.', final: 'Tanács.' }, { id: 'dev:x', kind: 'line', ai: 'Eltérés.', final: 'Eltérés.' }], new Date('2026-12-13T10:00:00Z'))
    expect(approvalUnits(l.items)).toBe('3 AI-mondat, 2 AI-javaslat sor, változtatás nélkül')
    expect(approvalText(l)).toMatch(/3 AI-mondat, 2 AI-javaslat sor, változtatás nélkül$/)
    const e = approvalLog('Dr. Oláh', [{ id: 'pro', kind: 'pro', ai, final: 'Első mondat. Átírt mondat. Harmadik mondat.' }])
    expect(approvalUnits(e.items)).toBe('3 AI-mondat (ebből 1 átírva / törölve)')
    // a karton ✦-jelöléseinek száma a változatlan AI-mondatokkal egyezik
    expect(markSentences(ai, ai).filter(x => x.ai)).toHaveLength(3)
  })
})

describe('8. pont: a vizit fajtája – tiszta függvények', () => {
  const types = defaultTypes()
  it('a „Státuszfelvétel” és a „Parodontális státusz” időpont-típus; a többi kezelés', () => {
    expect(typeVisitKind(types.find(t => t.id === 'statuszfelvetel'))).toBe('status')
    expect(typeVisitKind(types.find(t => t.id === 'parostatusz'))).toBe('perio')
    expect(typeVisitKind(types.find(t => t.id === 'tomes'))).toBe('treat')
    expect(typeVisitKind(types.find(t => t.id === 'kontroll'))).toBe('treat')
    expect(types.find(t => t.id === 'statuszfelvetel')!.kw).toEqual([])
  })
  it('kiinduló nézet a tervezett sorrendben első tételből; Paro csak bekapcsolt funkcióval; terv nélkül kezelés', () => {
    expect(startView(['statuszfelvetel', 'tomes'], types, true)).toBe('status')
    expect(startView(['tomes', 'statuszfelvetel'], types, true)).toBe('treat')
    expect(startView(['parostatusz'], types, true)).toBe('perio')
    expect(startView(['parostatusz'], types, false)).toBe('treat')
    expect(startView([], types, true)).toBe('treat')
  })
  it('nézetváltás a diktálásból (a v2.12c 11. pont értelmezőjével), mondatonként', () => {
    const c = { types, items: defaultItems(), statusDict: DEFAULT_STATUS_DICT }
    const v = (t: string, prev: 'treat' | 'status' | 'perio' = 'treat', perio = false) => { const r = routeDictation(t, c, { perio }); return viewAfter(r.segs, r.endPerio, prev) }
    expect(v('Tizennyolc hiányzik, tizenhat korona, a többi ép.')).toBe('status')
    expect(v('Tizennyolc hiányzik. Fog harminchat, okkluzális tömés.', 'status')).toBe('treat')
    expect(v('Most a paro. Tizenhat bukkális: három kettő három.')).toBe('perio')
    expect(v('Tizenhat bukkális: három kettő három. Paro kész.', 'treat')).toBe('treat')
    expect(v('Köszönöm.', 'status')).toBe('status')
  })
  it('„Ez a vizit: Státuszfelvétel + Kezelés”; eltérés a tervezettől', () => {
    expect(visitLine(['status', 'treat'])).toBe('Ez a vizit: Státuszfelvétel + Kezelés')
    expect(visitLabel(['status', 'perio'])).toBe('Státuszfelvétel + Paro-státusz')
    expect(visitMismatch(['status'], ['status', 'treat'])!.text).toMatch(/eltér a tervezettől \(Státuszfelvétel\): nem tervezett: Kezelés/)
    expect(visitMismatch(['status'], ['treat'])!.notDone).toEqual(['status'])
    expect(visitMismatch(['status', 'treat'], ['treat', 'status'])).toBeNull()
    expect(visitMismatch([], ['treat'])).toBeNull()
  })
  it('a kezelési terv következő tétele (időpont nélkül)', () => {
    expect(nextPlanType([{ patientId: 'p', typeId: 'tomes', status: 'new', due: '2027-02-01' }, { patientId: 'p', typeId: 'statuszfelvetel', status: 'new', due: '2027-01-05' }, { patientId: 'p', typeId: 'huzas', status: 'done', due: '2026-01-01' }], 'p')).toBe('statuszfelvetel')
    expect(nextPlanType([], 'p')).toBeNull()
  })
  it('6. alpont – mérés: a lefedettségi listában az új sorok (LF-046–049)', () => {
    const rows = LF_ROWS.filter(r => r.round === 'v2.14 (8. pont)')
    expect(rows.map(r => r.id)).toEqual(['LF-046', 'LF-047', 'LF-048', 'LF-049'])
    expect(rows.map(r => r.cat)).toEqual(['Vizit fajtája (időpontból)', 'Vizit fajtája (időpontból)', 'Vizit fajtája (időpont nélkül)', 'Vizit fajtája (eltérés a tervezettől)'])
  })
  it('felület: kicsi, másodlagos gombok csak a kézi rögzítéshez; nézet-jelvény; a záró összesítő vizit-sora javítható; a karton fajtája', () => {
    const k = src('../app/pages/kezeles.vue')
    expect(k).toMatch(/class="btn sm ghost" data-test="statusz-gomb" title="Kézi státuszrögzítés – diktáláshoz nem kell megnyomni/)
    expect(k).toContain('data-test="nezet-jelveny"')
    expect(k).toContain('data-test="statusz-nezet"')
    const m = src('../app/components/modals/ClosingModal.vue')
    expect(m).toContain('data-test="zaro-vizit-javit"')
    expect(m).toContain('data-test="zaro-vizit-elteres"')
    expect(src('../app/pages/paciensek/[id].vue')).toContain('data-test="karton-vizit-fajta"')
  })
})

/* ---------- integráció (a Worker mockolva) ---------- */
async function load() {
  Object.assign(globalThis, { ref: vue.ref, computed: vue.computed, watch: vue.watch, reactive: vue.reactive, shallowRef: vue.shallowRef, useRuntimeConfig: () => ({ public: { dataSource: 'browser' } }), nextTick: vue.nextTick, onMounted: vue.onMounted })
  setActivePinia(createPinia())
  const { useDataStore } = await import('../app/stores/data')
  const { useTreatmentStore } = await import('../app/stores/treatment')
  const { usePerioStore } = await import('../app/stores/perio')
  const data = useDataStore(); await data.load()
  const p = data.db.patients.find(x => x.name === 'Horváth Júlia')!
  return { t: useTreatmentStore(), data, p, pe: usePerioStore() }
}
type L = Awaited<ReturnType<typeof load>>
function dictate(L: L, text: string) {
  const { t, p } = L
  t.startNew(p.id); t.setText(text, 0); t.applyParse()
  t.rows.forEach(r => t.confirmRow(r.id))
}
const AI_OK = 'A 36-os fogon meziális-okkluzális (MO) kompozit tömés készült, A2 fogszínnel. Az érzéstelenítés 1 ampulla Artikainnal történt. A beteg két óráig ne egyen.'
function mockAi(texts: string[]) {
  const calls: { url: string; body: string }[] = []
  let k = 0
  vi.stubGlobal('navigator', { onLine: true })
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: { body?: string }) => {
    calls.push({ url, body: String(init?.body || '') })
    if (url === '/api/osszefoglalo/szakmai') return new Response(JSON.stringify({ ok: true, model: '@cf/meta/llama', text: texts[Math.min(k++, texts.length - 1)] }), { status: 200 })
    return new Response(JSON.stringify({ ok: false, error: 'nincs' }), { status: 502 })
  }))
  return calls
}
afterEach(() => { vi.unstubAllGlobals() })

describe('3–4. pont integráció: a gyűjtő diktálásával', () => {
  it('a bemenetben a felszín hivatalos alakja; az elírt felszín a tételből javítva; a nem diktált jelentkezés / lelet jelzést kap', async () => {
    const L = await load()
    const calls = mockAi([AI_BAD])
    // a Whisper „Mezió okkluzális” alakja – az alapszótár javította „meziális okkluzális”-ra (a gyűjtő szerint); a szabályalapú értelmező 36 MO-t ad
    dictate(L, DICT.replace('Mezió okkluzális', 'Meziális okkluzális'))
    const { t } = L
    expect(t.doneItems.map(i => [i.tooth, i.typeId, i.surfaces.join('')])).toEqual([[36, 'tomes', 'MO']])
    expect(t.proSrc.facts).toContain('Felszín (hivatalos alak): 36-es fog – meziális-okkluzális (MO)')
    await t.runProSum(true)
    expect(calls.find(c => c.url === '/api/osszefoglalo/szakmai')!.body).toContain('meziális-okkluzális (MO)')
    expect(t.s!.pro!.text).toContain('meziális-okkluzális (MO) kompozit tömést')
    expect(t.s!.pro!.fixes).toEqual([{ from: 'meio-okkluzális', to: 'meziális-okkluzális (MO)' }])
    expect(t.proCheck!.ok).toBe(false)
    expect(t.proCheck!.badTerms).toEqual([])
    expect(t.proCheck!.newTerms).toEqual(expect.arrayContaining(['jelentkezés oka', 'lelet']))
  })
})

describe('7. pont integráció (B-075): Lezáráskor nincs újragenerálás; a kartonba a látott szöveg kerül', () => {
  it('a tételes összefoglaló AI-mondatainak elkészülte nem indít újragenerálást; a karton = a Lezárás ablak szövege; a darabszám helyes', async () => {
    const L = await load()
    const calls = mockAi([AI_OK, 'MÁSIK SZÖVEG. Új mondat az anyagokról.'])
    dictate(L, DICT.replace('Mezió okkluzális', 'Meziális okkluzális'))
    const { t, data } = L
    await t.runProSum()
    expect(t.s!.pro!.text).toBe(AI_OK)
    expect(t.proNeedsAi).toBe(false)
    // a tételes összefoglaló szabad közlése AI-mondatot kap (korábban ez a lenyomatot – és így a Lezáráskori újragenerálást – változtatta)
    const fid = t.freeLines[0]?.id
    expect(fid).toBeTruthy()
    t.s!.sumAi = { state: 'done', lines: {}, free: { [fid!]: { text: 'A páciensnek két óráig nem szabad ennie.' } }, sent: [fid!] }
    expect(t.proNeedsAi).toBe(false)
    const n = calls.filter(c => c.url === '/api/osszefoglalo/szakmai').length
    const c = t.closing()!
    expect(c.rows.find(r => r.kind === 'visit')!.text).toBe('Ez a vizit: Kezelés')
    await t.runProSum() // a Lezárás ablak megnyitásakor (csak ha kell)
    expect(calls.filter(x => x.url === '/api/osszefoglalo/szakmai').length).toBe(n)
    const shown = t.s!.pro!.text
    const res = t.approve(undefined, closingPick(c.rows, {})) as { recordId: string }
    const rec = data.db.records.find(r => r.id === res.recordId)!
    expect(rec.summary!.pro!.text).toBe(shown)
    expect(markSentences(rec.summary!.pro!.text, rec.summary!.pro!.ai).filter(x => x.ai)).toHaveLength(3)
    expect(approvalText(rec.summary!.approval!)).toMatch(/3 AI-mondat/)
    expect(rec.visitKinds).toEqual(['treat'])
  })
  it('ha a diktálás / a tételek azóta változtak: újra elkészül, és „frissült” jelölést kap', async () => {
    const L = await load()
    mockAi([AI_OK, 'A 36-os és 37-es fogon tömés készült.'])
    dictate(L, DICT.replace('Mezió okkluzális', 'Meziális okkluzális'))
    const { t } = L
    await t.runProSum()
    expect(t.s!.pro!.refreshed).toBeFalsy()
    t.setText(t.s!.text + ' Fog harminchét, okkluzális kompozit tömés.', 0); t.applyParse()
    expect(t.proNeedsAi).toBe(true)
    await t.runProSum()
    expect(t.s!.pro).toMatchObject({ state: 'done', refreshed: true, text: 'A 36-os és 37-es fogon tömés készült.' })
    // az orvos átírása után a jelölés lekerül
    t.setProText('A 36-os és a 37-es fogon tömés készült.')
    expect(t.s!.pro!.refreshed).toBe(false)
  })
  it('a Lezárás gomb vár, amíg az összefoglaló készül; az összefoglaló a frissülést jelzi', () => {
    expect(src('../app/components/modals/ClosingModal.vue')).toMatch(/:disabled="proRunning"/)
    expect(src('../app/components/sum/ProSummaryEdit.vue')).toContain('data-test="szakmai-frissult"')
  })
})

describe('6. pont integráció (B-074): lezárt kezelés szerkesztése – a mentett összefoglaló betöltődik, átírható, a napló frissül', () => {
  it('mentés → ✎ → az összefoglaló látszik (✦) → átírás → mentés → a karton és a napló frissül; AI-hívás csak ↻-re', async () => {
    const L = await load()
    const calls = mockAi([AI_BAD, 'Újraírt szöveg a 36-os fogról.'])
    dictate(L, DICT.replace('Mezió okkluzális', 'Meziális okkluzális'))
    const { t, data } = L
    await t.runProSum(true)
    const c = t.closing()!
    const res = t.approve(undefined, closingPick(c.rows, {})) as { recordId: string }
    const rec = () => data.db.records.find(r => r.id === res.recordId)!
    const savedText = rec().summary!.pro!.text
    const aiCalls = () => calls.filter(x => x.url === '/api/osszefoglalo/szakmai').length
    const n0 = aiCalls()
    // ✎
    t.editRecord(res.recordId)
    expect(t.s!.pro).toMatchObject({ state: 'done', text: savedText, saved: true })
    expect(markSentences(t.s!.pro!.text!, t.s!.pro!.ai).every(x => x.ai)).toBe(true)
    expect(t.proNeedsAi).toBe(false)
    await t.runProSum() // automatikusan nem fut
    expect(aiCalls()).toBe(n0)
    // változtatás nélküli mentés: a karton összefoglalója érintetlen
    t.approve()
    expect(rec().summary!.pro!.text).toBe(savedText)
    expect(rec().summary!.approval!.later).toBeUndefined()
    // átírás (orvosi szöveg) → mentés
    t.editRecord(res.recordId)
    const fixed = 'A 36-os fogon meziális-okkluzális (MO) kompozit tömés készült. ' + savedText.split(/(?<=\.)\s+/).slice(1).join(' ')
    t.setProText(fixed)
    t.approve()
    expect(aiCalls()).toBe(n0)
    expect(rec().summary!.pro).toMatchObject({ text: fixed, edited: true, ai: savedText })
    expect(markSentences(rec().summary!.pro!.text, rec().summary!.pro!.ai).map(x => x.ai)).toEqual([false, true, true])
    const later = rec().summary!.approval!.later!
    expect(later).toHaveLength(1)
    expect(later[0]).toMatchObject({ ai: savedText, prev: savedText, final: fixed })
    expect(later[0]!.by).toBeTruthy()
    expect(approvalText(rec().summary!.approval!)).toMatch(/utólag átírva: 1×/)
    // kifejezett ↻: csak erre fut az AI lezárt kezelésnél
    t.editRecord(res.recordId)
    await t.runProSum(true)
    expect(aiCalls()).toBe(n0 + 1)
    expect(t.s!.pro!.text).toBe('Újraírt szöveg a 36-os fogról.')
  })
  it('felület: a lezárt kezelésnél „Átír” és ↻ (csak kifejezett kérésre), a karton napló-sora', () => {
    const e = src('../app/components/sum/ProSummaryEdit.vue')
    expect(e).toContain('data-test="szakmai-atir"')
    expect(e).toContain('data-test="szakmai-ujrair"')
    expect(src('../app/components/sum/ProSummaryView.vue')).toContain('data-test="jovahagyas-utolag"')
  })
})

describe('8. pont integráció: kiinduló nézet, nézetváltás, vizit-fajta, eltérés', () => {
  const appt = (L: L, typeIds: string[]) => {
    const a = { ...L.data.db.appointments.find(x => x.patientId === L.p.id) || L.data.db.appointments[0]!, id: 'v214-' + typeIds.join('-'), patientId: L.p.id, typeIds, items: undefined, planned: null }
    L.data.db.appointments.push(a)
    return a.id
  }
  it('időpontból indított státuszfelvétel gombnyomás nélkül: státusz-nézet; a státusz-diktálás után a vizit Státuszfelvétel, a tervezett tétel egy koppintással elvégzett', async () => {
    const L = await load(); const { t } = L
    t.startFromAppointment(appt(L, ['statuszfelvetel']))
    expect(t.s!.view).toBe('status')
    expect(t.s!.mode).toBe('treat')
    t.setText('Tizennyolc és huszonnyolc hiányzik, harminchat tömött.', 0); t.applyParse()
    t.routeTail(t.s!.text, false)
    expect(t.s!.view).toBe('status')
    expect(t.recordedKinds).toEqual(['status'])
    expect(t.visitDiff).toBeNull()
    // v2.16 (B-082): a kimondott „Státuszfelvétel” nélkül a diktált fogállapot nem teszi magától elvégzetté a tervezett tételt – megerősítésre vár
    expect(t.precheck()).toMatchObject({ ask: expect.anything() })
    expect(t.doneItems).toEqual([])
    t.setItemState('0:statuszfelvetel', 'done')
    expect(t.precheck()).toBeNull()
    expect(t.doneItems.map(i => i.typeId)).toEqual(['statuszfelvetel'])
    const c = t.closing()!
    expect(c.rows.find(r => r.kind === 'visit')).toMatchObject({ text: 'Ez a vizit: Státuszfelvétel' })
    const res = t.approve(undefined, closingPick(c.rows, {})) as { recordId: string }
    expect(L.data.db.records.find(r => r.id === res.recordId)!.visitKinds).toEqual(['status'])
  })
  it('időpontból indított paró státusz gombnyomás nélkül: a parodontális diagram eleve nyitva', async () => {
    const L = await load(); const { t, pe } = L
    t.startFromAppointment(appt(L, ['parostatusz']))
    expect(t.s!.view).toBe('perio')
    expect(pe.active).toBe(true); expect(pe.patientId).toBe(L.p.id)
  })
  it('vegyes időpont: a tervezett sorrendben első tétel nézete (státuszfelvétel), a diktálás vált át kezelésre', async () => {
    const L = await load(); const { t } = L
    t.startFromAppointment(appt(L, ['statuszfelvetel', 'konzultacio']))
    expect(t.s!.view).toBe('status')
    t.setText('Tizennyolc hiányzik. Fog harminchat, okkluzális kompozit tömés.', 0); t.applyParse()
    t.routeTail(t.s!.text, false)
    expect(t.s!.view).toBe('treat')
  })
  it('időpont nélküli páciens: kezelési nézet; státusz diktálással → státusz-nézet és „Státuszfelvétel” vizit', async () => {
    const L = await load(); const { t, p, data } = L
    data.db.suggestions = data.db.suggestions.filter(g => g.patientId !== p.id)
    t.startNew(p.id)
    expect(t.s!.view).toBe('treat')
    t.setText('Tizenhat korona, a többi ép.', 0); t.applyParse()
    t.routeTail(t.s!.text, false)
    expect(t.s!.view).toBe('status')
    expect(t.visitNow).toEqual(['status'])
    expect(t.visitDiff).toBeNull()
  })
  it('a tervezett kezeléstől eltérő diktálás: nézetváltás + összesítő-jelzés; a tervezett tétel megerősítésig nem elvégzett; a fajta javítható', async () => {
    const L = await load(); const { t, data } = L
    t.startFromAppointment(appt(L, ['statuszfelvetel']))
    t.setText('Fog harminchat, okkluzális kompozit tömés.', 0); t.applyParse()
    t.routeTail(t.s!.text, false)
    t.rows.forEach(r => t.confirmRow(r.id))
    expect(t.s!.view).toBe('treat')
    expect(t.recordedKinds).toEqual(['treat'])
    expect(t.visitDiff!.text).toMatch(/a tervezett Státuszfelvétel nem rögzült – megerősítésig nem elvégzett/)
    // a tervezett státuszfelvétel nem lesz elvégzett megerősítés nélkül: a Mentés előtt kérdés
    const pre = t.precheck()
    expect(pre && 'ask' in pre).toBe(true)
    expect(t.items.find(i => i.typeId === 'statuszfelvetel')!.state).toBe('planned')
    const c = t.closing()!
    expect(c.rows.find(r => r.kind === 'visit')).toMatchObject({ text: 'Ez a vizit: Kezelés', note: expect.stringMatching(/eltér a tervezettől/) })
    // javítás a záró összesítőben
    t.setVisitKinds(['status', 'treat'])
    expect(visitLine(t.visitNow)).toBe('Ez a vizit: Státuszfelvétel + Kezelés')
    const res = t.approve('notdone', closingPick(t.closing()!.rows, {})) as { recordId: string }
    const rec = data.db.records.find(r => r.id === res.recordId)!
    expect(rec.visitKinds).toEqual(['status', 'treat'])
    expect(rec.notDone?.map(n => n.typeId)).toEqual(['statuszfelvetel'])
  })
})
