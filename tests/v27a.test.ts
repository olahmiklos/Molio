// v2.7a: hangperc alapú keret-becslés (3. pont kiegészítése), napi összevetés
import { describe, expect, it } from 'vitest'
import { dailyDiff, estimateNeurons, WHISPER_NEURONS_PER_MIN, ESTIMATE_LABEL } from '../app/utils/labCost'
import { buildCsv, trialDay, trialNeurons, type LabTrial } from '../app/utils/labExport'

const t = (o: Partial<LabTrial> = {}): LabTrial => ({ id: 'p1', at: '2026-12-01T10:00:00Z', ref: 'x', opts: { recognizer: 'whisper', promptStyle: 'mondat', vad: true, noise: true, resample: 'uj', method: 'A' }, text: 'x', whisper: 'x', browser: 'x', used: 'whisper', fallback: false, garbage: false, reason: '', accW: 100, accB: 100, accUsed: 100, level: 'ok', speech: 0.5, peak: 0.5, seconds: 60, ...o })
describe('keret-becslés hangperc alapján', () => {
  it('egy perc = a díjszabás szerinti neuron, hívásonként szorozva', () => {
    expect(WHISPER_NEURONS_PER_MIN).toBe(46.63)
    expect(estimateNeurons(60)).toBe(46.63); expect(estimateNeurons(30)).toBe(23.32); expect(estimateNeurons(30, 3)).toBe(69.94); expect(estimateNeurons(0)).toBe(0)
  })
  it('az export a becslést jelöléssel, a Worker értékét összevetésként adja', () => {
    const csv = buildCsv([t()]); const [h, r] = csv.slice(1).split('\r\n').map(l => l.slice(1, -1).split('";"'))
    const col = (n: string) => r![h!.indexOf(n)]
    expect(col('keret neuron (becsült)')).toBe('46.63'); expect(col('keret becslés módja')).toBe(ESTIMATE_LABEL); expect(h).toContain('keret neuron (Worker könyvelt, összevetés)')
    expect(trialNeurons(t({ seconds: 0 }))).toBeNull(); expect(trialDay(t())).toBe('2026-12-01')
  })
  it('napi eltérés', () => { expect(dailyDiff(80, 100)).toEqual({ diff: -20, pct: -20 }); expect(dailyDiff(5, 0).pct).toBeNull() })
})
