// B-045 – gyorsút, regressziós teszt: a korábban (v2.10 helyőrző azonosítókkal) betöltött LF-tétel elvárt értékei a lista aktuális sorából.
import { describe, expect, it } from 'vitest'
import { defaultItems, defaultTypes } from '../app/utils/defaults'
import { DEFAULT_STATUS_DICT } from '../app/utils/parser'
import { buildVocab } from '../app/utils/dict/vocab'
import { lfFacts, lfItems, lfMetaOf, lfSetFacts, lfVerdict, mergeLf } from '../app/utils/lfSet'
import type { SetItem } from '../app/utils/labSet'

const items = defaultItems(), types = defaultTypes()
const ctx = { items, types, vocab: buildVocab({ items, types, statusDict: DEFAULT_STATUS_DICT }), statusDict: DEFAULT_STATUS_DICT }
/** régi (v2.10) formátumú LF-tétel: helyőrző azonosító az elvárt értékben, sum / sumExp nélkül */
function oldItem(id: string, facts: Record<string, string[]>): SetItem {
  const cur = lfItems('demó v2.10', '2026-12-04T10:00:00Z').find(i => i.lf!.id === id)!
  const { sumExp: _s, ...rest } = cur
  return { ...rest, ref: cur.ref, expected: lfSetFacts(facts), lf: { ...cur.lf!, facts, sum: undefined } } as SetItem
}

describe('B-045: régi formátumú LF-tételek elvárt értékei', () => {
  const old6 = oldItem('LF-006', { fogszám: ['36'], elvégzett: ['36:ideiglenes-tomes'] })
  const old9 = oldItem('LF-009', { elvégzett: ['panoramarontgen'] })
  const own = { ...lfItems('x')[0]!, id: 'k1', lf: undefined, ref: 'saját mondat', expected: lfSetFacts({ elvégzett: ['valami'] }) } as SetItem
  it('a régi tétel a tárolt (helyőrző) értékkel téves volt; a lista aktuális sorával ✓', () => {
    expect(lfVerdict(old9.lf!.facts, lfFacts(old9.ref, ctx)).verdict).not.toBe('✓')
    expect(lfVerdict(lfMetaOf(old9)!.facts, lfFacts(old9.ref, ctx)).verdict).toBe('✓')
    expect(lfVerdict(lfMetaOf(old6)!.facts, lfFacts(old6.ref, ctx)).verdict).toBe('✓')
    expect(lfMetaOf(old9)!.sum).toBeTruthy()
    expect(lfMetaOf(own)).toBeUndefined()
  })
  it('a betöltés frissíti a bent lévő LF-tételek elvárt értékeit, a felhasználói tételt és az LF-tétel szövegét nem', () => {
    const edited = { ...old6, ref: 'kézzel javított' }
    const m = mergeLf([own, edited, old9], lfItems('v2.11c'))
    expect(m.updated).toBe(2); expect(m.added).toBe(120) // v2.20: +36 (LF-087–122); v2.19b: +27 (3–10. pont, LF-053–079; a díjtétel-sorok LF-080–086); v2.19a: +7 (11. pont, LF-053–059); v2.12b: +4 parodontális sor, v2.12c: +4 (11. pont), v2.14: +4 (8. pont), v2.15: +1 (1. pont), v2.16: +1 (B-081), v2.17: +1 (B-083); expect(m.skipped).toBe(2)
    const e6 = m.list.find(i => i.id === 'lf-006')!, e9 = m.list.find(i => i.id === 'lf-009')!
    expect(e6.ref).toBe('kézzel javított')
    expect(e6.lf!.facts.elvégzett).toEqual(['36:ideigtomes']); expect(e6.expected.művelet).toEqual(['ideigtomes'])
    expect(e9.lf!.facts.elvégzett).toEqual(['opg']); expect(e9.sumExp).toBeTruthy()
    expect(m.list.find(i => i.id === 'k1')).toBe(own)
    // ismételt betöltés: nincs több frissítés
    expect(mergeLf(m.list, lfItems('v2.11c')).updated).toBe(0)
  })
  it('a teljes régi készlet frissítés után a jelenlegi lefedettséget adja (≥ 36 / 37)', () => {
    const m = mergeLf([old6, old9], lfItems('v2.11c'))
    const ok = m.list.filter(i => lfVerdict(i.lf!.facts, lfFacts(i.whisper || i.ref, ctx)).verdict === '✓').length
    expect(ok).toBeGreaterThanOrEqual(36)
  })
})
