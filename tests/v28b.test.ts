// Demó v2.8b: a v2.8 gyűjtő 1. pont (C-változatok), 4. pont (a kezelési tételek gombsora kikerült) és 5. pont (szöveges szimulátor) tesztjei.
// @ts-expect-error – a Node típusdefiníciói nincsenek telepítve (a tesztek Node-ban futnak)
import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defaultItems, defaultTypes } from '../app/utils/defaults'
import { DEFAULT_STATUS_DICT } from '../app/utils/parser'
import { buildVocab } from '../app/utils/dict/vocab'
import { facts, TRAIN_SECTIONS } from '../app/utils/dict/train'
import { C_VARIANTS, cRunPlan, isSimulated, numeralToothPrompt, paramsText, simulate, SIM_SOURCE } from '../app/utils/v28b'
import { toothConflicts, toothQuestions } from '../app/utils/v28'
import { buildCsv, methodSummary, variantSummary, type LabTrial } from '../app/utils/labExport'
import { whisperInput, whisperVariant } from '../worker/index'
import { EXPORT_VERSION, VERSION_LINE } from '../app/utils/meta'

const items = defaultItems(), types = defaultTypes()
const vocab = buildVocab({ items, types, statusDict: DEFAULT_STATUS_DICT })
const ctx = { items, types, vocab }
const F = (t: string) => facts(t, ctx)
const teeth = (t: string) => F(t).fogszám.map(Number).sort((a, b) => a - b)
const src = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8')

describe('v2.8 1. pont: a C futtatásai eltérő beállítással, rögzített sorrendben', () => {
  const base = { vad: true, prompt: 'Fogorvosi kezelés diktálása.' }
  it('5 futtatás: a gyűjtő javasolt sorrendje és paraméterei', () => {
    const p = cRunPlan(5, base)
    expect(p.map(x => x.id)).toEqual(['alap', 'vadki', 'beam10', 'szamnev', 'prefixfog'])
    expect(p[0]).toMatchObject({ vad: true, beam: null, prompt: base.prompt, prefix: '' })
    expect(p[1]).toMatchObject({ vad: false, beam: null, prompt: base.prompt, prefix: '' })
    expect(p[2]).toMatchObject({ vad: true, beam: 10, prompt: base.prompt, prefix: '' })
    expect(p[3]!.prompt).toBe(numeralToothPrompt()); expect(p[3]!.prompt).not.toBe(base.prompt); expect(p[3]!.promptKind).toBe('számnév')
    expect(p[4]).toMatchObject({ vad: true, beam: null, prefix: 'Fog', prompt: base.prompt })
  })
  it('3 futtatásnál az első három; a szakszó-szöveg nélküli változat nem szerepel', () => {
    expect(cRunPlan(3, base).map(x => x.id)).toEqual(['alap', 'vadki', 'beam10'])
    expect(cRunPlan(undefined, base)).toHaveLength(3)
    cRunPlan(5, base).forEach(x => expect(x.prompt.length).toBeGreaterThan(0))
    expect(C_VARIANTS.some(v => /nincs/.test(v.name))).toBe(false)
  })
  it('a változatok listája egy helyen; a kikapcsolt változat kimarad, az 1. mindig fut', () => {
    expect(cRunPlan(3, base, ['beam10', 'prefixfog']).map(x => x.id)).toEqual(['alap', 'beam10', 'prefixfog'])
    expect(cRunPlan(5, base, []).map(x => x.id)).toEqual(['alap'])
  })
  it('kikapcsolt vad alapnál a 2. változat bekapcsolja (így tényleg eltér)', () => {
    const p = cRunPlan(2, { vad: false, prompt: 'x' })
    expect(p[1]!.vad).toBe(true); expect(p[1]!.name).toMatch(/vad be/)
  })
  it('a számnevas szakszó-szöveg a fogszámokat számnévvel sorolja', () => {
    const t = numeralToothPrompt()
    expect(t).toMatch(/harminchat/); expect(t).toMatch(/tizenegy/); expect(t).toMatch(/negyvennyolc/); expect(t).not.toMatch(/\d/)
    expect(t.length).toBeLessThan(900)
  })
  it('a paraméterek szöveges alakja a naplóhoz', () => {
    expect(paramsText(cRunPlan(5, base)[2]!)).toMatch(/beam_size=10/)
    expect(paramsText(cRunPlan(5, base)[4]!)).toMatch(/prefix=„Fog”/)
    expect(paramsText(cRunPlan(5, base)[0]!)).toMatch(/beam_size=5 \(alap\)/)
  })
  it('Worker: beam_size és prefix csak megadva kerül a Whisper bemenetébe', () => {
    const h = new Headers({ 'x-molio-beam': '10', 'x-molio-prefix': encodeURIComponent('Fog'), 'x-molio-variant': encodeURIComponent('3 – beam_size 10') })
    const wv = whisperVariant(h)
    expect(wv).toEqual({ beam: 10, prefix: 'Fog', variant: '3 – beam_size 10' })
    expect(whisperInput('AA', 'p', false, wv)).toMatchObject({ audio: 'AA', language: 'hu', vad_filter: false, initial_prompt: 'p', beam_size: 10, prefix: 'Fog' })
    const plain = whisperInput('AA', 'p', true, whisperVariant(new Headers()))
    expect('beam_size' in plain).toBe(false); expect('prefix' in plain).toBe(false)
    expect(whisperVariant(new Headers({ 'x-molio-beam': '99' })).beam).toBeNull()
  })
})

