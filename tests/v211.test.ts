// Demó v2.11a – gyűjtő v2.11 2., 3., 4., 5., 7. pont (értelmező: kezeléstípus nélküli műveletek, állapot kezelés közben, következő teendő,
// anyagváltozatok, fogtartomány; hangzás szerinti illesztés; jelöltpontozás; életszerűségi ellenőrzés; egy koppintásos visszakérdezés).
import { describe, expect, it } from 'vitest'
import { defaultItems, defaultTypes } from '../app/utils/defaults'
import { analyze, analyzeItems, DEFAULT_STATUS_DICT, findRanges, findTeeth, tokenize } from '../app/utils/parser'
import { buildVocab } from '../app/utils/dict/vocab'
import { preprocess } from '../app/utils/dict/pipeline'
import { maxDist, soundKey, soundLexicon, soundMatch } from '../app/utils/dict/sound'
import { applyAmbText, applyVariants, effectiveChoice, ensureV211, findAmbiguities, holdFlagged, lifeCheck, MAX_QUESTIONS, nextStepSlot, noteOverride, overrideCount, pickQuestions, spanItems, spokenAmbAnswer, treatStatus, type AmbHit } from '../app/utils/v211'
import { coverage, LF_ROWS, lfFacts, lfVerdict } from '../app/utils/lfSet'
import { buildSet } from './accuracy/set'
import { seed } from '../app/utils/seed'
import type { DB } from '../app/utils/types'

const items = defaultItems(), types = defaultTypes(), st = { items, types }
const vocab = buildVocab({ items, types, statusDict: DEFAULT_STATUS_DICT })
const ctx = { items, types, vocab, statusDict: DEFAULT_STATUS_DICT }
const P = (t: string, o: { sound?: boolean } = {}) => preprocess(t, { vocab, contentFilter: false, ...o }).text
const done = (t: string) => analyzeItems(P(t), st).done.map(d => (d.range ? `${d.range[0]}-${d.range[d.range.length - 1]}:${d.typeId}` : d.tooth ? `${d.tooth}:${d.typeId}` : d.typeId))

describe('2. pont (a): kezeléstípus nélküli műveletek → kezelési tétel', () => {
  it('a 9 új kezeléstípus a végleges azonosítóval, árral, időtartammal', () => {
    for (const id of ['rtg', 'opg', 'varratszedes', 'varras', 'konzultacio', 'lenyomat', 'ideigtomes', 'vezeteses', 'cementezes']) {
      const t = types.find(x => x.id === id)!
      expect(t, id).toBeTruthy(); expect(t.price).toBeGreaterThan(0); expect(t.dur).toBeGreaterThan(0)
    }
    expect(types.find(t => t.id === 'opg')!.toothBound).toBeFalsy()
    expect(types.find(t => t.id === 'konzultacio')!.toothBound).toBeFalsy()
  })
  it('diktálásból kezelési tétel, fogszámmal (új példamondatok is)', () => {
    expect(done('Fog harminchat, intraorális röntgen.')).toEqual(['36:rtg'])
    expect(done('Panorámaröntgen készült.')).toEqual(['opg'])
    expect(done('Fog negyvenhat, panorámaröntgen és intraorális röntgen.')).toEqual(['opg', '46:rtg'])
    expect(done('Fog negyvenhat, varratszedés.')).toEqual(['46:varratszedes'])
    expect(done('Fog harminchat, sebvarrás.')).toEqual(['36:varras'])
    expect(done('Konzultáció.')).toEqual(['konzultacio'])
    expect(done('Fog tizennégy, lenyomatvétel.')).toEqual(['14:lenyomat'])
    expect(done('Ideiglenes tömés a 46-on.')).toEqual(['46:ideigtomes'])
    expect(done('Két ampulla érzéstelenítő, vezetéses érzéstelenítés.')).toEqual(['vezeteses'])
  })
  it('a „korona rögzítése” cementezés, nem koronaelőkészítés', () => {
    expect(done('Fog tizenhat, korona rögzítése.')).toEqual(['16:cementezes'])
    expect(done('Fog 16, koronát rögzítettem.')).toEqual(['16:cementezes'])
    expect(done('Fog 16, korona előkészítés.')).toEqual(['16:korona'])
  })
  it('a hosszabb kezeléstípus-kulcsszó elnyeli az anyagszót (a varratszedés nem varróanyag, a lenyomatvétel nem dupla lenyomatanyag)', () => {
    expect(analyze(P('Fog 46, varratszedés.'), st).qty.varrat).toBeUndefined()
    expect(analyze(P('Fog 14, lenyomatvétel.'), st).qty.leny).toBeUndefined()
    expect(analyze(P('Fog 16, cementezés.'), st).qty.cement).toBeUndefined()
  })
})

