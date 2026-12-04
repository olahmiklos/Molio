// B-043: Futtatások összevetése – az összesített Δ csak a közös tételekből; közös tétel nélkül nem összevethető; a választóban a tételszám.
import { describe, expect, it } from 'vitest'
import { compareRuns, emptyFacts, runOption, type RunRow, type SetItem, type SetRun } from '../app/utils/labSet'

const item = (id: string): SetItem => ({ id, createdAt: '2026-12-04T09:00:00Z', ref: id, kind: 'sajat', secNo: null, expected: emptyFacts(), tags: [], quality: { level: 'ok', speechRatio: 0, peak: 0, seconds: 0, speechDb: null, noiseDb: null }, whisper: '', browser: '', hasAudio: false, device: '', version: 'demó v2.9' })
const run = (id: string, rows: [string, number | null, number | null, string?][], recognizer: SetRun['recognizer'] = 'szimulator'): SetRun => {
  const rr: RunRow[] = rows.map(([itemId, ch, data, error]) => ({ itemId, whisper: '', text: 'x', ch, data, ...(error ? { error } : {}) }))
  const ok = rr.filter(r => !r.error), avg = (l: (number | null)[]) => { const v = l.filter((x): x is number => x !== null); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null }
  return { id, at: '2026-12-04T12:34:00Z', recognizer, method: 'A', version: 'demó v2.9', commit: '', tags: [], rows: rr, ch: avg(ok.map(r => r.ch)), data: avg(ok.map(r => r.data)), n: rr.length, errors: rr.length - ok.length }
}
const pct = (x: number | null | undefined) => (x === null || x === undefined ? '–' : x + '%')

describe('B-043: futtatások összevetése', () => {
  it('a hibalap esete: különböző tételhalmaz, nincs közös tétel → nincs Δ', () => {
    const items = [item('sim'), item('rec')]
    const c = compareRuns(run('a', [['sim', 90, 88]]), run('b', [['rec', 78, 100]], 'whisper'), items)
    expect(c.sum.common).toBe(0); expect(c.dCh).toBeNull(); expect(c.dData).toBeNull()
    expect(c.rows).toHaveLength(2); expect(c.rows.every(r => r.dCh === null && r.dData === null)).toBe(true)
  })
  it('részben közös tételek: az összesítés csak a közösekből', () => {
    const items = [item('a'), item('b'), item('c')]
    const c = compareRuns(run('x', [['a', 80, 100], ['b', 60, 50]]), run('y', [['a', 90, 100], ['c', 10, 0]]), items)
    expect(c.sum).toEqual({ common: 1, aCh: 80, bCh: 90, aData: 100, bData: 100 })
    expect(c.dCh).toBe(10); expect(c.dData).toBe(0)
  })
  it('a hibás (Worker-hiba) sor nem közös tétel', () => {
    const items = [item('a'), item('b')]
    const c = compareRuns(run('x', [['a', 80, 100], ['b', 60, 50]]), run('y', [['a', null, null, 'időtúllépés'], ['b', 70, 100]]), items)
    expect(c.sum.common).toBe(1); expect(c.dCh).toBe(10); expect(c.dData).toBe(50)
  })
  it('azonos tételhalmaz: a futtatás-átlagokkal egyező Δ', () => {
    const items = [item('a'), item('b')]
    const c = compareRuns(run('x', [['a', 80, 100], ['b', 60, 0]]), run('y', [['a', 80, 100], ['b', 90, 100]]), items)
    expect(c.sum.common).toBe(2); expect(c.dCh).toBe(15); expect(c.dData).toBe(50)
  })
  it('a választó címkéje a tételszámot is mutatja', () => {
    const o = runOption(run('x', [['a', 90, 88]]), pct)
    expect(o).toContain('· 1 tétel (90% / 88%)'); expect(o.startsWith('2026-12-04 13:34 · szimulátor')).toBe(true)
  })
})