const trial = (o: Partial<LabTrial>): LabTrial => ({ id: Math.random().toString(36).slice(2), at: '2026-12-04T10:00:00Z', ref: '', opts: { recognizer: 'whisper', promptStyle: 'mondat', vad: true, noise: true, resample: 'uj', method: 'A' }, text: '', whisper: '', browser: '', used: 'whisper', fallback: false, garbage: false, reason: '', accW: null, accB: null, accUsed: 80, level: 'ok', speech: 0.5, peak: 0.5, seconds: 5, ...o })
const run = (text: string, variant: string, ms = 500) => ({ text, ms, workerMs: null, call: Math.random().toString(36).slice(2, 8), cached: false, variant, variantName: C_VARIANTS.find(v => v.id === variant)!.name, params: 'x' })
const meta = (runs: ReturnType<typeof run>[]) => ({ recId: 'r', recAt: '', prepMs: 1, totalMs: 1000, runs, neurons: 0, neuronsExact: false, model: '', prompt: '', levels: { speechDb: null, noiseDb: null, clipPct: 0 } })

describe('v2.8 1. pont: napló, export és változatonkénti eredmény', () => {
  it('az export futtatásonként rögzíti a változatot és a paramétereket', () => {
    const t = trial({ opts: { recognizer: 'whisper', promptStyle: 'mondat', vad: true, noise: true, resample: 'uj', method: 'C' }, meta: meta([run('Fog harminchat.', 'alap'), run('Fog 36.', 'vadki')]) })
    const csv = buildCsv([t])
    expect(csv).toContain('"1. futtatás változat"'); expect(csv).toContain('"2. futtatás paraméterei"'); expect(csv).toContain('"2 – vad ki"')
  })
  it('változatonként pontosság és fogászati adat %; a „jobb” jelzés csak tájékoztat', () => {
    const ref = TRAIN_SECTIONS[0]!.text
    const rows = [1, 2, 3].map(() => trial({ ref, opts: { recognizer: 'whisper', promptStyle: 'mondat', vad: true, noise: true, resample: 'uj', method: 'C' }, meta: meta([run('Fogar minns hat.', 'alap'), run(ref, 'vadki'), run('Fogar minns hat.', 'beam10')]) }))
    const v = variantSummary(rows, F)
    expect(v.map(r => r.id)).toEqual(['alap', 'vadki', 'beam10'])
    const a = v.find(r => r.id === 'alap')!, b = v.find(r => r.id === 'vadki')!
    expect(b.data.mean!).toBeGreaterThan(a.data.mean!); expect(b.better).toBe(true); expect(v.find(r => r.id === 'beam10')!.better).toBe(false)
    expect(b.distinctShare).toBe(100); expect(v.find(r => r.id === 'beam10')!.distinctShare).toBe(0)
  })
})

