// Demó v2.18 – gyűjtő v2.18: B-088 (diktált fogállapotok – Lelet / státusz, fogtérkép, karton), B-089 (Státuszfelvétel időpont nélkül), B-090 (AI-összefoglaló automatikus újragenerálása)
// @ts-expect-error – a Node típusdefiníciói nincsenek telepítve
import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as vue from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { closingPick } from '../app/utils/v212'
import { cartonPdf } from '../app/utils/pdf'
import { pdfText } from './helpers/pdfText'

const FONTS = { regular: readFileSync(new URL('../public/fonts/raleway/Raleway-Regular.ttf', import.meta.url)), bold: readFileSync(new URL('../public/fonts/raleway/Raleway-Bold.ttf', import.meta.url)) }
const src = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8') as string

/** a gyűjtő diktálása (Nagy Péter, demó v2.17) */
const D1 = 'Státuszfelvétel. 18-as fog hiányzik. 17-es fog tömött. 16-os fog ép. 46-os fog korona. Most a kezelés. 36-os fog, meziális okkluzális kompozit tömés. 47-es fog szuvas. A2-es fogszín. A beteg két óráig ne egyen.'
/** ugyanez váltószavak nélkül */
const D2 = '18-as fog hiányzik. 17-es fog tömött. 16-os fog ép. 46-os fog korona. 36-os fog, meziális okkluzális kompozit tömés. 47-es fog szuvas. A2-es fogszín. A beteg két óráig ne egyen.'
const LELET = '16 ép, 17 tömött, 18 hiányzik, 46 korona, 47 szuvas.'

async function load(name: string) {
  Object.assign(globalThis, { ref: vue.ref, computed: vue.computed, watch: vue.watch, reactive: vue.reactive, shallowRef: vue.shallowRef, useRuntimeConfig: () => ({ public: { dataSource: 'browser' } }), nextTick: vue.nextTick, onMounted: vue.onMounted })
  setActivePinia(createPinia())
  const { useDataStore } = await import('../app/stores/data')
  const { useTreatmentStore } = await import('../app/stores/treatment')
  const { usePatientStore } = await import('../app/stores/patient')
  const data = useDataStore(); await data.load()
  const p = data.db.patients.find(x => x.name === name)!
  data.db.suggestions = data.db.suggestions.filter(g => g.patientId !== p.id)
  return { t: useTreatmentStore(), data, p, ps: usePatientStore() }
}
type L = Awaited<ReturnType<typeof load>>
let apptN = 0
function start(L: L, typeIds: string[] | null) {
  if (!typeIds) { L.t.startNew(L.p.id); return }
  const a = { ...L.data.db.appointments.find(x => x.patientId === L.p.id) || L.data.db.appointments[0]!, id: `v218-${++apptN}`, patientId: L.p.id, typeIds, items: undefined, planned: null }
  L.data.db.appointments.push(a)
  L.t.startFromAppointment(a.id)
}
function dictate(L: L, text: string) {
  const { t } = L
  t.setText(text, 0); t.applyParse(); t.routeTail(text, false); t.applyParse()
}
function save(L: L) {
  const c = L.t.closing()!
  const res = L.t.approve(undefined, closingPick(c.rows, {})) as { recordId: string }
  return L.data.db.records.find(r => r.id === res.recordId)!
}
const lelet = (L: L) => L.t.summaryLines.filter(l => l.section === 'Lelet / státusz').map(l => l.text)

