// B-027 (spec v2.7 2. pont): betűszintű egyezés az értelmetlenség-vizsgálatban (küszöb 60%), „fog” + számnév szóhatár-javítás
import { describe, expect, it } from 'vitest'
import { charRatio, charAccuracy, whisperVerdict, CHAR_THRESHOLD } from '../app/utils/dict/quality'
import { applyBase, splitFogNumber } from '../app/utils/dict/base'
import { numberWord } from '../app/utils/dict/numbers'
import { decideText } from '../app/utils/v26'
import { norm } from '../app/utils/dates'

const WH = 'Fogharmínshat, Fogharmínshatós, Fogharmínshat, Jókfemthatós.'
const BR = 'Fok 36 fok, 36-os fok, 36 jobb fent 6-os'
const REF = 'Fog harminchat. Fog 36-os. Fog harminc-hat. Jobb fent hatos.'

describe('számnév', () => {
  it('numberWord', () => {
    expect(numberWord(36)).toBe('harminchat'); expect(numberWord(12)).toBe('tizenketto'); expect(numberWord(20)).toBe('husz'); expect(numberWord(21)).toBe('huszonegy'); expect(numberWord('3.6')).toBe('harom egesz hat'); expect(numberWord(120)).toBe('120')
  })
})
describe('betűszintű egyezés', () => {
  it('a számjegyes és a kimondott alak azonos', () => { expect(charRatio('Fog 36-os', 'fog harminchatos')).toBe(1) })
  it('az egybeírt, hangzásra jó Whisper-szöveg betűszinten a küszöb fölött van', () => {
    expect(charRatio(WH, BR)!).toBeGreaterThanOrEqual(CHAR_THRESHOLD)
    expect(charAccuracy(REF, WH)!).toBeGreaterThan(0.75)
  })
  it('a mért esetben a Whisper nem értelmetlen, nincs tartalékra váltás (szavankénti 0%)', () => {
    const v = whisperVerdict(WH, BR, 6)
    expect(v.ratio).toBe(0); expect(v.usable).toBe(true); expect(v.reason).toMatch(/betűszinten \d+%/)
    expect(decideText({ runs: [WH], browser: BR, method: 'A', seconds: 6, fallback: true }).wouldFallback).toBe(false)
  })
  it('a valóban értelmetlen szöveg továbbra is tartalékra kerül', () => {
    for (const g of ['Köszönöm a figyelmet.', 'Feliratozta az amara.org közösség', 'Fogarnítsat, fogarnítsatós']) expect(whisperVerdict(g, BR, 6).usable).toBe(false)
  })
})
describe('szóhatár-javítás: „fog” + számnév', () => {
  it('szétbontja és kijavítja a torzult számnevet, a ragot megtartja', () => {
    const r = splitFogNumber(norm(WH))
    expect(r.text).toContain('fog harminchat,'); expect(r.text).toContain('fog harminchatos,')
    expect(r.hits).toHaveLength(3)
  })
  it('az alapszótár-lépésben is lefut, és a lépések között látszik', () => {
    const b = applyBase(norm('Fogharmínshat extrakció'))
    expect(b.hits.some(h => h.from === 'fogharminshat')).toBe(true)
  })
  it('nem bántja a „fog”-gal kezdődő szakszavakat', () => {
    for (const w of ['fogat', 'fogkoeltavolitas', 'foghuzas', 'fogszabalyozo', 'fogseged', 'fogsor', 'fogkefe']) expect(splitFogNumber(w).text).toBe(w)
  })
  it('csak fogszámra (FDI) bont', () => {
    expect(splitFogNumber('fogtizenegyes').text).toBe('fog tizenegyes')
    expect(splitFogNumber('fogkilencvenkilenc').text).toBe('fogkilencvenkilenc')
  })
})
