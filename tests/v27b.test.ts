// v2.7b: gyűjtő v2.7 4. pont – a rag nélküli fogszám („fog 36”, „fog harminchat”) is fogszám
import { describe, expect, it } from 'vitest'
import { analyze, analyzeItems, findTeeth, tokenize } from '../app/utils/parser'
import { preprocess } from '../app/utils/dict/pipeline'
import { splitFogNumber } from '../app/utils/dict/base'
import { dataAccuracy } from '../app/utils/v26'
import { clauseWithTooth } from '../app/utils/dict/interp'
import { seed } from '../app/utils/seed'
import { norm } from '../app/utils/dates'
import { RELEASE_SHORT, VERSION_BADGE } from '../app/utils/meta'

const db = seed()
const ctx = { types: db.types, items: db.items }
const teeth = (s: string) => analyze(preprocess(s).text, ctx).teeth

describe('4. pont 1.: „fog” mellett rag nélkül, számjeggyel és betűvel', () => {
  it('fog 36, fog harminchat, fog harminc hat, 36 fog, harminchat fog', () => {
    for (const s of ['fog 36', 'Fog harminchat', 'fog harminc hat', 'Fog harminc-hat.', '36 fog', 'harminchat fog', 'a fog 36, okkluzális tömés', 'fogon 36', 'tejfog 55']) expect(teeth(s), s).toEqual([s === 'tejfog 55' ? 55 : 36])
  })
  it('a parser előfeldolgozás nélkül is felismeri', () => {
    expect(findTeeth(tokenize('fog 36')).map(m => m.n)).toEqual([36])
    expect(findTeeth(tokenize('fog harminchat')).map(m => m.n)).toEqual([36])
    expect(findTeeth(tokenize('harminchat fog')).map(m => m.n)).toEqual([36])
  })
  it('a fogszámhoz a felszín is hozzátartozik', () => {
    expect(analyze(preprocess('a fog 36, okkluzális tömés').text, ctx).surfaces['36']).toEqual(['O'])
  })
})
describe('4. pont 2–3.: csak érvényes FDI-szám; mennyiség', () => {
  it('két fog, fog 2, fog 19, fog 99 – nem fogszám', () => {
    for (const s of ['két fog', 'fog 2', 'fog 19', 'fog 99', 'fog kilencvenkilenc']) expect(teeth(s), s).toEqual([])
  })
  it('fogkő, foghúzás szó nem „fog” szó', () => {
    expect(teeth('fogkő eltávolítás')).toEqual([])
    expect(findTeeth(tokenize('fogko 36')).map(m => m.n)).toEqual([])
  })
  it('tampon 36: anyag mellett, „fog” nélkül nem fogszám; tampon 3 mennyiség', () => {
    expect(teeth('tampon 36')).toEqual([])
    const r = analyze(preprocess('tampon 3').text, ctx)
    expect(r.teeth).toEqual([]); expect(Object.values(r.qty)).toContain(3)
  })
  it('„fog 36” anyag mellett is fogszám (közvetlenül a „fog” szóhoz tartozik)', () => {
    expect(teeth('fog 36, tampon 3')).toEqual([36])
  })
})
describe('eldöntött kérdés: „fog” szó nélküli szám művelet / felszín mellett', () => {
  it('„36, okkluzális tömés” → 36; „foghúzás 46” → 46', () => {
    expect(teeth('36, okkluzális tömés')).toEqual([36])
    expect(teeth('foghúzás 46')).toEqual([46])
    expect(analyzeItems(preprocess('foghúzás 46').text, ctx).done.some(d => d.tooth === 46)).toBe(true)
  })
  it('mértékegység, időtartam, anyag mellett nem fogszám', () => {
    for (const s of ['kontroll 14 nap múlva', 'érzéstelenítés 18 ml', 'tömés, 36 darab tampon']) expect(teeth(s), s).toEqual([])
  })
})
describe('4. pont 4.: szóhatár-javítás számjegyre', () => {
  it('Fogharmínshat → fog 36; Fogharmínshatós → fog 36-os', () => {
    expect(splitFogNumber(norm('Fogharmínshat')).text).toBe('fog 36')
    expect(splitFogNumber(norm('Fogharmínshatós')).text).toBe('fog 36-os')
    expect(teeth('Fogharmínshat, Fogharmínshatós')).toEqual([36])
  })
})
describe('4. pont 5–6.: tanulási lánc, mérés', () => {
  it('a művelet-szabály mondatrésze rag nélküli fogszámmal is megvan', () => {
    expect(clauseWithTooth(preprocess('Fog 36, kérek öt tampont.').text, 36)).toBeTruthy()
  })
  it('a betanítás 1. szakaszának soraiból 36 jön ki, a fogászati adat 100%', () => {
    for (const s of ['Fog harminchat.', 'Fog 36-os.', 'Fog harminc-hat.', 'Jobb fent hatos.']) expect(teeth(s), s).toEqual([s.startsWith('Jobb') ? 16 : 36])
    expect(dataAccuracy('Fog harminchat. Fog 36-os. Fog harminc-hat.', 'Fogharmínshat, Fogharmínshatós, Fogharmínshat')).toBe(1)
  })
})
describe('verziójelzés', () => {
  it('Demó v2.12c', () => { expect(RELEASE_SHORT).toBe('v2.12c'); expect(VERSION_BADGE).toMatch(/^Demó v2\.12c · gyűjtő 2\.12/) })
})
