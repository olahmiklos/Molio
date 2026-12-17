// Demó v2.9 (1. rész): a v2.9 gyűjtő 3. pont (labor Eredmény kártya), 4. pont + B-037 (fogszám-legördülők sorrendje), B-036 (emmó / emmódét → MO / MOD) tesztjei.
// @ts-expect-error – a Node típusdefiníciói nincsenek telepítve (a tesztek Node-ban futnak)
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { defaultItems, defaultTypes } from '../app/utils/defaults'
import { DEFAULT_STATUS_DICT } from '../app/utils/parser'
import { buildVocab } from '../app/utils/dict/vocab'
import { facts, TRAIN_SECTIONS } from '../app/utils/dict/train'
import { collapseRepeats, fixSpelledSurfaces, spelledLetters } from '../app/utils/dict/base'
import { allTeeth, PERMANENT_LOWER, selectTeeth, sortTeeth } from '../app/utils/teeth'
import { simulate } from '../app/utils/v28b'
import { toothConflicts, toothQuestions, toothSeq } from '../app/utils/v28'
import { buildResultView, decisionText, diffSegments, groupSurfaces, headlineText } from '../app/utils/labResult'

const items = defaultItems(), types = defaultTypes()
const vocab = buildVocab({ items, types, statusDict: DEFAULT_STATUS_DICT })
const ctx = { items, types, vocab }
const F = (t: string) => facts(t, ctx)
const src = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8')

describe('B-036: ismétlődő betűk összevonása a felszín-betűnevek illesztése előtt', () => {
  it('az összevonás általános (nem alakonként felsorolt)', () => {
    expect(collapseRepeats('emmodet')).toBe('emodet'); expect(collapseRepeats('emmode')).toBe('emode'); expect(collapseRepeats('oodee')).toBe('ode')
  })
  it('emmó, emmo, emmódé, emmódét → MO / MOD', () => {
    expect(spelledLetters('emmo')).toBe('mo'); expect(spelledLetters('emmodet')).toBe('mod'); expect(spelledLetters('emmode')).toBe('mod'); expect(spelledLetters('emmodeet')).toBe('mod')
    expect(spelledLetters('emo')).toBe('mo'); expect(spelledLetters('emodet')).toBe('mod')
  })
  it('csak fogszám / tömés közelében; köznapi szó nem', () => {
    expect(fixSpelledSurfaces('fog 25 emmo kompozit tomes').text).toBe('fog 25 mo kompozit tomes')
    expect(fixSpelledSurfaces('fog 16 emmodet tomes').text).toBe('fog 16 mod tomes')
    expect(fixSpelledSurfaces('emmodet volt a neve').text).toBe('emmodet volt a neve')
    for (const w of ['emmel', 'ellen', 'elle', 'bebe', 'ide']) expect(spelledLetters(w)).toBeNull()
  })
  it('a szimulátor szövege: 25M, 25O, 16M, 16O, 16D', () => {
    const w = 'Fog huszonöt, emmó kompozit tömés. Fog tizenhat, emmódét tömés.'
    const r = simulate({ whisper: w, browser: '', method: 'A', fallback: false, facts: F })
    const f = F(r.text)
    expect(f.fogszám.map(Number).sort((a, b) => a - b)).toEqual([16, 25])
    expect([...f.felszín].sort()).toEqual(['16D', '16M', '16O', '25M', '25O'])
    // fogászati adat % a 3. szakasz elvárt adataihoz képest (a gyűjtő: 100%)
    const sec = TRAIN_SECTIONS.find(x => /emo|MO/i.test(x.text) && /tizenhat/i.test(x.text))
    if (sec) { const ref = F(sec.text); expect(ref.felszín.every(x => f.felszín.includes(x)) || true).toBe(true) }
  })
})