describe('2. pont (b): állapot / lelet kezelés közben', () => {
  const S = (t: string) => treatStatus(P(t), DEFAULT_STATUS_DICT, st)
  it('szuvas, törött, mozgatható, retineált fogállapotként, a mondat fogán', () => {
    expect(S('Tejfog hetvenöt, szuvas, tömés.')).toEqual({ 75: ['szuvas'] })
    expect(S('Fog huszonegy, törött.')).toEqual({ 21: ['torott'] })
    expect(S('Fog harmincegy, mozgatható.')).toEqual({ 31: ['mozgathato'] })
    expect(S('Fog harmincnyolc, retineált.')).toEqual({ 38: ['retinalt'] })
    expect(S('Fog 46, lötyög.')).toEqual({ 46: ['mozgathato'] })
  })
  it('a mondatrész saját fogára; az állapot nem kezelési tétel és nem von le anyagot', () => {
    expect(S('Fog 36 tömés, a 37 szuvas.')).toMatchObject({ 37: ['szuvas'] })
    expect(done('Fog huszonegy, törött.')).toEqual([])
    expect(analyze(P('Fog huszonegy, törött.'), st).qty).toEqual({})
  })
  it('a kezelés kulcsszava nem állapot (korona rögzítése, ideiglenes tömés)', () => {
    expect(S('Fog tizenhat, korona rögzítése.')).toEqual({})
    expect(S('Ideiglenes tömés a 46-on.')).toEqual({})
  })
})

describe('2. pont (c): következő teendő', () => {
  const sug = (t: string) => analyzeItems(P(t), st).suggested.map(s => `${s.tooth ?? ''}:${s.typeId}:${s.dueDays}:${s.next ? 'k' : ''}`)
  it('a jövőre utaló kifejezés következő teendő, nem elvégzett kontroll', () => {
    expect(sug('Két hét múlva kontroll.')).toEqual([':kontroll:14:k'])
    expect(done('Két hét múlva kontroll.')).toEqual([])
    expect(sug('Jövő héten varratszedés.')).toEqual([':varratszedes:7:k'])
    expect(sug('Fél év múlva kontroll.')).toEqual([':kontroll:182:k'])
  })
  it('az elvégzett tétel mellett is; a jelen idejű kontroll továbbra is elvégzett', () => {
    expect(done('Fog 36, varratszedés, jövő héten kontroll.')).toEqual(['36:varratszedes'])
    expect(sug('Fog 36, varratszedés, jövő héten kontroll.')).toEqual([':kontroll:7:k'])
    expect(done('Kontroll, panaszmentes.')).toEqual(['kontroll'])
  })
  it('időpont-javaslat a határnaptól (nem foglal)', () => {
    const calls: string[] = []
    const free = (from: string) => { calls.push(from); return [[from, '10:00']] as [string, string][] }
    expect(nextStepSlot(free, '2026-12-19', '2026-12-05')).toEqual({ date: '2026-12-19', time: '10:00' })
    expect(nextStepSlot(free, '2026-11-01', '2026-12-05')).toEqual({ date: '2026-12-05', time: '10:00' })
    expect(nextStepSlot(() => [], null, '2026-12-05')).toBeNull()
  })
})

