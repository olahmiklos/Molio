import { describe, expect, it } from 'vitest'
import { defaultItems, defaultTypes } from '../app/utils/defaults'
import { DEFAULT_STATUS_DICT } from '../app/utils/parser'
import { buildVocab } from '../app/utils/dict/vocab'
import { lfFacts } from '../app/utils/lfSet'
import { fmtEditAt } from '../app/utils/dates'

const items = defaultItems(), types = defaultTypes()
const ctx = { items, types, vocab: buildVocab({ items, types, statusDict: DEFAULT_STATUS_DICT }), statusDict: DEFAULT_STATUS_DICT }

describe('B-149: „korona ragasztása” = korona rögzítése', () => {
  for (const t of ['36-os korona ragasztása.', '36-os korona ragasztás Fuji pluszsal.', '36-os koronát ragasztottam.', '36-os cirkónium korona ragasztása.']) {
    it(t, () => {
      const f = lfFacts(t, ctx)
      expect(f.elvégzett).toEqual(['36:cementezes'])
      expect(f.állapot || []).toEqual([])
    })
  }
  it('az ideiglenes korona ragasztása nem végleges rögzítés', () => {
    expect(lfFacts('36-os ideiglenes korona ragasztása.', ctx).elvégzett).not.toContain('36:cementezes')
  })
})

describe('B-151: az „Utólag módosítva” időpontja helyi idő szerint', () => {
  const local = (iso: string) => { const d = new Date(iso); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` }
  it('új (ISO) és régi, UTC szerint mentett Tisztázandó-bejegyzés', () => {
    for (const at of ['2026-12-21T17:23:00.000Z', '2026-12-21 17:23']) expect(fmtEditAt({ at, note: 'Orvos jóváhagyta' })).toBe(`2026. dec. 21. ${local('2026-12-21T17:23:00Z')}`)
  })
  it('a helyi idővel mentett utólagos szerkesztés nem tolódik', () => {
    expect(fmtEditAt({ at: '2026-12-21 17:23', note: 'Utólagos módosítás' })).toBe('2026. dec. 21. 17:23')
  })
})
