// B-023 (spec v2.7 1. pont): a módszer a tartalékra váltás előtt fut; a vizsgálat a Whisper nyers szövegét minősíti (a C módszer és tesztjei a v2.9 5. pont szerint megszűntek)
// @ts-expect-error – a Node típusdefiníciói nincsenek telepítve (a tesztek Node-ban futnak)
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { decideText, MERGE_METHODS, methodLabel } from '../app/utils/v26'

// a 2026-11-30-i mérés 1. szakasza (molio-proba-naplo_7.csv), az A próba valóban értelmetlen Whisper-szövege
// (a B „Fogharmínshat…” szövege a B-027 javítása óta betűszinten használható – lásd b027.test.ts)
const WH = 'Fogarnítsat, fogarnítsatós, fogarnítsat, jókfemthatós.'
const BR = 'Fok 36 fok, 36-os fok, 36 jobb fent 6-os'

describe('B-023: a módszer kimenete mindig elkészül, a tartalék előtt', () => {
  it('tartalék ki: a két módszer kimenete nem mind a böngészőé, és jelzi, hogy tartalék lett volna', () => {
    const outs = (['A', 'B'] as const).map(m => decideText({ runs: [WH], browser: BR, method: m, seconds: 6, fallback: false }))
    outs.forEach(d => { expect(d.wouldFallback).toBe(true); expect(d.overridden).toBe(false); expect(d.text).toBe(d.methodOut.trim()); expect(d.pick).toMatch(/tartalék lett volna/) })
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

describe('v2.9 5. pont: csak az A és a B módszer van', () => {
  it('a módszer-lista', () => {
    expect(Object.keys(MERGE_METHODS)).toEqual(['A', 'B'])
  })
  it('a régi C módszerek „(megszűnt)” jelöléssel olvashatók', () => {
    expect(methodLabel('A')).toBe('A'); expect(methodLabel(undefined)).toBe('A'); expect(methodLabel('B')).toBe('B')
    expect(methodLabel('C')).toBe('C (megszűnt)'); expect(methodLabel('CS')).toBe('C-szó (megszűnt)'); expect(methodLabel('BC')).toBe('B + C (megszűnt)')
  })
  it('a C-hez tartozó kód kikerült a forrásból', () => {
    const v26 = readFileSync(new URL('../app/utils/v26.ts', import.meta.url), 'utf8')
    for (const w of ['voteWords', 'voteTexts', 'clampRuns', 'isMultiRun', 'C_RUNS']) expect(v26).not.toContain(w)
    for (const f of ['../app/utils/v28b.ts', '../app/stores/voice.ts', '../app/components/dev/DictLab.vue', '../worker/index.ts']) {
      const t = readFileSync(new URL(f, import.meta.url), 'utf8')
      for (const w of ['C_VARIANTS', 'cRunPlan', 'x-molio-beam', 'x-molio-prefix', 'x-molio-variant']) expect(t, `${f}: ${w}`).not.toContain(w)
    }
  })
})