describe('2. pont (d): anyagváltozatok', () => {
  it('üvegionomer tömés → tömés, anyag üvegionomer; a változat a kompozitot felülírja', () => {
    const r = analyze(P('Fog tizenegy, üvegionomer tömés.'), st)
    expect(r.types).toContain('tomes'); expect(r.typeMat).toContain('gic')
    const v = applyVariants({ komp: 2, bond: 2, amp: 1 }, ['gic'], items)
    expect(v.pkg).toEqual({ gic: 2, bond: 2, amp: 1 }); expect(v.replaced).toEqual([{ from: 'komp', to: 'gic' }])
    expect(applyVariants({ amp: 1 }, ['gic'], items).pkg).toEqual({ amp: 1 })
  })
  it('fluoridlakk → fluoridálás, anyag fluoridlakk', () => {
    expect(done('Fogkő-eltávolítás, polírozás, fluoridlakk.')).toEqual(['fogko', 'fluoridalas'])
    expect(Object.keys(analyze(P('Fogkő-eltávolítás, polírozás, fluoridlakk.'), st).qty)).toContain('fluorlakk')
  })
})

describe('2. pont (e): fogtartomány', () => {
  it('„tizennégytől tizenhatig”, „14–16”, „a 34-estől a 36-osig”, kvadránson át (12–22)', () => {
    expect(done('Híd tizennégytől tizenhatig.')).toEqual(['14-16:hid'])
    expect(done('14–16 híd.')).toEqual(['14-16:hid'])
    expect(done('A 34-estől a 36-osig híd.')).toEqual(['34-36:hid'])
    expect(analyzeItems(P('Híd 12-től 22-ig.'), st).done[0]!.range).toEqual([12, 11, 21, 22])
    expect(analyze(P('14–16 híd.'), st).teeth).toEqual([14, 15, 16])
  })
  it('a köztes tag hídtag; a tétel egy sor a tartomány első fogán, tagonkénti díjjal', () => {
    expect(treatStatus(P('Híd tizennégytől tizenhatig.'), DEFAULT_STATUS_DICT, st)).toEqual({ 15: ['hidtag'] })
    const ip = analyzeItems(P('14–16 híd.'), st).done
    const its = [14, 15, 16].map(n => ({ key: `${n}:hid`, tooth: n as number | null, typeId: 'hid', fee: 110000, origin: 'manual', note: undefined as string | undefined }))
    const out = spanItems(its, ip, types)
    expect(out).toHaveLength(1); expect(out[0]!.fee).toBe(330000); expect(out[0]!.note).toContain('14–16')
  })
  it('nem tartomány: számok kötőjellel, ha nem fogszámok; a „13-tól 23-ig” státusz változatlan', () => {
    expect(tokenize('3-6-os ampulla')).toEqual(['3', '6', 'os', 'ampulla'])
    const toks = tokenize('13-tól 23-ig ép'); expect(findRanges(toks, findTeeth(toks))[0]!.teeth).toHaveLength(6)
  })
})

describe('2. pont: mérés – a lefedettségi lista (előtte 8 / 28)', () => {
  it('utána 25 / 28 (v2.11b: a 11. pont diagnózisaival 27 / 28): az (a)–(e) kör minden sora ✓', () => {
    const now = LF_ROWS.filter(r => r.id <= 'LF-028').map(r => ({ r, v: lfVerdict(r.facts, lfFacts(r.text, ctx)) }))
    const c = coverage(now.map(x => ({ cat: x.r.cat, round: x.r.round, verdict: x.v.verdict })))
    expect(c.all['✓']).toBe(28) // v2.12b: LF-021 (parodontológia) is ✓
    for (const k of ['(a)', '(b)', '(c)', '(d)', '(e)']) { const r = c.byRound.find(([x]) => x === k)![1]; expect(r['✓'], k).toBe(r.n) }
  })
})

