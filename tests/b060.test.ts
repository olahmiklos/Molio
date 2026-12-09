// B-060 – gyorsút, regressziós teszt: a 30 napon belüli sikertelen sterilizálási ciklus az alapnézetben mindig látszik.
import { describe, expect, it } from 'vitest'
import { recentCycles } from '../app/utils/v212b'

describe('B-060: sikertelen ciklus az alapnézetben', () => {
  const t0 = '2026-12-09'
  const list = [
    { id: 'a', date: '2026-12-08', ok: true },
    { id: 'b', date: '2026-11-25', ok: false }, // 14 napos, sikertelen → alapnézet
    { id: 'c', date: '2026-11-25', ok: true }, // 14 napos, rendben → Továbbiak
    { id: 'd', date: '2026-11-01', ok: false }, // 38 napos, sikertelen → Továbbiak
  ]
  it('a 7 napnál régebbi, de 30 napon belüli sikertelen ciklus a recent listában van, a sorrend megmarad', () => {
    const r = recentCycles(list, t0)
    expect(r.recent.map(c => c.id)).toEqual(['a', 'b'])
    expect(r.older.map(c => c.id)).toEqual(['c', 'd'])
  })
  it('ha csak régi sikertelen ciklus van, az alapnézet nem üres', () => {
    expect(recentCycles([{ date: '2026-11-20', ok: false }, { date: '2026-11-20', ok: true }], t0).recent).toHaveLength(1)
  })
})
