// Demó v2.8a: a v2.8 gyűjtő 2. pont (tördelt „fog” + számnév, kvadráns-szavak), 3. pont (fogszám-eltérés → kérdés) és a B-029–B-035 hibák regressziós tesztjei.
import { describe, expect, it } from 'vitest'
import { defaultItems, defaultTypes } from '../app/utils/defaults'
import { analyze, DEFAULT_STATUS_DICT } from '../app/utils/parser'
import { buildVocab } from '../app/utils/dict/vocab'
import { preprocess } from '../app/utils/dict/pipeline'
import { applyBase, fixQuadrantWords, fixSpelledSurfaces, spelledLetters, splitFogNumber } from '../app/utils/dict/base'
import { facts, TRAIN_SECTIONS } from '../app/utils/dict/train'
import { decideText, mergeWords, pickText } from '../app/utils/v26'
import { applyToothAnswers, compareTeeth, resolveToothQs, spokenToothAnswer, toothConflicts, toothDiffText, toothQuestions } from '../app/utils/v28'
import { buildCsv, catStats, type LabTrial } from '../app/utils/labExport'
import { EXPORT_VERSION, RELEASE_SHORT, VERSION_BADGE, VERSION_LINE } from '../app/utils/meta'
import { norm } from '../app/utils/dates'

const items = defaultItems(), types = defaultTypes()
const vocab = buildVocab({ items, types, statusDict: DEFAULT_STATUS_DICT })
const ctx = { items, types, vocab }
const F = (t: string) => facts(t, ctx)
const teeth = (t: string) => F(t).fogszám.map(Number).sort((a, b) => a - b)
const N = (t: string) => applyBase(norm(t)).text

describe('v2.8 2. pont: tördelt „fog” + számnév szóhatár-javítása', () => {
  it('a felvételek tördelt alakjai „fog 36”-ra javulnak, a rag megmarad', () => {
    expect(splitFogNumber(norm('Fogar minns hat')).text).toBe('fog 36')
    expect(splitFogNumber(norm('fogar minns hatos')).text).toBe('fog 36-os')
    expect(splitFogNumber(norm('Fogarminc hatos')).text).toBe('fog 36-os')
    expect(splitFogNumber(norm('Fog harmínt hatós')).text).toBe('fog 36-os')
    expect(splitFogNumber(norm('Fogharmínshat')).text).toBe('fog 36')
    expect(splitFogNumber(norm('Fogar minns hat, fogar minns hatos')).hits.map(h => h.to)).toEqual(['fog 36', 'fog 36-os'])
  })
  it('kvadráns-szavak: „jobbvent”, „jogfemt”, „jókfemt” → „jobb fent”', () => {
    expect(fixQuadrantWords('jogfemt hatos').text).toBe('jobb fent hatos')
    expect(fixQuadrantWords('jobbvent hatos').text).toBe('jobb fent hatos')
    expect(fixQuadrantWords('jokfemthatos').text).toBe('jobb fent hatos')
    expect(fixQuadrantWords('36 jobbfent 6-os').text).toBe('36 jobb fent 6-os')
    expect(teeth('jogfemt hatos')).toEqual([16]); expect(teeth('Jobbvent hatos.')).toEqual([16])
  })
  it('a valódi szavak és a „fog”-gal kezdődő szakszavak érintetlenek', () => {
    for (const w of ['fogkő', 'fog sor', 'fogsor', 'foghúzás', 'fogkefe', 'fogorvos', 'fogat', 'fog két ampulla']) expect(splitFogNumber(norm(w)).text).toBe(norm(w))
    expect(fixQuadrantWords('jobban hatos').text).toBe('jobban hatos')
    // a pontosan kimondott számnév nem változik (az értelmező így is érti)
    expect(splitFogNumber('fog harminchat').text).toBe('fog harminchat')
  })
  it('kétértelmű összevonásnál nem javít, csak bizonytalanként jelöl', () => {
    const r = splitFogNumber('fogharminchot')
    expect(r.text).toBe('fogharminchot'); expect(r.hits[0]!.unsure).toBe(true)
  })
  it('a javítás a feldolgozási lépések között látszik', () => {
    const p = preprocess('Fogar minns hatos, jogfemt hatos.', { vocab })
    expect(p.steps.some(s => s.kind === 'base' && s.from === 'fogar minns hatos' && s.to === 'fog 36-os')).toBe(true)
    expect(p.steps.some(s => s.kind === 'base' && s.from === 'jogfemt' && s.to === 'jobb fent')).toBe(true)
  })
  it('az 1. betanító szakasz Whisper-szövegeiből a 36 és a 16 kinyerhető', () => {
    expect(teeth('Fogar minns hat, fogar minns hatos, Fogarminc hatos, jogfemt hatos.')).toEqual([16, 36])
    expect(teeth('Fog harmínt hatós, fog harmínt hatós, fog harmínt hatós.')).toEqual([36])
    expect(teeth('Fogharmínshat, Fogharmínshatós, Fogharmínshat, Jókfemthatós.')).toEqual([16, 36])
  })
})

