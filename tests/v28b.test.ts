// Demó v2.9: a v2.8 gyűjtő 4. pont (a kezelési tételek gombsora kikerült) és 5. pont (szöveges szimulátor) tesztjei (az 1. pont C-változatai a v2.9 gyűjtő 5. pontja szerint megszűntek).
// @ts-expect-error – a Node típusdefiníciói nincsenek telepítve (a tesztek Node-ban futnak)
import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defaultItems, defaultTypes } from '../app/utils/defaults'
import { DEFAULT_STATUS_DICT } from '../app/utils/parser'
import { buildVocab } from '../app/utils/dict/vocab'
import { facts, TRAIN_SECTIONS } from '../app/utils/dict/train'
import { isSimulated, simulate, SIM_SOURCE } from '../app/utils/v28b'
import { toothConflicts, toothQuestions } from '../app/utils/v28'
import { buildCsv, methodSummary, type LabTrial } from '../app/utils/labExport'
import { whisperInput } from '../worker/index'
import { EXPORT_VERSION, VERSION_LINE } from '../app/utils/meta'

const items = defaultItems(), types = defaultTypes()
const vocab = buildVocab({ items, types, statusDict: DEFAULT_STATUS_DICT })
const ctx = { items, types, vocab }
const F = (t: string) => facts(t, ctx)
const teeth = (t: string) => F(t).fogszám.map(Number).sort((a, b) => a - b)
const src = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8')

describe('v2.9 5. pont: a Worker csak a normál átirat-hívást ismeri', () => {
  it('a Whisper bemenetében nincs beam_size / prefix; a forrásban nincs C-fejléc', () => {
    const inp = whisperInput('AA', 'p', true)
    expect(inp).toMatchObject({ audio: 'AA', language: 'hu', vad_filter: true, initial_prompt: 'p' })
    expect('beam_size' in inp).toBe(false); expect('prefix' in inp).toBe(false)
    expect(src('../worker/index.ts')).not.toMatch(/x-molio-(beam|prefix|variant)\b[^\n]*get\(/)
    expect(src('../worker/index.ts')).not.toMatch(/whisperVariant/)
  })
})

const trial = (o: Partial<LabTrial>): LabTrial => ({ id: Math.random().toString(36).slice(2), at: '2026-12-04T10:00:00Z', ref: '', opts: { recognizer: 'whisper', promptStyle: 'mondat', vad: true, noise: true, resample: 'uj', method: 'A' }, text: '', whisper: '', browser: '', used: 'whisper', fallback: false, garbage: false, reason: '', accW: null, accB: null, accUsed: 80, level: 'ok', speech: 0.5, peak: 0.5, seconds: 5, ...o })

describe('v2.9 5. pont: a régi próbanapló C-bejegyzései olvashatók maradnak', () => {
  it('a régi C próba az exportban „C (megszűnt)” jelöléssel szerepel', () => {
    const t = trial({ opts: { recognizer: 'whisper', promptStyle: 'mondat', vad: true, noise: true, resample: 'uj', method: 'C' } })
    expect(buildCsv([t])).toContain('"C (megszűnt)"')
    expect(methodSummary([t])[0]!.method).toBe('C')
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
    const real = trial({ accUsed: 50, meta: ({ recId: 'r', recAt: '', prepMs: 1, totalMs: 1000, runs: [], neurons: 0, neuronsExact: false, model: '', prompt: '', levels: { speechDb: null, noiseDb: null, clipPct: 0 } }) }), sim = trial({ accUsed: 100, source: 'szimuláció' })
    const m = methodSummary([real, sim])
    expect(m).toHaveLength(1); expect(m[0]!.n).toBe(1); expect(m[0]!.acc.mean).toBe(50)
    expect(isSimulated(sim)).toBe(true); expect(isSimulated(real)).toBe(false)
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
    expect(VERSION_LINE).toBe('Demó v2.11a – a v2.11 módosítási gyűjtő (2., 3., 4., 5., 7. pont) alapján készült')
    expect(EXPORT_VERSION).toBe('demó v2.11a · gyűjtő v2.11')
  })
})