describe('B-088: a diktált fogállapotok a Lelet / státusz sorba, a fogtérképre, a kartonra és a PDF-re kerülnek', () => {
  const CASES: [string, string[] | null, string][] = [
    ['időpont nélkül', null, D1],
    ['váltószó nélkül', null, D2],
    ['Státuszfelvétel + tömés időpontból', ['statuszfelvetel', 'tomes'], D1],
  ]
  for (const [label, appt, text] of CASES) {
    it(`${label}: első és ismételt diktálás (a korábbival egyező státusz) → Lelet sor az öt foggal, előzmény nélkül`, async () => {
      const L = await load('Nagy Péter')
      for (let round = 0; round < 2; round++) {
        start(L, appt)
        dictate(L, text)
        const { t } = L
        expect(lelet(L)).toEqual([LELET])
        expect(t.summaryLines.some(l => l.id.startsWith('hist:') || /\d{4}-\d{2} /.test(l.text))).toBe(false)
        // fogtérkép (vázlat)
        expect(t.statusSketch).toEqual({ 16: ['ep'], 17: ['tomott'], 18: ['hianyzik'], 46: ['korona'], 47: ['szuvas'] })
        // az AI-forrásszövegbe a Lelet sor kerül, előzmény nem
        expect(t.proSrc.facts).toContain(`Lelet / státusz: ${LELET}`)
        // a kezelés tétele megmarad
        expect(t.items.some(i => i.tooth === 36 && i.typeId === 'tomes' && i.state === 'done')).toBe(true)
        const rec = save(L)
        expect(rec.summary!.text.split('\n')).toContain(`Lelet / státusz: ${LELET}`)
        // karton (státusz) – a kezelés napjával
        const st = L.ps.latestStatus(L.p.id)!.teeth
        expect([st[16], st[17], st[18], st[46], st[47]]).toEqual([['ep'], ['tomott'], ['hianyzik'], ['korona'], ['szuvas']])
        if (round === 1) {
          const all = pdfText(await cartonPdf(L.data.db, rec.patientId, rec.date, { fonts: FONTS })).pages.flat().join(' ')
          expect(all).toContain('16 ép, 17 tömött, 18 hiányzik, 46 korona, 47')
        }
      }
    })
  }
  it('a vázlatban a korábbival egyező fogállapot „(változatlan)” jelölést kap; a „többi fog” sorból csak a változó fog kerül be', async () => {
    expect(src('../app/pages/kezeles.vue')).toContain('data-test="statusz-valtozatlan"')
    const L = await load('Kiss Anna')
    start(L, null); dictate(L, '16-os fog korona, a többi ép.'); save(L)
    start(L, null); dictate(L, '16-os fog korona, a többi ép.')
    expect(L.t.statusChanges.map(c => c.tooth)).toEqual([16])
    expect(lelet(L)).toEqual(['16 korona.'])
  })
})

describe('B-089: időpont nélkül a kimondott „Státuszfelvétel” Státuszfelvétel tételt hoz létre', () => {
  it('„Státuszfelvétel. … Most a kezelés. 36-os fog … tömés.” → Státuszfelvétel tétel + tömés, vizit: Státuszfelvétel + Kezelés', async () => {
    const L = await load('Nagy Péter')
    start(L, null)
    dictate(L, D1)
    const { t } = L
    expect(t.items.map(i => [i.tooth, i.typeId, i.state]).sort()).toEqual([[36, 'tomes', 'done'], [null, 'statuszfelvetel', 'done']].sort())
    expect(t.items.some(i => i.typeId === 'kontroll')).toBe(false)
    expect(t.items.find(i => i.typeId === 'statuszfelvetel')!.fee).toBe(12000)
    expect(t.visitNow).toEqual(['status', 'treat'])
    const c = t.closing()!
    expect(c.rows.find(r => r.kind === 'visit')!.text).toBe('Ez a vizit: Státuszfelvétel + Kezelés')
    const rec = save(L)
    expect(rec.items!.map(i => i.typeId).sort()).toEqual(['statuszfelvetel', 'tomes'])
    expect(rec.visitKinds).toEqual(['status', 'treat'])
  })
  it('rokon alakok („Most a státusz.”, „Státusz.”) is; az alapszótár nem írja át „állapotfelmérés”-re', async () => {
    const { preprocess } = await import('../app/utils/dict/pipeline')
    for (const w of ['Státuszfelvétel.', 'Státusz felvétel.', 'Most a státusz.']) {
      const pp = preprocess(`${w} 18-as fog hiányzik.`, {})
      expect(pp.text.toLowerCase()).not.toMatch(/llapotfelm/)
    }
    const L = await load('Nagy Péter')
    start(L, null); dictate(L, 'Most a státusz. 18-as fog hiányzik.')
    expect(L.t.items.map(i => i.typeId)).toEqual(['statuszfelvetel'])
  })
  it('az „Állapotfelmérés” / „kontroll” kimondására továbbra is „Állapotfelmérés, kontroll” tétel', async () => {
    const L = await load('Nagy Péter')
    start(L, null); dictate(L, 'Állapotfelmérés. 18-as fog hiányzik.')
    expect(L.t.items.map(i => i.typeId)).toEqual(['kontroll'])
    start(L, null); dictate(L, 'Kontroll.')
    expect(L.t.items.map(i => i.typeId)).toEqual(['kontroll'])
  })
  it('Státuszfelvétel-időpontból indítva változatlan (egy tétel, elvégzett)', async () => {
    const L = await load('Nagy Péter')
    start(L, ['statuszfelvetel', 'tomes'])
    dictate(L, D1)
    expect(L.t.items.filter(i => i.typeId === 'statuszfelvetel').map(i => i.state)).toEqual(['done'])
    expect(L.t.items.some(i => i.typeId === 'kontroll')).toBe(false)
  })
})