describe('v2.8 5. pont: szöveges szimulátor', () => {
  afterEach(() => { vi.unstubAllGlobals() })
  it('1. elfogadási példa: 1. szakasz, A módszer → 36 és 16', () => {
    const r = simulate({ whisper: 'Fogar minns hat, fogar minns hatos, fogar minns hat, jobbvent hatos.', browser: 'Fok 36 fok, 36-os fok, 36 jobb fent 6-os', method: 'A', fallback: false, facts: F })
    expect(teeth(r.text)).toEqual([16, 36]); expect(r.pick).toMatch(/^A:/); expect(r.source).toBe(SIM_SOURCE)
  })
  it('2. elfogadási példa: 3. szakasz, Whisper 26 / böngésző 25 → „26 vagy 25?”', () => {
    const w = 'Fog huszonhat, MO kompozit tömés. Fog tizenhat, MOD tömés.', b = 'Fog 25, MO kompozit tömés. Fog 16, MOD tömés.'
    const r = simulate({ whisper: w, browser: b, method: 'A', fallback: false, facts: F })
    const td = toothConflicts(r.whisper, r.browserFinal, ctx)
    expect(td.conflicts.map(c => [c.whisper, c.browser])).toEqual([[26, 25]])
    const q = toothQuestions(td.conflicts, teeth(r.text))
    expect(q).toHaveLength(1); expect([q[0]!.heard, q[0]!.alt].sort()).toEqual([25, 26])
  })
  it('B módszer is fut; bármelyik szöveg üresen hagyható', () => {
    expect(teeth(simulate({ whisper: 'Fogar minns hat, jobbvent hatos.', browser: 'Fok 36 fok, 36 jobb fent 6-os', method: 'B', fallback: false, facts: F }).text)).toEqual([16, 36])
    const onlyB = simulate({ whisper: '', browser: 'Fog 36, extrakció.', method: 'A', fallback: false, facts: F })
    expect(onlyB.recognizer).toBe('browser'); expect(teeth(onlyB.text)).toEqual([36])
    expect(teeth(simulate({ whisper: 'Fog harminchat, extrakció.', browser: '', method: 'B', fallback: false, facts: F }).text)).toEqual([36])
    expect(simulate({ whisper: ' ', browser: '', method: 'A', fallback: false }).noSpeech).toBe(true)
  })
  it('regresszió – ismert torzult szövegek: „Fogar minns hat”, „jogfemt hatos”, „Polírpaszta pasztaa”', () => {
    expect(teeth(simulate({ whisper: 'Fogar minns hat, fogar minns hatos.', browser: '', method: 'A', fallback: false, facts: F }).text)).toEqual([36])
    expect(teeth(simulate({ whisper: 'jogfemt hatos', browser: '', method: 'A', fallback: false, facts: F }).text)).toEqual([16])
    const p = simulate({ whisper: 'Polírpaszta 5 darab, 2 szuri.', browser: 'Polír pasztaa 5 darab 2 szuri', method: 'B', fallback: false, facts: F })
    expect(F(p.text).mennyiség.length).toBeGreaterThanOrEqual(2); expect(p.text).not.toMatch(/pasztaa/)
  })
  it('nincs Worker-hívás (fetch) a szimulációban', () => {
    const f = vi.fn(); vi.stubGlobal('fetch', f)
    simulate({ whisper: 'Fog harminchat.', browser: 'Fog 36.', method: 'A', fallback: true, facts: F })
    expect(f).not.toHaveBeenCalled()
    expect(src('../app/utils/v28b.ts')).not.toMatch(/fetch\(/)
  })
  it('a szimulált próba nem számít az átlagokba, de az exportban „szimuláció” jelöléssel szerepel', () => {
    const real = trial({ accUsed: 50, meta: meta([]) }), sim = trial({ accUsed: 100, source: 'szimuláció' })
    const m = methodSummary([real, sim])
    expect(m).toHaveLength(1); expect(m[0]!.n).toBe(1); expect(m[0]!.acc.mean).toBe(50)
    expect(isSimulated(sim)).toBe(true); expect(isSimulated(real)).toBe(false)
    const ref = TRAIN_SECTIONS[0]!.text
    expect(variantSummary([trial({ ref, source: 'szimuláció', meta: meta([run(ref, 'alap')]) })], F)).toEqual([])
    const csv = buildCsv([real, sim])
    expect(csv).toContain('"forrás"'); expect(csv).toContain('"szimuláció"'); expect(csv).toContain('"felvétel"')
  })
  it('a szimulációból nem lesz szabály, nem módosul a tanulási napló, nem megy a központi naplóba', () => {
    const lab = src('../app/components/dev/DictLab.vue')
    expect(lab).toMatch(/function approve\(a: string, b: string\) \{ if \(last\.value && isSimulated\(last\.value\)\) return;/)
    expect(lab).toMatch(/!isSimulated\(last\.value\) \?/)
    expect(lab).toMatch(/if \(isSimulated\(t\)\) return\n {2}dict\.addLog/)
    expect(lab).toMatch(/async function saveTrial\(t: Trial\) \{\n[^\n]*\n {2}if \(isSimulated\(t\)\) return/)
    // az Átvitel kezelésbe csak a teszt ágon (ugyanaz az ágfelismerés, mint a laboré)
    expect(lab).toMatch(/if \(!DEV_TOOLS \|\| !t\.sim\) return/)
    expect(lab).toMatch(/v-if="DEV_TOOLS && isSimulated\(last\)/)
  })
})

describe('v2.8 4. pont: a kezelési tételek felső gombsora kikerült', () => {
  it('a kezelés képernyőjén nincs művelet-gombsor (toggleType-chip)', () => {
    const k = src('../app/pages/kezeles.vue')
    expect(k).not.toMatch(/tx\.toggleType\(/)
    expect(k).not.toMatch(/v-for="t in db\.types"[^>]*class="chip"/)
    expect(k).toMatch(/Tétel hozzáadása kezelés közben/)
  })
})

describe('verziójelzés: egyetlen forrás', () => {
  it('lábléc és export', () => {
    expect(VERSION_LINE).toBe('Demó v2.8b – a v2.8 módosítási gyűjtő alapján készült')
    expect(EXPORT_VERSION).toBe('demó v2.8b · gyűjtő v2.8')
  })
})