describe('B-029: kvadráns + pozíció → FDI-fogszám', () => {
  it('számjeggyel, betűvel, ragosan', () => {
    expect(teeth('Jobb fent hatos.')).toEqual([16]); expect(teeth('jobb fent 6-os')).toEqual([16])
    expect(teeth('bal fent 3-as, tömés')).toEqual([23]); expect(teeth('bal lent hetes')).toEqual([37]); expect(teeth('jobb lent 4-es tömés')).toEqual([44])
    expect(teeth('Fok 36 fok, 36-os fok, 36 jobb fent 6-os')).toEqual([16, 36])
  })
  it('tejfog: 5x–8x (vesszővel elválasztva is)', () => {
    expect(F('Tejfog, jobb felső 4-es tömés.')).toMatchObject({ fogszám: ['54'], művelet: ['tomes'] })
    expect(teeth('Tejfog jobb felső négyes, tömés.')).toEqual([54]); expect(teeth('tejfog bal alsó 2-es')).toEqual([72])
  })
  it('kvadráns nélkül a puszta szám nem fogszám', () => { expect(teeth('6-os tömés')).toEqual([]); expect(F('3 6-os ampulla').mennyiség).toEqual(['amp=3']) })
})

describe('B-030: „fok” → „fog” a fogszám után is', () => {
  it('a fogszám-környezetben javít', () => {
    expect(N('Fok 36 fok, 36-os fok, 36')).toBe('fog 36 fog, 36-os fog, 36')
  })
  it('hőfok jelentésnél nem', () => { expect(N('36 fok láz')).toBe('36 fok laz'); expect(N('37 fok')).toBe('37 fok'); expect(N('láza 38 fok volt')).toBe('laza 38 fok volt') })
})

describe('B-031: a B módszer összefésülése nem keveri a szóhatár-eltérést', () => {
  it('egy Whisper-szó ↔ két böngésző-szó: az egyik egész alakja kerül be', () => {
    expect(mergeWords('Fog harminchat. Fog 36-os. Fog harminc-hat. Jobbvent hatos.', 'Fog harminchat. Fog 36-os. Fog harminc-hat. Jobb fent 6-os.')).toBe('Fog harminchat. Fog 36-os. Fog harminc-hat. Jobb fent hatos.')
    expect(mergeWords('Polírpaszta 5 darab, 2 szuri.', 'Polír pasztaa 5 darab 2 szuri')).toBe('Polírpaszta 5 darab, 2 szuri.')
  })
  it('a szótárban szereplő szó az előnyben („szóvas” ↔ „szuvas”)', () => { expect(mergeWords('Fog negyvenhét, szóvas.', 'Fog negyvenhét, szuvas')).toBe('Fog negyvenhét, szuvas') })
  it('a polírpaszta mennyisége 5 marad (nincs téves készletlevonás)', () => {
    const d = decideText({ runs: ['Polírpaszta 5 darab, 2 szuri.'], browser: 'Polír pasztaa 5 darab 2 szuri', method: 'B', seconds: 4, fallback: false, facts: F })
    expect(F(d.text).mennyiség).toEqual(['polir=5', 'amp=2'])
  })
  it('a B kimenete nem rosszabb a jobbik forrásnál', () => {
    const d = decideText({ runs: ['Fog harmínt hatós, fog harmínt hatós, fog harmínt hatós.'], browser: 'Fok 36 fok, 36-os fok, 36 jobbfent 6-os', method: 'B', seconds: 6, fallback: false, facts: F })
    expect(teeth(d.text)).toEqual([16, 36]); expect(d.pick).toMatch(/összefésülés rosszabb lett volna/)
  })
})

