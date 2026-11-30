// B-023, B-024 (spec v2.7 1. pont): a módszer a tartalékra váltás előtt fut; a vizsgálat a Whisper nyers szövegét minősíti; C legalább 2 futtatás
import { describe, expect, it } from 'vitest'
import { clampRuns, decideText } from '../app/utils/v26'

// a 2026-11-30-i mérés 1. szakasza (molio-proba-naplo_7.csv), az A próba valóban értelmetlen Whisper-szövege
// (a B/B+C „Fogharmínshat…” szövege a B-027 javítása óta betűszinten használható – lásd b027.test.ts)
const WH = 'Fogarnítsat, fogarnítsatós, fogarnítsat, jókfemthatós.'
const BR = 'Fok 36 fok, 36-os fok, 36 jobb fent 6-os'

describe('B-023: a módszer kimenete mindig elkészül, a tartalék előtt', () => {
  it('tartalék ki: a négy módszer kimenete nem mind a böngészőé, és jelzi, hogy tartalék lett volna', () => {
    const outs = (['A', 'B', 'C', 'BC'] as const).map(m => decideText({ runs: m === 'C' || m === 'BC' ? [WH, WH.replace('Jók', 'Jobb'), WH] : [WH], browser: BR, method: m, seconds: 6, fallback: false }))
    outs.forEach(d => { expect(d.wouldFallback).toBe(true); expect(d.overridden).toBe(false); expect(d.text).toBe(d.methodOut.trim()); expect(d.pick).toMatch(/tartalék lett volna/) })
    expect(outs.find(d => d.text !== BR)).toBeTruthy()
    expect(outs[2]!.text).toBe(WH) // C: Whisper-átirat
  })
  it('tartalék be (main ág): a végső szöveg a böngészőé, a módszer kimenete naplózva, a felülírás jelezve', () => {
    const d = decideText({ runs: [WH], browser: BR, method: 'B', seconds: 6, fallback: true })
    expect(d.text).toBe(BR); expect(d.recognizer).toBe('browser')
    expect(d.methodOut).toBeTruthy(); expect(d.pick).toMatch(/^B: \d+ szó a böngészőből.*tartalék lett:/)
  })
  it('a vizsgálat a Whisper nyers szövegét minősíti, nem az összefésültet', () => {
    const d = decideText({ runs: [WH], browser: BR, method: 'B', seconds: 6, fallback: false })
    expect(d.verdict.usable).toBe(false) // az összefésült szöveg a böngésző szavai miatt átmenne – a döntés szerint nem az számít
  })
  it('használható Whisper-szövegnél a régi működés: A a jobbikat választja, a választás oka kitöltve', () => {
    const d = decideText({ runs: ['Fog 36, extrakció.'], browser: 'Fok 36 extrakció', method: 'A', seconds: 3, fallback: true })
    expect(d.wouldFallback).toBe(false); expect(d.recognizer).toBe('whisper'); expect(d.pick).toMatch(/^A: .*tartalék nem kell/)
  })
  it('nincs böngészős szöveg: a módszer nem bukik el, az ok kitöltve', () => {
    const d = decideText({ runs: ['Fog 36, extrakció.'], browser: '', method: 'B', seconds: 3, fallback: false })
    expect(d.text).toBe('Fog 36, extrakció.'); expect(d.pick).toMatch(/nincs mit összefésülni/)
  })
  it('üres Whisper és üres böngésző: nincs szöveg', () => {
    expect(decideText({ runs: [''], browser: '', method: 'A', seconds: 3, fallback: true }).recognizer).toBe('none')
  })
})

describe('B-024: a C legalább 2, alapból 3, legfeljebb 5 futtatás', () => {
  it('clampRuns', () => {
    expect(clampRuns(1)).toBe(2); expect(clampRuns(undefined)).toBe(3); expect(clampRuns(3)).toBe(3); expect(clampRuns(9)).toBe(5)
  })
  it('a C oka megadja a futtatások és a különböző szövegek számát, a sikertelent is', () => {
    const d = decideText({ runs: ['Fog 36 extrakció', 'Fog 36 extrakció', ''], browser: 'Fok 36 extrakció', method: 'C', seconds: 3, fallback: false })
    expect(d.pick).toMatch(/^C-átirat: 3 futtatásból .*1 különböző szöveg, 1 futtatás sikertelen/)
  })
})

describe('v2.7 1. pont: C-szó (szavankénti többség) és C-átirat egyaránt választható', () => {
  it('C-szó: minden helyen a többségi szó', async () => {
    const { voteWords, decideText: dt } = await import('../app/utils/v26')
    expect(voteWords(['Fog 36 MO tömés', 'Fog 37 MO tömés', 'Fog 36 MOD tömés'])).toBe('Fog 36 MO tömés')
    expect(voteWords(['Fog 36', 'Fog 36'])).toBe('Fog 36')
    const d = dt({ runs: ['Fog 36 MO tömés', 'Fog 37 MO tömés', 'Fog 36 MOD tömés'], browser: 'Fok 36 MO tömés', method: 'CS', seconds: 3, fallback: false })
    expect(d.methodOut).toBe('Fog 36 MO tömés'); expect(d.pick).toMatch(/^C-szó: 3 futtatás/)
  })
  it('a két C különbözik: az átirat egész szöveget választ, a C-szó helyenként szavaz', async () => {
    const { voteWords, voteTexts } = await import('../app/utils/v26')
    const runs = ['Fog 36 extrakció tampon', 'Fog 46 extrakció tampon', 'Fog 36 extrakció tapon']
    expect(voteWords(runs)).toBe('Fog 36 extrakció tampon')
    expect(runs).toContain(voteTexts(runs))
  })
})