describe('B-090: az AI-összefoglaló automatikus újragenerálása a tételek / anyagok módosítása után', () => {
  const TXT = '36-os fog, meziális okkluzális kompozit tömés. A2-es fogszín.'
  const BASE = 'A 36-os fogon meziális-okkluzális (MO) kompozit tömés készült, A2 fogszínnel.'
  const ANESTH = ' A beavatkozás helyi érzéstelenítésben történt.'
  const FAKE = ' A beteg a 36-os fog rágófelszínén jelentkező panasz miatt érkezett.'
  /** a Worker utánzata: a tényekből (bejelölt anyagok) ír – érzéstelenítést csak az érzéstelenítő anyag bejelölésekor; kérésre kitalált „panasz” mondattal */
  function mockWorker(o: { fabricate?: boolean; hang?: boolean } = {}) {
    const calls: { url: string; body: string }[] = []
    vi.stubGlobal('navigator', { onLine: true })
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: { body?: string }) => {
      calls.push({ url, body: String(init?.body || '') })
      if (url === '/api/osszefoglalo/szakmai') {
        if (o.hang) return new Promise<Response>(() => { /* soha nem válaszol */ })
        const b = JSON.parse(String(init?.body || '{}')) as { facts: string[] }
        const an = /Artikain/.test(b.facts.join(' '))
        return new Response(JSON.stringify({ ok: true, model: '@cf/test', text: (o.fabricate ? FAKE.trim() + ' ' : '') + BASE + (an ? ANESTH : '') }), { status: 200 })
      }
      return new Response(JSON.stringify({ ok: false, error: 'nincs' }), { status: 502 })
    }))
    return { calls, pro: () => calls.filter(c => c.url === '/api/osszefoglalo/szakmai').length }
  }
  async function setup(name: string, o: { fabricate?: boolean; hang?: boolean } = {}) {
    const L = await load(name)
    const m = mockWorker(o)
    L.t.setProDelay(3000)
    start(L, ['tomes'])
    dictate(L, TXT)
    return { ...L, m }
  }
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

  it('(1) tervezett tömés, érzéstelenítés nem diktálva, csomag szerint bejelölve → az AI írhat érzéstelenítést (nincs eltérés-jelzés)', async () => {
    const L = await setup('Nagy Péter')
    expect(L.t.rows.find(r => r.id === 'amp')).toMatchObject({ checked: true, st: 'pkg' })
    await L.t.runProSum()
    expect(L.t.s!.pro!.text).toContain('helyi érzéstelenítésben')
    expect(L.t.proCheck!.sentences!.filter(x => x.issues.some(i => i.startsWith('érzéstelenítés')))).toEqual([])
  })
  it('(2) Artikain kipipálása → automatikus újragenerálás 3 mp után; a régi szöveg közben nem látszik; az új szövegben és a mentett kartonban nincs érzéstelenítés', async () => {
    const L = await setup('Kovács Mária')
    await L.t.runProSum()
    const old = L.t.s!.pro!.text!
    expect(old).toContain('érzéstelenítés')
    vi.useFakeTimers()
    L.t.setChecked('amp', false); L.t.setChecked('tu', false)
    await vi.advanceTimersByTimeAsync(0)
    // a régi szöveg nem látszik, nincs „elavult” jelölés – csak „frissül…”
    expect(L.t.s!.pro).toMatchObject({ state: 'wait', text: null, ai: null })
    expect(L.t.proPending).toBe(true)
    expect(L.m.pro()).toBe(1)
    await vi.advanceTimersByTimeAsync(2900)
    expect(L.m.pro()).toBe(1)
    await vi.advanceTimersByTimeAsync(200)
    expect(L.m.pro()).toBe(2)
    expect(L.t.s!.pro!.state).toBe('done')
    expect(L.t.s!.pro!.text).toBe(BASE)
    expect(L.t.s!.pro!.text).not.toMatch(/érzéstelenít/)
    expect(L.t.proCheck!.ok).toBe(true)
    vi.useRealTimers()
    const rec = save(L)
    expect(rec.summary!.pro!.text).toBe(BASE)
    expect(rec.summary!.approval!.items.find(i => i.id === 'pro')!.ai).toBe(BASE)
    expect(JSON.stringify(rec.summary)).not.toMatch(/érzéstelenítésben/)
  })
  it('(3) az újragenerált szövegből a kitalált „panasz / jelentkezés oka” mondat automatikusan kikerül (ha nem hangzott el)', async () => {
    const L = await setup('Horváth Júlia', { fabricate: true })
    await L.t.runProSum()
    const p = L.t.s!.pro!
    expect(p.text).not.toMatch(/panasz|érkezett|jelentkez/)
    expect(p.removed).toEqual([FAKE.trim()])
    expect(p.text).toContain(BASE)
    // a kezelést is leíró mondat nem vehető ki egészében – mondatszinten jelez
    const { checkProSummary } = await import('../app/utils/v213c')
    const c = checkProSummary('A beteg panasz miatt jelentkezett, a 36-os fogon kompozit tömés készült.', L.t.proSrc)
    expect(c.sentences![0]!.issues.join(' ')).toMatch(/panasz/)
    expect(c.sentences![0]!.drop).toBeFalsy()
  })
  it('(4) több gyors pipálás → egyetlen AI-hívás (AI-hívásnapló)', async () => {
    const { readAiLog } = await import('../app/utils/v213c')
    const L = await setup('Varga Bence')
    await L.t.runProSum()
    const log0 = readAiLog().filter(e => e.fn === 'szakmai-osszefoglalo').length
    vi.useFakeTimers()
    for (const [id, on] of [['amp', false], ['tu', false], ['polir', false], ['polir', true], ['tamp', false]] as const) {
      L.t.setChecked(id, on)
      await vi.advanceTimersByTimeAsync(1000)
    }
    expect(L.m.pro()).toBe(1)
    await vi.advanceTimersByTimeAsync(3100)
    expect(L.m.pro()).toBe(2)
    expect(readAiLog().filter(e => e.fn === 'szakmai-osszefoglalo').length).toBe(log0 + 1)
    expect(L.t.s!.pro!.text).toBe(BASE)
  })
  it('(5) pipálás után azonnali Mentés → várakozás (a generálás azonnal indul), majd a friss szöveg a Lezárásban és a kartonban', async () => {
    const L = await setup('Szabó Eszter')
    await L.t.runProSum()
    vi.useFakeTimers()
    L.t.setChecked('amp', false)
    await vi.advanceTimersByTimeAsync(0)
    expect(L.t.proPending).toBe(true)
    const f = L.t.flushPro()
    // azonnal indul (nem várja ki a 3 mp-et), a régi szöveg nem menthető
    expect(L.m.pro()).toBe(2)
    expect(L.t.s!.pro!.text).toBeNull()
    await vi.advanceTimersByTimeAsync(100)
    expect(await f).toBe('done')
    vi.useRealTimers()
    expect(L.t.s!.pro!.text).toBe(BASE)
    // nem indul második hívás (a késleltetés törölve)
    await new Promise(r => setTimeout(r, 10))
    expect(L.m.pro()).toBe(2)
    const rec = save(L)
    expect(rec.summary!.pro!.text).toBe(BASE)
  })
  it('hibaág: ha az újragenerálás nem készül el (20 mp), a régi szöveg nem mentődik; a tényrész igen, az AI-bekezdés üres', async () => {
    const L = await setup('Nagy Péter')
    await L.t.runProSum()
    expect(L.t.s!.pro!.text).toContain('érzéstelenítés')
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => { /* nem válaszol */ })))
    vi.useFakeTimers()
    L.t.setChecked('amp', false)
    await vi.advanceTimersByTimeAsync(0)
    const f = L.t.flushPro()
    await vi.advanceTimersByTimeAsync(20100)
    expect(await f).toBe('err')
    vi.useRealTimers()
    expect(L.t.s!.pro).toMatchObject({ state: 'err', text: null })
    const rec = save(L)
    expect(rec.summary!.text).toContain('Elvégzett kezelés')
    expect(rec.summary!.pro).toBeUndefined()
    expect(rec.summary!.approval?.items.some(i => i.id === 'pro')).toBeFalsy()
  })
  it('elavult szöveg nem menthető: ha a mentéskori adatok eltérnek, a kartonba nem kerül AI-szöveg', async () => {
    const L = await setup('Kovács Mária')
    await L.t.runProSum()
    L.t.setChecked('amp', false)
    // a watcher még nem futott le (szinkron mentés) – az elavult szöveg akkor sem kerül a kartonba
    const rec = save(L)
    expect(rec.summary!.pro).toBeUndefined()
  })
  it('mondatszintű eltérés-jelzés: a hibás mondat és az ok („érzéstelenítés – a tételekben nincs”), nem csak számok', async () => {
    const { checkProSummary } = await import('../app/utils/v213c')
    const src0 = { dictated: '36-os fog, meziális okkluzális kompozit tömés.', facts: ['Elvégzett kezelés: 36-os fog – Esztétikus (kompozit) tömés (MO).', 'Hiányzik: érzéstelenítés (36)'], teeth: [36] }
    const c = checkProSummary('A 36-os fogon kompozit tömés készült. Helyi érzéstelenítést adtunk 4%-os Artikainnal.', src0)
    expect(c.ok).toBe(false)
    expect(c.sentences).toEqual([{ text: 'Helyi érzéstelenítést adtunk 4%-os Artikainnal.', issues: ['a forrásban nem szereplő szám: 4', 'érzéstelenítés – a tételekben / a bejelölt anyagokban nincs'] }])
    expect(c.flags.join(' ')).toMatch(/„Helyi érzéstelenítést adtunk 4%-os Artikainnal\.” – érzéstelenítés/)
    // bejelölt Artikainnal (anyag) rendben
    expect(checkProSummary('A 36-os fogon kompozit tömés készült, helyi érzéstelenítésben.', { ...src0, facts: [src0.facts[0]!, 'Elvégzett kezelés: Felhasznált anyag: Artikain 1 ampulla.'] }).ok).toBe(true)
  })
  it('Worker-utasítás: elvégzettként csak a bejelölt tétel / anyag és a diktálás; a „Hiányzik:” nem rögzített adat; nem kezd panasszal', async () => {
    const { PRO_SYSTEM, PRO_DONE_ONLY } = await import('../worker/index')
    expect(PRO_SYSTEM).toContain(PRO_DONE_ONLY)
    expect(PRO_DONE_ONLY).toMatch(/Hiányzik:/)
    expect(PRO_DONE_ONLY).toMatch(/érzéstelenítést/)
    expect(PRO_DONE_ONLY).toMatch(/első mondata az elvégzett kezelés/)
  })
  it('felület: „Összefoglaló frissítése… kérem, várjon” forgó jelzéssel; a Mentés várakozó ablaka; Lezárás hibaág; a késleltetés és a forrásjelölés csak a fejlesztői részletekben', async () => {
    const pe = src('../app/components/sum/ProSummaryEdit.vue')
    expect(pe).toContain('Összefoglaló frissítése… kérem, várjon')
    expect(pe).toContain('data-test="szakmai-hibas-mondat"')
    expect(src('../app/components/modals/ProWaitModal.vue')).toContain('Az összefoglaló generálása folyamatban, kérem, várjon…')
    const kz = src('../app/pages/kezeles.vue')
    expect(kz).toMatch(/ui\.open\(ProWaitModal[\s\S]*?await tx\.flushPro\(\)/)
    expect(kz).toMatch(/v-if="SumDiag && ui\.devView"[\s\S]*?data-test="szakmai-keslelt"/)
    const cm = src('../app/components/modals/ClosingModal.vue')
    expect(cm).toContain('data-test="zaro-ai-hiany"')
    expect(cm).toMatch(/proRunning = computed\(\(\) => tx\.s\?\.pro\?\.state === 'run' \|\| tx\.s\?\.pro\?\.state === 'wait'/)
    const L = await load('Nagy Péter')
    mockWorker()
    start(L, ['tomes']); dictate(L, TXT)
    await L.t.runProSum()
    expect(L.t.sumDiag.szakmaiForras.length).toBeGreaterThan(0)
    expect(L.t.sumDiag.szakmaiForras.join(' ')).toMatch(/← .*tétel/)
    expect(L.t.sumDiag.szakmaiForras.join(' ')).toMatch(/csomag/)
    const { parseDelay, PRO_DELAY_DEFAULT } = await import('../app/utils/v218')
    expect(PRO_DELAY_DEFAULT).toBe(3000)
    expect([parseDelay(null), parseDelay('1500'), parseDelay('x')]).toEqual([3000, 1500, 3000])
  })
})