describe('B-032: az export verziója a lábléc forrásából', () => {
  it('egyetlen forrás', () => {
    expect(RELEASE_SHORT).toBe('v2.11a'); expect(EXPORT_VERSION).toBe('demó v2.11a · gyűjtő v2.11')
    expect(VERSION_LINE).toContain(RELEASE_SHORT); expect(VERSION_BADGE).toContain(RELEASE_SHORT)
  })
  it('a CSV-ben a demó-verzió és az új oszlop', () => {
    const t: LabTrial = { id: 'x', at: '2026-12-02T10:00:00Z', ref: '', opts: { recognizer: 'whisper', promptStyle: 'mondat', vad: true, noise: true, resample: 'uj' }, text: '', whisper: '', browser: '', used: 'whisper', fallback: false, garbage: false, reason: '', accW: null, accB: null, accUsed: null, level: 'ok', speech: 0, peak: 0, seconds: 0, version: EXPORT_VERSION, commit: 'abc1234', toothDiff: '26 → 25' }
    const csv = buildCsv([t])
    expect(csv).toContain('"demó v2.11a · gyűjtő v2.11"'); expect(csv).toContain('"fogszám-eltérés: Whisper → böngésző"'); expect(csv).toContain('"26 → 25"')
  })
})

describe('B-033: „<szám> <szám>-os <anyag>” – az első szám a mennyiség', () => {
  it('„3-6-os injekció” = 3 db', () => {
    expect(F('3-6-os injekció').mennyiség).toEqual(['amp=3'])
    expect(F('Három hatos injekció.').mennyiség).toEqual(['amp=3'])
    expect(F('2 darab 6-os injekció').mennyiség).toEqual(['amp=2'])
  })
  it('a „3,6 ml” tizedes alak (B-017 / B-018) nem romlik el', () => {
    expect(F('3,6 ml öblítő oldat').mennyiség).toEqual(['obl=3.6'])
    expect(F('Három egész hat ml öblítő oldat.').mennyiség).toEqual(['obl=3.6'])
  })
})

describe('B-034: a betűnevekkel kimondott felszín', () => {
  it('egybeírva és külön írva', () => {
    expect(spelledLetters('emode')).toBe('mod'); expect(spelledLetters('emodet')).toBe('mod'); expect(spelledLetters('emo')).toBe('mo'); expect(spelledLetters('ode')).toBe('od')
    expect(fixSpelledSurfaces('fog 16 em o de tomes').text).toBe('fog 16 mod tomes')
    expect(fixSpelledSurfaces('fog 26 em o kompozit').text).toBe('fog 26 mo kompozit')
  })
  it('csak érvényes felszín-betűkre, fogszám / tömés közelében; köznapi szó nem', () => {
    for (const w of ['ide', 'emel', 'elo', 'be', 'el']) expect(spelledLetters(w)).toBeNull()
    expect(fixSpelledSurfaces('emode volt a neve').text).toBe('emode volt a neve')
  })
  it('a hadart 3. szakasz: a 16-os fog MOD felszíne megmarad', () => {
    expect(F('Fog huszonhat emo kompozit tömés fog tizenhat emodét tömés.').felszín).toEqual(expect.arrayContaining(['16M', '16O', '16D', '26M', '26O']))
  })
})