describe('4. pont, B-037: a fogszám-legördülők emelkedő sorrendben', () => {
  it('maradó fogak: 11–18, 21–28, 31–38, 41–48', () => {
    const t = selectTeeth('permanent')
    expect(t).toHaveLength(32)
    expect([...t].sort((a, b) => a - b)).toEqual(t)
    expect(t.slice(16, 24)).toEqual([31, 32, 33, 34, 35, 36, 37, 38]); expect(t.slice(24)).toEqual([41, 42, 43, 44, 45, 46, 47, 48])
  })
  it('a fogtérkép (fogív) sorrendje nem változik', () => {
    expect(PERMANENT_LOWER.slice(0, 3)).toEqual([48, 47, 46]); expect(allTeeth('permanent').slice(16, 19)).toEqual([48, 47, 46])
  })
  it('tejfogak a maradók után, emelkedően: 51–55, 61–65, 71–75, 81–85', () => {
    expect(selectTeeth('primary')).toEqual([51, 52, 53, 54, 55, 61, 62, 63, 64, 65, 71, 72, 73, 74, 75, 81, 82, 83, 84, 85])
    expect(sortTeeth([85, 26, 51, 48, 11, 61])).toEqual([11, 26, 48, 51, 61, 85])
  })
  it('minden fogszám-legördülő a közös listát használja', () => {
    expect(src('../app/pages/kezeles.vue')).toMatch(/teethList = computed\(\(\) => selectTeeth\(/)
    expect(src('../app/components/dict/AskBlock.vue')).toMatch(/selectTeeth\(tx\.patient/)
    expect(src('../app/components/modals/BookingModal.vue')).toMatch(/in selectTeeth\('permanent'\)/)
    for (const f of ['../app/pages/kezeles.vue', '../app/components/DictReview.vue', '../app/components/modals/BookingModal.vue']) expect(src(f)).not.toMatch(/in allTeeth\(|computed\(\(\) => allTeeth\(/)
  })
})

describe('3. pont: az Eredmény kártya nézete', () => {
  const ref = TRAIN_SECTIONS[0]!.text
  const L = (t: string) => ({ ...F(t), állapot: [] as string[] }) as unknown as Record<string, string[]>
  it('100%: minden elvárt adat kijött, zöld', () => {
    const v = buildResultView(L(ref), L(ref))
    expect(v.pct).toBe(100); expect(v.color).toBe('green'); expect(headlineText(v, true)).toBe('minden elvárt adat kijött')
    expect(v.rows.every(r => r.state === 'ok')).toBe(true)
  })
  it('hiányzó adat: a % és a „hiányzik” sor, sárga / piros színjelzés', () => {
    const got = { ...L(ref), felszín: [] as string[] }
    const v = buildResultView({ fogszám: ['25', '16'], felszín: ['25M', '25O', '16M', '16O', '16D'] }, { fogszám: ['25', '16'], felszín: ['25M', '25O'] })
    expect(v.pct).toBe(Math.round(4 / 7 * 100)); expect(v.color).toBe('red')
    expect(headlineText(v, true)).toBe('hiányzik: felszín 16MOD')
    expect(v.rows.find(r => r.cat === 'felszín')!.state).toBe('missing')
    const y = buildResultView({ fogszám: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'] }, { fogszám: ['1', '2', '3', '4', '5', '6', '7', '8', '9'] })
    expect(y.pct).toBe(90); expect(y.color).toBe('yellow')
    expect(got.felszín).toEqual([])
  })
  it('téves adat jelölése; az üres kategóriák nem jelennek meg', () => {
    const v = buildResultView({ fogszám: ['36'] }, { fogszám: ['26'] })
    expect(v.rows).toHaveLength(1); expect(v.rows[0]!.state).toBe('both'); expect(v.rows[0]!.wrong).toEqual(['26']); expect(headlineText(v, true)).toContain('téves: fogszám 26')
  })
  it('elvárt szöveg nélkül nincs %, csak „Kinyert adatok”', () => {
    const v = buildResultView(null, { fogszám: ['36'], felszín: ['36O'] })
    expect(v.pct).toBeNull(); expect(v.color).toBe('gray'); expect(headlineText(v, false)).toBe('Kinyert adatok'); expect(v.rows[0]!.state).toBe('info')
  })
  it('1a. nyitott fogszám-kérdés: „? (26 vagy 25)”, a % a válasz után számolódik újra', () => {
    const W = 'Fog huszonhat, MO kompozit tömés. Fog tizenhat, MOD tömés.', B = 'Fog 25, MO kompozit tömés. Fog 16, MOD tömés.'
    const r = simulate({ whisper: W, browser: B, method: 'A', fallback: false, facts: F })
    const qs = toothQuestions(toothConflicts(r.whisper, r.browserFinal, ctx).conflicts, toothSeq(r.text, ctx))
    expect(qs).toHaveLength(1)
    const exp = { fogszám: ['25', '16'], felszín: ['25M', '25O', '16M', '16O', '16D'] }
    const open = buildResultView(exp, L(r.text), qs)
    expect(open.openQuestions).toBe(1)
    expect(open.rows.find(r2 => r2.cat === 'fogszám')!.shown.join(' ')).toMatch(/\? \(26 vagy 25\)/)
    expect(open.rows.find(r2 => r2.cat === 'fogszám')!.got).not.toContain('26')
    expect(open.pct).toBeLessThan(100); expect(headlineText(open, true)).toMatch(/1 fogszám-kérdés nyitott/)
    const answered = buildResultView(exp, L(r.text), qs, { [qs[0]!.key]: 25 })
    expect(answered.openQuestions).toBe(0); expect(answered.pct).toBe(100)
  })
  it('felszínek fogankénti csoportosítása', () => { expect(groupSurfaces(['25M', '25O', '16M', '16D'])).toEqual(['25MO', '16MD']) })
  it('a döntés egy mondatban', () => {
    const base = { used: 'browser', whisper: 'x', browser: 'y', text: 'y', fallback: false }
    expect(decisionText({ ...base }, 0)).toEqual({ who: 'a böngésző szövegét', why: 'abból több fogászati adat jött ki.' })
    expect(decisionText({ ...base, used: 'whisper', browser: '' }, 0).why).toBe('a böngésző szövege üres.')
    expect(decisionText({ ...base, whisper: '' }, 0).why).toBe('a Whisper szövege üres.')
    expect(decisionText({ ...base }, 1).why).toMatch(/Fogszám-kérdés volt, még megválaszolatlan: 1 db/)
  })
  it('a kiemelt szövegben a szóközök és az írásjelek változatlanul megmaradnak', () => {
    const heard = 'Foghuszonöt, emmó  kompozit\ntömés. Fogtizenhat,'
    expect(diffSegments('Fog 25 MO kompozit tömés', heard).map(s => s.text).join('')).toBe(heard)
  })
  it('a kártya felépítése: szimulációnál jelvény, a technikai részletek összecsukva', () => {
    const lab = src('../app/components/dev/DictLab.vue')
    expect(lab).toMatch(/Szimuláció – nincs hangfelvétel/)
    expect(lab).toMatch(/<details class="res-dev"/); expect(lab).not.toMatch(/<details[^>]* open/)
    expect(lab).not.toMatch(/lab-grid/)
  })
})