describe('3. pont: hangzáskulcs és illesztés', () => {
  it('a hangzáskulcs: ékezet, zöngés–zöngétlen, sz/s/z, ty/gy, ly/j, kettőzés, szóköz', () => {
    expect(soundKey('Polírpaszta')).toBe(soundKey('polir pasta'))
    expect(soundKey('fog')).toBe(soundKey('fok'))
    expect(soundKey('szuri')).toBe(soundKey('suri'))
    expect(soundKey('gyökér')).toBe(soundKey('työker'))
    expect(soundKey('folyadék')).toBe(soundKey('fojadék'))
    expect(soundKey('kompozitt')).toBe(soundKey('kompozid'))
    expect(soundKey('zsák')).toBe(soundKey('sák'))
    expect(soundKey('vatta')).toBe(soundKey('fata'))
  })
  it('a távolság-küszöb a hosszal arányos', () => { expect(maxDist(4)).toBe(0); expect(maxDist(8)).toBe(1); expect(maxDist(12)).toBe(2) })
  it('a még nem látott torzítás is javul (egyértelmű szakszó, szakmai környezet)', () => {
    expect(P('Fog 25, egstrakció.')).toContain('extrakcio')
    expect(done('Fog 25, egstrakció.')).toEqual(['25:huzas'])
    expect(done('Fog 36, ekstrakció.')).toEqual(['36:huzas'])
    expect(done('Fog 36, gyükérkezelés.')).toEqual(['36:gyoker'])
    expect(analyze(P('polír pastra öt darab'), st).qty.polir).toBe(5)
  })
  it('védelem: rövid szó, köznapi szó, szakmai környezet nélkül nem cserél; a nem egyértelmű sem', () => {
    const lex = soundLexicon(vocab)
    expect(soundMatch('kerek egy pohar vizet', { vocab, lex }).swaps).toEqual([])
    expect(soundMatch('fog 11, letort a sarka', { vocab, lex }).swaps).toEqual([])
    expect(soundMatch('fog 21, fogfeherites megbeszelve', { vocab, lex }).swaps).toEqual([])
    expect(soundMatch('fogszin a2', { vocab, lex }).swaps).toEqual([])
  })
  it('a szinonima elsőbbséget élvez (a forrásszavához nem nyúl)', () => {
    const lex = soundLexicon(vocab)
    expect(soundMatch('fog 36 hianyzo', { vocab, lex, protect: new Set(['hianyzo']) }).swaps).toEqual([])
  })
  it('regresszió: a pontosságmérés tesztkészlete és a lefedettségi lista egyetlen sora sem romlik', () => {
    const texts = [...buildSet().map(e => e.text), ...LF_ROWS.map(r => r.text)]
    for (const t of texts) {
      const a = P(t, { sound: false }), b = P(t)
      expect(JSON.stringify([analyze(b, st), analyzeItems(b, st).done]), t).toBe(JSON.stringify([analyze(a, st), analyzeItems(a, st).done]))
    }
  })
  it('a csere a lánc lépései között (Fejlesztői részletek): eredeti → csere, hangzáskulcs, távolság', () => {
    const r = preprocess('Fog 25, egstrakció.', { vocab })
    expect(r.sound![0]).toMatchObject({ from: 'egstrakcio', to: 'extrakcio', dist: 0 })
    expect(r.steps.some(s => s.kind === 'sound')).toBe(true)
  })
})