describe('verziójelzés: demó v2.18', () => {
  it('Demó v2.18 – a v2.18 módosítási gyűjtő alapján készült; Névjegy v2.18 sor; a régi sorok változatlanok', async () => {
    const m = await import('../app/utils/meta')
    expect(m.APP_VERSION).toBe('2.26.1')
    expect(m.RELEASE_SHORT).toBe('v2.26b')
    expect(m.COLLECTOR).toBe('v2.26')
    expect(m.VERSION_LINE).toBe('Demó v2.26b – a v2.26 módosítási gyűjtő alapján készült')
    expect(m.EXPORT_VERSION).toBe('demó v2.26b · gyűjtő v2.26')
    expect(m.VERSION_BADGE).toMatch(/^Demó v2\.26b · gyűjtő 2\.26 · \d{4}-\d{2}-\d{2}$/)
    expect(JSON.parse(src('../package.json')).version).toBe('2.26.1')
    const nv = src('../app/pages/nevjegy.vue')
    expect(nv).toContain('<b>Új a v2.18 módosítási gyűjtőben:</b>')
    expect(nv).toContain('<b>Új a v2.17 módosítási gyűjtőben:</b>')
    expect(nv).toContain('<b>Új a v2.16 módosítási gyűjtőben:</b>')
  })
})
