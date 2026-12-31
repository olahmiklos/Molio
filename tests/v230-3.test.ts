// Demó v2.30 – gyűjtő v2.30 3. pont: a tanult javítások exportja (egy fájl, JSON séma + CSV, helyi + központi összefésülés ágak szerint)
import { describe, expect, it } from 'vitest'
import { buildExport, exportCsv, exportName, exportRows, validateExport, type ExportInput } from '../app/utils/v230'
import type { PersonalRule } from '../app/utils/dict/pipeline'
import type { InterpRule } from '../app/utils/dict/interp'

const P = (x: Partial<PersonalRule>): PersonalRule => ({ id: 'p' + Math.random(), from: 'kopozit', to: 'kompozit', active: true, source: 'javitas', created: '2026-12-20T10:00:00Z', scope: 'rendelo', cat: 'anyag', stage: 'auto', count: 2, uses: 3, corrected: 1, lastUsed: '2026-12-30T10:00:00Z', ...x })
const I = (x: Partial<InterpRule>): InterpRule => ({ id: 'i1', phrase: 'egy kapszula', cat: 'mennyiség', item: 'komp', qty: 1, active: true, created: '2026-12-21T10:00:00Z', source: 'javitas', scope: 'rendelo', uses: 1, corrected: 0, from: 'egy kapszula', to: 'Kompozit 1 db', ...x })
const base = (x: Partial<ExportInput> = {}): ExportInput => ({
  personal: [P({}), P({ from: 'harminchat', to: '36', cat: 'fogszám', scope: 'szemely', stage: 'javaslat', source: 'betanitas' }), P({ from: 'gyökér töltés', to: 'gyökértömés', cat: 'művelet', active: false, stage: 'felfuggesztve' }), P({ from: 'Kiss Anna', to: 'Kis anna' })],
  interp: [I({})],
  answers: [{ id: 'a1', key: 'fog|tejfog eltavolitasa', qtype: 'fog', heard: 'tejfog eltávolítása', answer: '75', label: '75', count: 2, stage: 'auto', created: '2026-12-29T09:00:00Z', uses: 1 }],
  central: [
    { branch: 'teszt', device: 'abc', at: '2026-12-22T10:00:00Z', rules: [{ from: 'kopozit', to: 'kompozit', cat: 'anyag', stage: 'auto', count: 2 }] },
    { branch: 'main', device: 'xyz', at: '2026-12-23T10:00:00Z', rules: [{ from: 'kopozit', to: 'kompozit', cat: 'anyag', stage: 'auto', count: 2 }, { from: 'amalgán', to: 'amalgám', cat: 'anyag', stage: 'javaslat' }] },
  ],
  branch: 'teszt', device: 'dev1', user: 'Demó felhasználó', demoVersion: 'v2.30', now: '2026-12-31T09:00:00Z', ...x })

describe('v2.30 3. pont – tanult javítások exportja', () => {
  it('1., 3.: minden szabály egy listában, ismétlődés nélkül; a teszt és a main ág sorai külön; a személynév kimarad', () => {
    const r = exportRows(base())
    // helyi: kompozit, 36, gyökértömés (visszavont), interp, válasz = 5 (a személynév nem) + main: kompozit, amalgám = 7; a teszt ági központi kompozit = a helyi
    expect(r).toHaveLength(7)
    expect(r.filter(x => x.hallott === 'kopozit').map(x => x.ag).sort()).toEqual(['main', 'teszt'])
    expect(r.some(x => /Kiss/.test(x.hallott))).toBe(false)
    const k = r.find(x => x.hallott === 'kopozit' && x.ag === 'teszt')!
    expect(k).toMatchObject({ kategoria: 'anyag', hatokor: 'rendelői közös', allapot: 'automatikus szabály', forras: 'kézi javítás', lefutott: 3, javitva: 1, letrehozva: '2026-12-20', utolsoHasznalat: '2026-12-30' })
    expect(r.find(x => x.hallott === 'harminchat')).toMatchObject({ kategoria: 'fogszám', hatokor: 'személyes kiejtés', allapot: 'javaslat', forras: 'betanítás' })
    expect(r.find(x => x.hallott === 'gyökér töltés')!.allapot).toBe('visszavont')
    expect(r.find(x => x.forras === 'kérdésre adott válasz')).toMatchObject({ kategoria: 'kérdésre adott válasz', helyes: '75' })
  })
  it('6.: az export a mentett szabályok számával egyező sort ad, és a JSON a sémának megfelel', () => {
    const f = buildExport(base({ central: [] }))
    expect(f.sorok).toBe(5); expect(f.szabalyok).toHaveLength(5)
    expect(validateExport(JSON.parse(JSON.stringify(f)))).toEqual([])
    expect(validateExport({ ...f, sorok: 9 })).toContain('sorok')
    expect(validateExport({ ...f, szabalyok: [{ ...f.szabalyok[0], mondat: 'teljes mondat' }], sorok: 1 }).join()).toMatch(/ismeretlen mező/)
  })
  it('2.: a fejlécben séma- és demóverzió; a CSV pontosvesszős, UTF-8 BOM-os, ugyanannyi sorral; a fájlnévben ág és dátum', () => {
    const f = buildExport(base())
    expect(f).toMatchObject({ sema: 'molio.tanult-javitasok', semaVerzio: 1, demoVerzio: 'v2.30', ag: 'teszt', kozponti: 'elérhető' })
    const c = exportCsv(f), lines = c.trim().split('\r\n')
    expect(c.startsWith('\ufeff')).toBe(true)
    expect(lines).toHaveLength(2 + f.sorok)
    expect(lines[1]!.split(';')).toHaveLength(13)
    expect(exportName(f, 'json')).toBe('molio-tanult-javitasok_teszt_2026-12-31.json')
    expect(exportName(f, 'csv')).toBe('molio-tanult-javitasok_teszt_2026-12-31.csv')
  })
  it('3.: ha a központi tároló nem érhető el, a fájl csak a helyi szabályokat tartalmazza, és a fejléc jelzi', () => {
    const f = buildExport(base({ central: null }))
    expect(f.kozponti).toBe('nem elérhető'); expect(f.megjegyzes).toMatch(/csak .*helyi/)
    expect(f.szabalyok.every(r => r.ag === 'teszt')).toBe(true)
    expect(validateExport(f)).toEqual([])
  })
  it('4.: csak a javított részlet – teljes mondat, hang nincs a fájlban', () => {
    const s = JSON.stringify(buildExport(base()))
    expect(s).not.toMatch(/audio|hang"|mondat"|raw/)
  })
})