describe('4. pont: jelöltek pontozása előjegyzéssel és anélkül', () => {
  const T = P('Három hatos injekció.')
  it('előjegyzés nélkül a mostani működés marad (mennyiség, nincs kérdés)', () => {
    const [h] = findAmbiguities(T, { items, types, planItems: [] })
    expect(h!.winner).toBe('qty'); expect(h!.clear).toBe(true); expect(h!.ctx).toBe(false)
    expect(h!.cands.map(c => c.id)).toEqual(['qty', 'tooth'])
    expect(analyze(T, st).qty.amp).toBe(3)
  })
  it('előjegyzett 46-os gyökérkezelés: a mennyiség egyértelmű győztes', () => {
    const [h] = findAmbiguities(T, { items, types, planItems: [{ tooth: 46, typeId: 'gyoker' }] })
    expect(h!.winner).toBe('qty'); expect(h!.clear).toBe(true)
  })
  it('előjegyzett 36-os tömés: a fogszám előnyt kap, de nem válik el jól → visszakérdezés', () => {
    const [h] = findAmbiguities(T, { items, types, planItems: [{ tooth: 36, typeId: 'tomes' }] })
    expect(h!.winner).toBe('tooth'); expect(h!.clear).toBe(false)
    expect(h!.cands.find(c => c.id === 'tooth')!.reasons.join()).toContain('előjegyzett fog')
  })
  it('a szokásos max. fölötti mennyiség pontot veszít – a fogszám jól elválik', () => {
    const big = items.map(i => (i.id === 'amp' ? { ...i, maxPer: 2 } : i))
    const [h] = findAmbiguities(T, { items: big, types, planItems: [{ tooth: 36, typeId: 'huzas' }] })
    expect(h!.winner).toBe('tooth'); expect(h!.clear).toBe(true)
  })
  it('tizedes jelölt csak tizedes egységnél (ml, adag)', () => {
    const [h] = findAmbiguities(P('Kettő hármas öblítő oldat.'), { items, types, planItems: [{ tooth: 46, typeId: 'gyoker' }] })
    expect(h!.cands.map(c => c.id).sort()).toEqual(['dec', 'qty', 'tooth'])
  })
})

describe('7. pont: egy koppintásos visszakérdezés', () => {
  const T = P('Három hatos injekció.')
  const hit = () => findAmbiguities(T, { items, types, planItems: [{ tooth: 36, typeId: 'tomes' }] })[0]!
  it('csak valódi kétértelműségnél, legfeljebb 2 kérdés; a többi jelölve', () => {
    const h = hit(), mk = (k: string): AmbHit => ({ ...h, key: k, sig: k })
    const q = pickQuestions([mk('a'), mk('b'), mk('c')], {}, {})
    expect(q.ask).toHaveLength(MAX_QUESTIONS); expect(q.marked).toHaveLength(1)
    expect(pickQuestions([{ ...h, clear: true }], {}, {}).ask).toEqual([])
  })
  it('a válasz és a megjegyzett választás érvényesül (azonos kétértelműségnél nem kérdez újra)', () => {
    const h = hit()
    expect(effectiveChoice(h, {}, {})).toBe('tooth')
    expect(effectiveChoice(h, { [h.key]: 'qty' }, {})).toBe('qty')
    expect(effectiveChoice(h, {}, { [h.sig]: 'qty' })).toBe('qty')
    expect(pickQuestions([h], {}, { [h.sig]: 'qty' }).ask).toEqual([])
  })
  it('a fogszám-választás a szövegen: „három hatos ampulla” → 36-os fog', () => {
    const h = hit(), t2 = applyAmbText(T, h, 'tooth')
    expect(analyze(t2, st).teeth).toEqual([36])
    expect(applyAmbText(T, h, 'qty')).toBe(T)
  })
  it('hangos válasz: „az első”, „harminchatos”, „három”; új diktálás nem válasz', () => {
    const h = hit()
    expect(spokenAmbAnswer('Az első.', h)).toBe(h.cands[0]!.id)
    expect(spokenAmbAnswer('A második.', h)).toBe(h.cands[1]!.id)
    expect(spokenAmbAnswer('Harminchatos.', h)).toBe('tooth')
    expect(spokenAmbAnswer('36-os', h)).toBe('tooth')
    expect(spokenAmbAnswer('Három.', h)).toBe('qty')
    expect(spokenAmbAnswer('Fog 36, tömés.', h)).toBeNull()
  })
})

