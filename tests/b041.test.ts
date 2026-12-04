// B-041: egybeírt „kompozittömés” → művelet tömés + anyag kompozit; az elvárt adat számítása ugyanígy; az alapmennyiség (1) nem téves, ha az elvárt szöveg nem mond mennyiséget.
import { describe, expect, it } from 'vitest'
import { defaultItems, defaultTypes } from '../app/utils/defaults'
import { DEFAULT_STATUS_DICT, analyze } from '../app/utils/parser'
import { buildVocab } from '../app/utils/dict/vocab'
import { facts } from '../app/utils/dict/train'
import { splitMaterialCompounds } from '../app/utils/dict/base'
import { simulate } from '../app/utils/v28b'
import { buildResultView, headlineText, isDefaultQty } from '../app/utils/labResult'
import { catStats } from '../app/utils/labExport'

const items = defaultItems(), types = defaultTypes()
const vocab = buildVocab({ items, types, statusDict: DEFAULT_STATUS_DICT })
const ctx = { items, types, vocab }
const F = (t: string) => facts(t, ctx)
const lists = (t: string) => F(t) as unknown as Record<string, string[]>

describe('B-041: egybeírt anyag + művelet összetétel', () => {
  it('kompozittömés, üvegionomertömés szétválasztva; a „gyökértömés” nem', () => {
    expect(splitMaterialCompounds('fog 25 mo kompozittomes').text).toBe('fog 25 mo kompozit tomes')
    expect(splitMaterialCompounds('uvegionomertomes es amalgamtomest').text).toBe('uvegionomer tomes es amalgam tomest')
    expect(splitMaterialCompounds('gyokertomes kompozit').text).toBe('gyokertomes kompozit')
    expect(splitMaterialCompounds('kompozittom').text).toBe('kompozittom')
  })
  it('„kompozittömés” → művelet tömés, anyag kompozit, mennyiség nélkül', () => {
    const f = F('Fog huszonöt, emmó kompozittömés.')
    expect(f.művelet).toEqual(['tomes']); expect(f.anyag).toEqual(['komp']); expect(f.mennyiség).toEqual([])
    const g = F('Fog 25, MO üvegionomertömés.')
    expect(g.művelet).toEqual(['tomes'])
  })
  it('az elvárt „kompozit tömés” ugyanígy értelmeződik (anyag kompozit)', () => {
    const f = F('Fog 25, MO kompozit tömés.')
    expect(f.művelet).toEqual(['tomes']); expect(f.anyag).toEqual(['komp']); expect(f.mennyiség).toEqual([])
  })
  it('a kezelés értelmezése (qty) nem változik: a „kompozit tömés” nem ad külön anyagmennyiséget', () => {
    const r = analyze('fog 25 mo kompozit tomes', { items, types })
    expect(r.qty).toEqual({}); expect(r.typeMat).toEqual(['komp'])
  })
  it('a hibalap szimulációja: fogászati adat 100%, téves és hiányzó nincs', () => {
    const ref = 'Fog 25, MO kompozit tömés. Fog 16, MOD kompozit tömés.'
    const w = 'Fog huszonöt, emmó kompozittömés. Fog tizenhat, emmódét kompozittömés.'
    const r = simulate({ whisper: w, browser: '', method: 'A', fallback: false, facts: F })
    const v = buildResultView(lists(ref), lists(r.text))
    expect(v.pct).toBe(100); expect(v.wrongText).toBe(''); expect(v.missingText).toBe('')
    expect(headlineText(v, true)).toBe('minden elvárt adat kijött')
    expect(catStats(F(ref), F(r.text)).pct).toBe(100)
  })
  it('az alapmennyiség (1) nem téves, ha az elvárt szöveg nem mond mennyiséget; eltérő mondott mennyiség igen', () => {
    expect(isDefaultQty('komp=1', [])).toBe(true)
    expect(isDefaultQty('komp=1', ['komp=2'])).toBe(false)
    expect(isDefaultQty('komp=3', [])).toBe(false)
    const v = buildResultView(lists('Fog 36, kompozit tömés.'), lists('Fog 36, kompozit.'))
    expect(v.rows.find(r => r.cat === 'mennyiség')?.wrong).toEqual([])
    const v2 = buildResultView(lists('Polírpaszta két darab.'), lists('Polírpaszta.'))
    expect(v2.wrongText).toContain('polir=1')
  })
})
