// B-025 (spec v2.7 3. pont): egyetlen széles CSV, kategóriás fogászati adatok, ingadozás, módszerenkénti összesítő
import { describe, expect, it } from 'vitest'
import { buildCsv, catStats, methodSummary, variability, stat, MAX_RUNS, type LabTrial } from '../app/utils/labExport'
import { levelsDb } from '../app/utils/dict/audio'

const base = (o: Partial<LabTrial> = {}): LabTrial => ({ id: 'p1', at: '2026-11-30T20:00:00Z', ref: 'Fog 36 extrakció', opts: { recognizer: 'whisper', promptStyle: 'mondat', vad: true, noise: true, resample: 'uj', method: 'A', fallback: false }, text: 'Fog 36 extrakció', whisper: 'Fog 36 extrakció', browser: 'Fok 36 extrakció', used: 'whisper', fallback: false, garbage: false, reason: '', accW: 100, accB: 67, accUsed: 100, level: 'ok', speech: 0.5, peak: 0.6, seconds: 3, ...o })
const meta = (runs: string[], ms = 1000, neurons = 55) => ({ recId: 'abc123', recAt: '2026-11-30T20:00:00Z', prepMs: 40, totalMs: ms, runs: runs.map((t, i) => ({ text: t, ms: 300, workerMs: 250, call: 'c' + i, cached: false })), neurons: neurons * runs.length, neuronsExact: false, model: 'Whisper large-v3-turbo', prompt: 'x'.repeat(120), levels: { speechDb: -19, noiseDb: -68, clipPct: 0 } })

describe('CSV', () => {
  it('egyetlen fájl: BOM, pontosvessző, a fejléc és a sorok oszlopszáma azonos', () => {
    const csv = buildCsv([base({ meta: meta(['a']) }), base({ id: 'p2', opts: { ...base().opts, method: 'C', runs: 3 }, meta: meta(['a', 'b', 'a']) })])
    expect(csv.charCodeAt(0)).toBe(0xFEFF)
    const lines = csv.slice(1).split('\r\n'), n = (l: string) => l.split('";"').length
    expect(lines).toHaveLength(3); expect(n(lines[1]!)).toBe(n(lines[0]!)); expect(n(lines[2]!)).toBe(n(lines[0]!))
    for (const h of ['felvétel-azonosító', 'módszer kimenete', `${MAX_RUNS}. futtatás szövege`, 'fogszám: téves', 'keret neuron', 'zajszint dB', 'választás oka', 'szakszó-szöveg hossza (karakter)']) expect(lines[0]).toContain(h)
  })
  it('a beállítások külön oszlopokban, a C futtatásai külön oszlopokban', () => {
    const csv = buildCsv([base({ opts: { ...base().opts, method: 'C', runs: 3 }, meta: meta(['első', 'második', 'első']) })])
    const [h, r] = csv.slice(1).split('\r\n').map(l => l.slice(1, -1).split('";"'))
    const col = (name: string) => r![h!.indexOf(name)]
    expect(col('módszer')).toBe('C (megszűnt)'); expect(col('futtatások száma')).toBe('3'); expect(col('2. futtatás szövege')).toBe('második'); expect(col('különböző szövegek')).toBe('2'); expect(col('keret pontos érték')).toMatch(/^nem/)
  })
  it('a régi (új mezők nélküli) próbák is exportálhatók', () => { expect(() => buildCsv([base()])).not.toThrow() })
})
describe('kategóriák, ingadozás, összesítő', () => {
  it('helyes / hiányzó / téves kategóriánként', () => {
    const e = { fogszám: ['36'], felszín: [], művelet: ['extrakcio'], anyag: ['tampon'], mennyiség: ['tampon=2'] }
    const h = { fogszám: ['37'], felszín: [], művelet: ['extrakcio'], anyag: ['tampon'], mennyiség: [] }
    const s = catStats(e, h)
    expect(s.byCat.fogszám).toMatchObject({ ok: 0, missing: 1, wrong: 1 }); expect(s.byCat.mennyiség).toMatchObject({ ok: 0, missing: 1 }); expect(s.pct).toBe(50)
  })
  it('ingadozás: azonos futtatások 100%, a különböző szövegek száma', () => {
    expect(variability(['Fog 36', 'Fog 36', 'fog 36'])).toEqual({ pairPct: 100, distinct: 1 })
    expect(variability(['Fog 36']).pairPct).toBeNull()
  })
  it('módszerenként átlag és szórás, döntési feltételek', () => {
    const rows = [base({ accMethod: 80, catPct: 70, meta: meta(['a'], 1000) }), base({ accMethod: 90, catPct: 80, meta: meta(['a'], 1200) }),
      base({ opts: { ...base().opts, method: 'C' }, accMethod: 95, catPctMethod: 90, meta: meta(['a', 'b', 'c'], 2400) })]
    const s = methodSummary(rows)
    expect(s.map(r => r.method)).toEqual(['A', 'C'])
    expect(s[0]!.acc).toEqual({ mean: 85, sd: 7.1 }); expect(s[1]!.bestData).toBe(true); expect(s[1]!.msVsA).toBe(2.18); expect(s[1]!.msOk).toBe(false); expect(s[0]!.perDay).toBe(4347)
    expect(stat([])).toEqual({ mean: null, sd: null })
  })
  it('hangszintek dB-ben', () => {
    const x = new Float32Array(16000); for (let i = 8000; i < 16000; i++) x[i] = 0.1 * Math.sin(i / 3)
    const l = levelsDb(x, 16000)
    expect(l.speechDb!).toBeGreaterThan(-25); expect(l.noiseDb!).toBeLessThan(-100); expect(l.clipPct).toBe(0)
  })
})