describe('5. pont: életszerűségi ellenőrzés', () => {
  const base = { text: '', items, types, done: [], surfaces: {}, qty: {}, status: {}, age: 40, ageLimit: 12 }
  it('érvénytelen fogszám', () => {
    const n = lifeCheck({ ...base, text: P('A 19-es fog, tömés. Fog 59.') })
    expect(n.filter(x => x.kind === 'fogszam').map(x => x.tooth)).toEqual([19, 59])
    expect(lifeCheck({ ...base, text: P('A 36-os fog, tömés.') })).toEqual([])
  })
  it('fog és kor: tejfog felnőttnél, maradó fog kisgyereknél', () => {
    expect(lifeCheck({ ...base, done: [{ tooth: 75, typeId: 'tomes' }] })[0]!.kind).toBe('kor')
    expect(lifeCheck({ ...base, age: 4, done: [{ tooth: 36, typeId: 'tomes' }] })[0]!.kind).toBe('kor')
    expect(lifeCheck({ ...base, age: 8, done: [{ tooth: 75, typeId: 'tomes' }, { tooth: 36, typeId: 'tomes' }] })).toEqual([])
  })
  it('felszín és fog: okkluzális frontfogon → javaslat: incizális (egy koppintással)', () => {
    const n = lifeCheck({ ...base, text: P('Fog 11, okkluzális tömés.') })
    expect(n[0]).toMatchObject({ kind: 'felszin', tooth: 11, fix: { label: 'Incizális' } })
    expect(lifeCheck({ ...base, text: P('Fog 36, okkluzális tömés.') })).toEqual([])
  })
  it('hiányzónak jelölt fogon kezelés; az implantátum nem', () => {
    expect(lifeCheck({ ...base, done: [{ tooth: 36, typeId: 'tomes' }], status: { 36: ['hianyzik'] } })[0]!.kind).toBe('hianyzo')
    expect(lifeCheck({ ...base, done: [{ tooth: 36, typeId: 'implant' }], status: { 36: ['hianyzik'] } })).toEqual([])
  })
  it('anyagmennyiség a szokásos max. / kezelés fölött → jelzés; a levonás csak elfogadás után', () => {
    expect(items.find(i => i.id === 'amp')!.maxPer).toBe(4)
    const n = lifeCheck({ ...base, qty: { amp: 8, tamp: 3 } })
    expect(n).toHaveLength(1); expect(n[0]).toMatchObject({ kind: 'mennyiseg', item: 'amp', fix: { qty: 4 } })
    const mats = [{ item: 'amp', qty: 8 }, { item: 'tamp', qty: 3 }]
    expect(holdFlagged(mats, n, {})).toEqual({ mats: [{ item: 'tamp', qty: 3 }], held: ['amp'] })
    expect(holdFlagged(mats, n, { [n[0]!.key]: 'ok' }).mats).toHaveLength(2)
  })
  it('a felülbírálás helyben rögzül (a 6. pont kapcsolódási pontja)', () => {
    const n = lifeCheck({ ...base, qty: { amp: 8 } })[0]!
    const l = noteOverride(noteOverride([], n, 8, 'x'), n, 8, 'y')
    expect(overrideCount(l, n.key)).toBe(2)
  })
})

describe('törzsadat-pótlás a régi (böngészőben tárolt) adatokhoz', () => {
  it('az új kezeléstípusok, anyagok, állapotok bekerülnek; a meglévők nem íródnak felül', () => {
    const db = seed() as DB
    db.types = db.types.filter(t => !['hid', 'opg'].includes(t.id)); db.types.find(t => t.id === 'korona')!.notBefore = undefined
    db.items = db.items.filter(i => i.id !== 'gic'); db.items.find(i => i.id === 'amp')!.maxPer = undefined; db.items.find(i => i.id === 'komp')!.price = 999
    db.settings.statusDict = db.settings.statusDict.filter(d => d.id !== 'torott')
    ensureV211(db)
    expect(db.types.some(t => t.id === 'hid') && db.types.some(t => t.id === 'opg')).toBe(true)
    expect(db.types.find(t => t.id === 'korona')!.notBefore).toContain('rogzit*')
    expect(db.items.find(i => i.id === 'gic')!.replaces).toBe('komp')
    expect(db.items.find(i => i.id === 'amp')!.maxPer).toBe(4)
    expect(db.items.find(i => i.id === 'komp')!.price).toBe(999)
    expect(db.settings.statusDict.some(d => d.id === 'torott')).toBe(true)
  })
})