describe('B-035: az A módszer a ténylegesen kinyert adatok szerint választ', () => {
  const W = 'Fog harmínt hatós, fog harmínt hatós, fog harmínt hatós.', B = 'Fok 36 fok, 36-os fok, 36 jobbfent 6-os'
  it('a több adatot adó szöveg nyer, az ok a kinyert tételeket sorolja', () => {
    const p = pickText(W, B, undefined, F)
    expect(p.use).toBe('browser'); expect(p.reason).toMatch(/2 – 1/); expect(p.reason).toMatch(/fogszám 16, 36/)
  })
  it('egyenlőségnél a nagyobb betűszintű megbízhatóságú szöveg', () => {
    expect(pickText('Polírpaszta 5 darab, 2 szuri.', 'Polír pasztaa 5 darab 2 szuri', undefined, F).use).toBe('whisper')
    expect(pickText('Fog negyvenhét, szóvas.', 'Fog negyvenhét, szuvas', undefined, F).use).toBe('browser')
  })
  it('értelmezés nélkül (régi hívó) a korábbi működés marad', () => { expect(pickText('Fog 36 extrakció', '').use).toBe('whisper') })
})

describe('v2.8 3. pont: eltérő fogszám → kérdés', () => {
  const W = 'Fog huszonhat, MO kompozit tömés. Fog tizenhat, MOD tömés.', B = 'Fok 25 MO kompozit tömés fok 16 mód tömés.'
  it('az eltérés felismerése mondatrészenként', () => {
    const r = toothConflicts(W, B, ctx)
    expect(r.conflicts).toEqual([{ key: 'fog:26:25', whisper: 26, browser: 25 }])
    expect(toothDiffText(r)).toBe('26 → 25')
  })
  it('a máshol elhangzó fogszám nem eltérés; az egyoldalú fogszám nem kérdés', () => {
    expect(compareTeeth([36, 36, 36], [36, 36, 16])).toEqual({ conflicts: [], singles: [{ n: 16, from: 'browser' }] })
    expect(compareTeeth([36, 16], [36, 16]).conflicts).toEqual([])
  })
  it('a kérdés: „Melyik fog: 26 vagy 25?”; válaszig a tétel fogszáma üres, válasz után a választott fogra kerül', () => {
    const qs = toothQuestions(toothConflicts(W, B, ctx).conflicts, [16, 26])
    expect(qs).toEqual([{ key: 'fog:26:25', heard: 26, alt: 25, whisper: 26, browser: 25 }])
    const done = [{ tooth: 26, typeId: 'tomes' }, { tooth: 16, typeId: 'tomes' }]
    expect(applyToothAnswers(done, resolveToothQs(qs, {}))).toEqual([{ tooth: null, typeId: 'tomes' }, { tooth: 16, typeId: 'tomes' }])
    expect(applyToothAnswers(done, resolveToothQs(qs, { 'fog:26:25': 25 }))).toEqual([{ tooth: 25, typeId: 'tomes' }, { tooth: 16, typeId: 'tomes' }])
    expect(applyToothAnswers(done, resolveToothQs(qs, { 'fog:26:25': 26 }))).toEqual(done)
  })
  it('hangos válasz: a rövid diktálás egyetlen fogszám', () => {
    expect(spokenToothAnswer('huszonöt', ctx)).toBe(25); expect(spokenToothAnswer('25-ös', ctx)).toBe(25); expect(spokenToothAnswer('a huszonötös', ctx)).toBe(25)
    expect(spokenToothAnswer('25-ös fog kompozit tömés', ctx)).toBeNull(); expect(spokenToothAnswer('két ampulla', ctx)).toBeNull()
  })
})

