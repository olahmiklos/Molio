// v2.7c: gyűjtő v2.7 5. pont – rövidítés-név és katalógustétel ütközése (a v2.4 15. pont hiányzó része)
import { describe, expect, it } from 'vitest'
import { ASK_GAP, findMacros, nameSimilar, resolveSources, type Macro } from '../app/utils/dict/macro'
import { preprocess, type PersonalRule } from '../app/utils/dict/pipeline'
import { defaultItems, defaultTypes } from '../app/utils/defaults'
import type { TreatmentType } from '../app/utils/types'

const def = { types: defaultTypes(), items: defaultItems() }
// saját katalógus: „Kontroll vizsgálat” kezelés
const kv = { ...def.types.find(t => t.id === 'kontroll')!, id: 'kv', name: 'Kontroll vizsgálat', kw: [] } as TreatmentType
const ctx = { types: [kv, ...def.types.filter(t => t.id !== 'kontroll')], items: def.items }
const mk = (name: string, id = 'm1'): Macro => ({ id, name, aliases: [], lines: [{ kind: 'type', id: 'kv' }, { kind: 'type', id: 'fogko' }, { kind: 'mat', id: def.items[0]!.id, qty: 1 }], active: true, uses: 0, lastUsed: '', created: '' })

describe('v2.7 5. pont – diktáláskor a sorrend', () => {
  it('(a) pontos rövidítés-név → rövidítés', () => {
    const r = findMacros('szokasos kontroll a 36-osra', [mk('szokasos kontroll')], ctx)
    expect(r.hits.map(h => h.name)).toEqual(['szokasos kontroll'])
    expect(r.conflicts).toEqual([])
  })
  it('(b) pontos katalógus-egyezés → tétel (a hasonló rövidítés nem nyer, de átváltható)', () => {
    const r = findMacros('kontroll vizsgalat', [mk('kontroll vizsgalas')], ctx)
    expect(r.hits).toEqual([])
    expect(r.conflicts[0]).toMatchObject({ chosen: 'item', ask: false, itemId: 'kv', macroName: 'kontroll vizsgalas' })
  })
  it('(c) csak hasonlóság: a hosszabb (több egyező szó) egyezés nyer', () => {
    const r = findMacros('szokasus kontroll', [mk('szokasos kontroll')], ctx)
    expect(r.hits.map(h => h.name)).toEqual(['szokasos kontroll'])
    expect(r.conflicts[0]).toMatchObject({ chosen: 'macro', ask: false })
  })
  it('(d) 10 százalékpontnál kisebb különbség → egyetlen kérdés, alapértelmezés a rövidítés', () => {
    const r = findMacros('kontroll vizsgala', [mk('kontroll vizsga')], ctx)
    const c = r.conflicts[0]!
    expect(c.ask).toBe(true)
    expect(Math.abs(c.macroScore - c.itemScore)).toBeLessThan(ASK_GAP)
    expect(c.chosen).toBe('macro')
    expect(r.hits.map(h => h.name)).toEqual(['kontroll vizsga'])
    expect(c).toMatchObject({ itemLabel: 'Kontroll vizsgálat', count: 3 })
  })
  it('a tanult választás (személyes szabály) után ugyanerre a kifejezésre nincs kérdés', () => {
    const rule = (to: string): PersonalRule => ({ id: 'r1', from: 'kontroll vizsgala', to, active: true, source: 'javitas', created: '', scope: 'szemely', cat: 'rövidítés' })
    const asMacro = findMacros(preprocess('kontroll vizsgala', { personal: [rule('kontroll vizsga')] }).text, [mk('kontroll vizsga')], ctx)
    expect(asMacro.conflicts.some(c => c.ask)).toBe(false)
    expect(asMacro.hits.map(h => h.name)).toEqual(['kontroll vizsga'])
    const asItem = findMacros(preprocess('kontroll vizsgala', { personal: [rule('Kontroll vizsgálat')] }).text, [mk('kontroll vizsga')], ctx)
    expect(asItem.conflicts.some(c => c.ask)).toBe(false)
    expect(asItem.hits).toEqual([])
  })
  it('katalógustétel nélkül nincs ütközés-jelölés', () => {
    expect(resolveSources('reggeli csomog', [mk('reggeli csomag')], ctx)).toEqual({ text: 'reggeli csomag', conflicts: [] })
  })
})

describe('v2.7 5. pont – mentéskori névellenőrzés', () => {
  it('hasonló név → figyelmeztetés és névjavaslat; eltérő név → nincs', () => {
    expect(nameSimilar('szokásos kontroll', ctx, [])).toMatch(/^Hasonlít erre: Kontroll vizsgálat – diktáláskor összekeveredhet\. Javaslat: „szokásos kontroll csomag”/)
    expect(nameSimilar('reggeli csomag', ctx, [])).toBeNull()
    expect(nameSimilar('reggeli csomog', ctx, [mk('reggeli csomag', 'm2')])).toMatch(/reggeli csomag \(rövidítés\)/)
  })
})
