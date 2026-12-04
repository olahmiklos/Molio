// B-042: a labor időpontjai helyi idő szerint; hang nélküli (szimulált) tételnél nincs minőség- / hangadat.
import { describe, expect, it } from 'vitest'
import { itemQualityText, localStamp, runLabel, type SetRun } from '../app/utils/labSet'
import { buildCsv, type LabTrial } from '../app/utils/labExport'

const trial = (o: Partial<LabTrial> = {}): LabTrial => ({ id: 'p1', at: '2026-12-04T12:34:00.000Z', ref: '', opts: { recognizer: 'whisper', promptStyle: 'rovid', vad: true, noise: true, resample: 'x', method: 'A' }, text: 'x', whisper: 'x', browser: '', used: 'whisper', fallback: false, garbage: false, reason: '', accW: null, accB: null, accUsed: null, level: 'ok', speech: 0, peak: 0, seconds: 0, ...o } as LabTrial)
const csvRow = (t: LabTrial) => { const [h, r] = buildCsv([t]).replace('﻿', '').split('\r\n'); const H = h!.split(';').map(x => JSON.parse(x)), R = r!.split(';').map(x => JSON.parse(x)); return (k: string) => R[H.indexOf(k)] }

describe('B-042', () => {
  it('helyi idő (Europe/Budapest), télen és nyáron', () => {
    expect(localStamp('2026-12-04T12:34:00.000Z')).toBe('2026-12-04 13:34')
    expect(localStamp('2026-07-01T22:10:00.000Z')).toBe('2026-07-02 00:10')
    const r = { id: 'f', at: '2026-12-04T12:34:00.000Z', recognizer: 'szimulator', method: 'A', version: 'demó v2.9', commit: '', tags: [], rows: [], ch: 90, data: 88, n: 1, errors: 0 } as SetRun
    expect(runLabel(r).startsWith('2026-12-04 13:34 · szimulátor')).toBe(true)
  })
  it('hang nélküli tétel minősége „–”', () => {
    expect(itemQualityText({ hasAudio: false, quality: { level: 'ok', speechRatio: 0, peak: 0, seconds: 0, speechDb: null, noiseDb: null } })).toBe('–')
    expect(itemQualityText({ hasAudio: true, quality: { level: 'ok', speechRatio: 0.5, peak: 0.4, seconds: 3.2, speechDb: -20, noiseDb: -50 } })).toBe('ok · 3.2 s · -20 / -50 dB')
  })
  it('CSV: szimulált sor hangadatai üresek, az időbélyeg UTC (Z) marad; felvételes sorban megvannak', () => {
    const s = csvRow(trial({ source: 'szimuláció' }))
    expect([s('hangerő-állapot'), s('beszéd-arány %'), s('csúcs')]).toEqual(['', '', ''])
    expect(s('időpont')).toBe('2026-12-04T12:34:00.000Z')
    const f = csvRow(trial({ speech: 0.5, peak: 0.42, seconds: 3 }))
    expect([f('hangerő-állapot'), f('beszéd-arány %'), f('csúcs')]).toEqual(['ok', '50', '0.42'])
  })
})