/* ---------- a nyolc betanító szakasz: Whisper / böngésző mintaszövegek (a labor méréseiből) ---------- */
const SAMPLES: [number, string, string][] = [
  [1, 'Fog harmínt hatós, fog harmínt hatós, fog harmínt hatós.', 'Fok 36 fok, 36-os fok, 36 jobbfent 6-os'],
  [1, 'Fogar minns hat, fogar minns hatos, Fogarminc hatos, jogfemt hatos.', 'Fok 36 fok, 36-os fok, 36 jobb fent 6-os'],
  [1, 'Fogharmínshat, Fogharmínshatós, Fogharmínshat, Jókfemthatós.', 'Fok 36 fok, 36-os fok, 36 jobb fent 6-os'],
  [1, 'Fog harminchat. Fog 36-os. Fog harminc-hat. Jobbvent hatos.', 'Fog harminchat. Fog 36-os. Fog harminc-hat. Jobb fent 6-os.'],
  [2, 'Tejfog, jobb felső 4-es tömés.', 'Tejfog, jobb felső 4-es tömés.'],
  [3, 'Fog huszonhat, MO kompozit tömés. Fog tizenhat, MOD tömés.', 'Fok 25 MO kompozit tömés fok 16 mód tömés.'],
  [3, 'Fog huszonhat emo kompozit tömés fog tizenhat emodét tömés.', 'Fog 25 emó kompozit tömés fog 16 MOD tömés'],
  [4, 'Fog harminchat, extrakció. Fog tizenegy, gyökérkezelés.', 'Fok 36 extrakció fok 11 gyökérkezelés'],
  [5, 'Polírpaszta 5 darab, 2 szuri.', 'Polír pasztaa 5 darab 2 szuri'],
  [6, '3,6 ml öblítő oldat.', '3,6 ml öblítő oldat'],
  [7, 'Fog negyvenhét, szóvas.', 'Fog negyvenhét, szuvas'],
  [8, '3-6-os injekció.', '3-6-os injekció'],
]
describe('a nyolc betanító szakasz (A és B módszer, a javítás után)', () => {
  const ref = (n: number) => F(TRAIN_SECTIONS[n - 1]!.text)
  const run = (m: 'A' | 'B', w: string, b: string) => decideText({ runs: [w], browser: b, method: m, seconds: 6, fallback: false, facts: F }).text
  it('a felolvasott szövegek elvárt adatai', () => {
    expect(ref(1).fogszám.sort()).toEqual(['16', '36']); expect(ref(2)).toMatchObject({ fogszám: ['54'], művelet: ['tomes'] })
    expect(ref(8).mennyiség).toEqual(['amp=3'])
  })
  it('a 3. szakasz kivételével minden mintán 100%; a 3. szakaszban a fogszám-kérdés jelenik meg (26 / 25)', () => {
    for (const [n, w, b] of SAMPLES) for (const m of ['A', 'B'] as const) {
      const pct = catStats(ref(n), F(run(m, w, b))).pct
      if (n === 3) { expect(toothConflicts(w, b, ctx).conflicts.map(c => c.key)).toEqual(['fog:26:25']); expect(pct).toBeGreaterThanOrEqual(60) }
      else expect(pct, `${n}. szakasz, ${m}: ${w} | ${b}`).toBe(100)
    }
  })
  it('a 3. szakasz a válasz (25) után 100%', () => {
    const [, w, b] = SAMPLES[5]!
    const txt = run('A', w, b), r = analyze(preprocess(txt, { vocab }).text, { items, types })
    const qs = toothQuestions(toothConflicts(w, b, ctx).conflicts, r.teeth)
    const res = resolveToothQs(qs, { [qs[0]!.key]: 25 })
    const fixedTeeth = r.teeth.map(n => res.sub[n] ?? n).map(String)
    const fixedSurf = Object.entries(r.surfaces).flatMap(([n, s]) => s.map(x => `${res.sub[Number(n)] ?? n}${x}`))
    expect(catStats(ref(3), { ...F(txt), fogszám: fixedTeeth, felszín: fixedSurf }).pct).toBe(100)
  })
})
