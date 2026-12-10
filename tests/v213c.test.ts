// Demó v2.13 (2/2) – gyűjtő v2.13 1., 2., 4. és 9. pont: AI-hívásnapló tartalom nélkül, azonosító-kiszűrés, az összefoglaló ellenőrző szabálya,
// jóváhagyási napló és mondatonkénti AI-jelölés, a laikus összefoglaló záró sora, PDF-metaadat, Worker-utasítás határa; a kezelés mentése (integráció).
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as vue from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { AI_FOOTER, AI_LOG_KEEP_DAYS, AI_PDF_META, aiLogEntry, approvalLog, checkProSummary, hasIds, logAiCall, markSentences, proInput, readAiLog, stripIds, withAiFooter } from '../app/utils/v213c'
import { AI_BOUNDARY, PRO_SYSTEM, SUM_SYSTEM, proBody, proText } from '../worker/index'
import { pdfInfo } from '../app/utils/pdf'
import { closingPick } from '../app/utils/v212'

const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v) }, m } }

describe('v2.13 4. pont – AI-hívásnapló tartalom nélkül', () => {
  it('csak a megengedett mezők: idő, funkció, modell, felhasználó, siker / hiba (kategória), időtartam', () => {
    const e = aiLogEntry({ fn: 'szakmai-osszefoglalo', model: '@cf/meta/llama-3.3-70b-instruct-fp8-fast', user: 'Dr. Oláh', ok: false, ms: 812.4, err: 'http', status: 502, text: 'Kovács Anna 36-os fog', prompt: 'x' } as never, new Date('2026-12-10T10:00:00Z'))
    expect(Object.keys(e).sort()).toEqual(['at', 'err', 'fn', 'model', 'ms', 'ok', 'status', 'user'])
    expect(e).toMatchObject({ at: '2026-12-10T10:00:00.000Z', fn: 'szakmai-osszefoglalo', ok: false, ms: 812, err: 'http', status: 502 })
    expect(JSON.stringify(e)).not.toMatch(/Kovács|36-os/)
    // a szabad szövegű hiba nem kerülhet be (csak kategória)
    expect(aiLogEntry({ fn: 'ai-ertelmezes', ok: false, err: 'a páciens Kovács Anna' as never }).err).toBe('other')
    // a modellnévbe sem csúszhat mondat
    expect(aiLogEntry({ fn: 'ai-ertelmezes', ok: true, model: 'Whisper large-v3-turbo, Kovács Anna' }).model).toBe('Whisperlarge-v3-turboKovácsAnna'.replace(/á/g, ''))
  })
  it('a böngészőben tárolva, 1 évnél régebbi bejegyzés törlődik', () => {
    const st = mem()
    const old = new Date('2025-11-01T10:00:00Z'), now = new Date('2026-12-10T10:00:00Z')
    logAiCall({ fn: 'diktalas-atiras', ok: true, ms: 100 }, st, old)
    logAiCall({ fn: 'ai-ertelmezes', ok: true, ms: 100 }, st, new Date(now.getTime() - (AI_LOG_KEEP_DAYS - 1) * 86400000))
    logAiCall({ fn: 'osszefoglalo-mondatok', ok: false, ms: 5, err: 'timeout' }, st, now)
    const l = readAiLog(st)
    expect(l.map(x => x.fn)).toEqual(['ai-ertelmezes', 'osszefoglalo-mondatok'])
    expect(st.m.get('molio-ai-hivasnaplo')).not.toMatch(/text|prompt|diktal[a-z]*":/)
  })
})

describe('v2.13 4. pont – betegazonosító-kiszűrés', () => {
  const p = { name: 'Kovács Anna', taj: '123 456 789', birth: '1985-04-12', address: '1114 Budapest, Bartók Béla út 56.', phone: '+36 30 111 2222', email: 'anna.kovacs@example.hu' }
  it('név (ragozva, ékezet nélkül is), TAJ, születési dátum, cím, telefon, e-mail', () => {
    const t = 'Kovács Anna panaszkodott, Annának elmondtam, kovacs anna. TAJ 123-456-789, született 1985. 04. 12., cím: 1114 Budapest, Bartók Béla út 56., tel. 06 30 111 2222, anna.kovacs@example.hu.'
    const out = stripIds(t, p)
    expect(out).not.toMatch(/Kovács|kovacs|Annának|123|1985|Bartók|111 2222|example/)
    expect(out).toContain('[páciens]'); expect(out).toContain('[TAJ]'); expect(out).toContain('[születési dátum]'); expect(out).toContain('[cím]'); expect(out).toContain('[telefon]'); expect(out).toContain('[e-mail]')
    expect(stripIds('született 1985. április 12-én', p)).toContain('[születési dátum]')
  })
  it('a köznévvel egyező névrész (Nagy) csak nagybetűvel kezdve számít névnek', () => {
    const q = { name: 'Nagy Péter' }
    expect(stripIds('Nagy Péter nagyon félt, Nagynak szóltam, Péternek is.', q)).toBe('[páciens] nagyon félt, [páciens] szóltam, [páciens] is.')
  })
  it('a klinikai tartalom (fogszám, mennyiség, anyag) változatlan', () => {
    const t = 'Fog 36 MO kompozit tömés, 2 kapszula, Ubistesin 1,7 ml, kontroll 2 hét múlva. 47-es fog extrakció.'
    expect(stripIds(t, p)).toBe(t)
    expect(hasIds(t, p)).toBe(false)
  })
  it('a Workerhez küldött szakmai-összefoglaló bemenetből is kiszűrve', () => {
    const inp = proInput({ dictated: 'Kovács Anna, fog 36 tömés.', facts: ['Panasz: Anna fájdalmat jelzett.'], teeth: [36] }, p)
    expect(JSON.stringify(inp)).not.toMatch(/Kovács|Anna/)
    expect(inp.teeth).toEqual([36])
  })
})

describe('v2.13 1. és 9. pont – az összefoglaló ellenőrző szabálya', () => {
  const src = { dictated: 'Fog harminchat, mezio-okkluzális kompozit tömés, fogszín A2. Kompozit két kapszula.', facts: ['Elvégzett kezelés: 36-os fog – tömés (MO).', 'Anyag: Kompozit 2 kapszula.'], teeth: [36] }
  it('a diktált tartalom összefoglalása rendben', () => {
    expect(checkProSummary('A 36-os fogon MO kompozit tömés készült, A2 fogszínnel, 2 kapszula felhasználásával.', src)).toMatchObject({ ok: true, flags: [] })
  })
  it('új fogszám / szám → jelzés', () => {
    const c = checkProSummary('A 36-os és a 37-es fogon tömés készült.', src)
    expect(c.ok).toBe(false); expect(c.newNumbers).toEqual([37])
  })
  it('új diagnózis, kezelési javaslat, prognózis → jelzés (ha a diktálásban nem hangzott el)', () => {
    const c = checkProSummary('A 36-os fogon tömés készült. Gyökérkezelés javasolt, a prognózis kedvező.', src)
    expect(c.newTerms).toEqual(expect.arrayContaining(['kezelési javaslat', 'prognózis / következtetés']))
    expect(checkProSummary('A 36-os fogon tömés készült, pulpitisz gyanúja.', src).newTerms).toContain('diagnózis / következtetés')
    // ha az orvos diktálta („gyökérkezelés javasolt”), nem jelez
    expect(checkProSummary('A 36-os fogon tömés készült, gyökérkezelés javasolt.', { ...src, dictated: src.dictated + ' Gyökérkezelés javasolt.' }).newTerms).toEqual([])
  })
  it('kimaradt fog → jelzés', () => {
    expect(checkProSummary('Kompozit tömés készült.', src).missingTeeth).toEqual([36])
  })
  it('a Worker-utasítás határa: csak a diktált / rögzített tartalom, új diagnózis / kezelési javaslat / prognózis nélkül', () => {
    for (const t of [SUM_SYSTEM, PRO_SYSTEM]) {
      expect(t).toContain(AI_BOUNDARY)
    }
    expect(AI_BOUNDARY).toMatch(/új diagnózist, kezelési javaslatot, prognózist/)
    expect(AI_BOUNDARY).toMatch(/Betegazonosító/)
    expect(proBody({ dictated: 'x'.repeat(3000), facts: ['a', 3, 'b'], teeth: [36, 'x'] })).toEqual({ dictated: 'x'.repeat(2500), facts: ['a', 'b'], teeth: [36] })
    expect(proBody({})).toBeNull()
    expect(proText('{"text":" A 36-os fogon tömés készült. "}')).toBe('A 36-os fogon tömés készült.')
    expect(proText('nem json')).toBe('')
  })
})

describe('v2.13 2. pont – jelölés és jóváhagyási napló', () => {
  it('mondatonkénti AI-jelölés: az átírt mondaton nincs jelölés', () => {
    const ai = 'A 36-os fogon tömés készült. A páciens jól tűrte.'
    expect(markSentences(ai, ai).map(x => x.ai)).toEqual([true, true])
    expect(markSentences('A 36-os fogon MO tömés készült. A páciens jól tűrte.', ai).map(x => x.ai)).toEqual([false, true])
    expect(markSentences('Kézzel írt szöveg.', null).map(x => x.ai)).toEqual([false])
  })
  it('a napló: ki, mikor; az eredeti AI-szöveg és a végleges (átírva / törölve)', () => {
    const l = approvalLog('Dr. Oláh', [
      { id: 'pro', kind: 'pro', ai: 'A 36-os fogon tömés készült.', final: 'A 36-os fogon MO tömés készült.' },
      { id: 'free:1', kind: 'line', ai: 'Ibuprofen javasolt.', final: 'Ibuprofen javasolt.' },
      { id: 'dev:x', kind: 'line', ai: 'Több anyag fogyott.', final: null },
      { id: 'free:2', kind: 'line', ai: undefined, final: 'nem AI' },
    ], new Date('2026-12-10T10:00:00Z'))
    expect(l.by).toBe('Dr. Oláh'); expect(l.at).toBe('2026-12-10T10:00:00.000Z')
    expect(l.items.map(i => [i.id, i.edited])).toEqual([['pro', true], ['free:1', false], ['dev:x', true]])
    expect(l.items[0]!.ai).toBe('A 36-os fogon tömés készült.')
    expect(l.items[2]!.final).toBeNull()
  })
  it('a laikus összefoglaló záró sora egyszer; PDF géppel olvasható jelölése', () => {
    expect(withAiFooter('Kedves Anna!')).toBe(`Kedves Anna!\n\n${AI_FOOTER}`)
    expect(withAiFooter(withAiFooter('X'))).toBe(`X\n\n${AI_FOOTER}`)
    expect(AI_FOOTER).toBe('AI segítségével készült, orvos által jóváhagyva.')
    expect(pdfInfo({ title: 'ugyfelkarton', ai: true })).toContain(`/Keywords (${AI_PDF_META})`)
    expect(AI_PDF_META).toBe('AI-assisted, clinician-approved')
    expect(pdfInfo({ title: 'x', ai: false })).not.toContain('AI-assisted')
  })
})

/* ---------- integráció: a kezelés AI-összefoglalója, mentés a kartonba (a Worker mockolva) ---------- */
const TEXT = 'Fog harminchat, kompozit tömés, fogszín A2. Kompozit két kapszula. Horváth Júlia jól tűrte a beavatkozást.'
async function setup() {
  Object.assign(globalThis, { ref: vue.ref, computed: vue.computed, watch: vue.watch, reactive: vue.reactive, shallowRef: vue.shallowRef, useRuntimeConfig: () => ({ public: { dataSource: 'browser' } }), nextTick: vue.nextTick, onMounted: vue.onMounted })
  setActivePinia(createPinia())
  const { useDataStore } = await import('../app/stores/data')
  const { useTreatmentStore } = await import('../app/stores/treatment')
  const data = useDataStore(); await data.load()
  const p = data.db.patients.find(x => x.name === 'Horváth Júlia')!
  const t = useTreatmentStore()
  t.startNew(p.id); t.setText(TEXT, 0); t.applyParse()
  t.rows.forEach(r => t.confirmRow(r.id))
  return { t, data, p }
}
afterEach(() => { vi.unstubAllGlobals() })

describe('v2.13 9. pont – szakmai összefoglaló a kartonba (integráció)', () => {
  it('az AI-hívásba nem kerül azonosító; a napló tartalom nélküli; mentéskor a szakmai szöveg, a jelölés és a jóváhagyási napló a kartonra kerül', async () => {
    const bodies: string[] = []
    vi.stubGlobal('navigator', { onLine: true })
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: { body?: string }) => {
      bodies.push(String(init?.body || ''))
      if (url === '/api/osszefoglalo/szakmai') return new Response(JSON.stringify({ ok: true, model: '@cf/meta/llama', text: 'A 36-os fogon kompozit tömés készült, A2 fogszínnel. A beavatkozást a páciens jól tűrte.' }), { status: 200 })
      return new Response(JSON.stringify({ ok: false, error: 'nincs' }), { status: 502 })
    }))
    const { t, data, p } = await setup()
    await t.runSumAi()
    await t.runProSum(true)
    expect(t.s!.pro).toMatchObject({ state: 'done' })
    // az összefoglaló-mondatok és a szakmai összefoglaló hívása is lefutott – egyikbe sem került a név
    expect(bodies.length).toBeGreaterThanOrEqual(2)
    expect(bodies.join(' ')).toContain('[páciens]')
    expect(bodies.join(' ')).not.toMatch(/Horváth|Júlia/)
    expect(t.proCheck?.ok).toBe(true)
    // az orvos átírja az első mondatot – az orvosi szövegnek számít
    t.setProText('A 36-os fogon MO kompozit tömés készült, A2 fogszínnel. A beavatkozást a páciens jól tűrte.')
    const c = t.closing()!
    const res = t.approve(undefined, closingPick(c.rows, {})) as { recordId: string }
    const rec = data.db.records.find(r => r.id === res.recordId)!
    expect(rec.summary?.pro).toMatchObject({ edited: true, ai: 'A 36-os fogon kompozit tömés készült, A2 fogszínnel. A beavatkozást a páciens jól tűrte.' })
    expect(markSentences(rec.summary!.pro!.text, rec.summary!.pro!.ai).map(x => x.ai)).toEqual([false, true])
    expect(rec.summary?.approval?.items.find(i => i.id === 'pro')).toMatchObject({ edited: true })
    expect(rec.summary?.approval?.by).toBeTruthy()
    // a tételes összefoglaló változatlanul megmarad
    expect(rec.summary?.text).toMatch(/Elvégzett kezelés/)
    // a laikus változat (e-mail) záró sora, időpont nélkül
    expect(rec.patientInfo?.text).toContain(AI_FOOTER)
    expect(rec.patientInfo?.text).not.toMatch(/Következő időpontja|Javasolt következő ellenőrzés/)
    void p
    const log = readAiLog()
    expect(log.some(e => e.fn === 'szakmai-osszefoglalo' && e.ok)).toBe(true)
    expect(JSON.stringify(log)).not.toMatch(/Horváth|36-os|tömés/)
  })
  it('ha az AI nem elérhető: nincs blokkoló hiba, a kartonba a tételes összefoglaló kerül', async () => {
    vi.stubGlobal('navigator', { onLine: true })
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('hálózat') }))
    const { t, data } = await setup()
    await t.runProSum(true)
    expect(t.s!.pro).toMatchObject({ state: 'err', text: null })
    const c = t.closing()!
    const res = t.approve(undefined, closingPick(c.rows, {})) as { recordId: string }
    const rec = data.db.records.find(r => r.id === res.recordId)!
    expect(rec.summary?.pro).toBeUndefined()
    expect(rec.summary?.text).toMatch(/Elvégzett kezelés/)
    expect(readAiLog().some(e => e.fn === 'szakmai-osszefoglalo' && !e.ok && e.err === 'other')).toBe(true)
  })
  it('a záró összesítőben szerkesztett laikus e-mail kerül ki (jóváhagyás = küldés), a záró sorral', async () => {
    vi.stubGlobal('navigator', { onLine: false })
    const { t, data } = await setup()
    const c = t.closing()!
    expect(c.rows.some(r => r.kind === 'info')).toBe(true)
    t.setInfoEdit('Kedves Júlia! A fogát betömtük.')
    const res = t.approve(undefined, closingPick(c.rows, {})) as { recordId: string; infoSent: string[] }
    expect(res.infoSent).toEqual(['e-mail'])
    const rec = data.db.records.find(r => r.id === res.recordId)!
    expect(rec.patientInfo).toMatchObject({ status: 'sent', edited: true, text: `Kedves Júlia! A fogát betömtük.\n\n${AI_FOOTER}` })
  })
})
