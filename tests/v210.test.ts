// Demó v2.10 – gyűjtő v2.10 2. pont (lefedettségi mondatok a labor tesztkészletében + összesítő) és 3. pont (kezelési összefoglaló – vegyes megoldás).
import { describe, expect, it } from 'vitest'
import { defaultItems, defaultTypes } from '../app/utils/defaults'
import { DEFAULT_STATUS_DICT } from '../app/utils/parser'
import { buildVocab } from '../app/utils/dict/vocab'
import { preprocess } from '../app/utils/dict/pipeline'
import { contentFilter, summarySkeleton, summaryText } from '../app/utils/v26'
import { freeKind, freeLine, freeStatements, layCheck, layIncluded, laySurfaces, numberCheck, numbersIn, stmtId, tokenUse, wordNumber } from '../app/utils/v210'
import { coverage, coverageHeadline, coverageTsv, LF_ROWS, lfFacts, lfItems, lfVerdict, mergeLf } from '../app/utils/lfSet'
import { filterByTags, mergeById, type SetItem } from '../app/utils/labSet'
import { layTooth, patientInfoDraft } from '../app/utils/office'
import { seed } from '../app/utils/seed'
import { SUM_SYSTEM, sumFacts, sumLines } from '../worker/index'

const items = defaultItems(), types = defaultTypes()
const vocab = buildVocab({ items, types, statusDict: DEFAULT_STATUS_DICT })
const ctx = { items, types, vocab, statusDict: DEFAULT_STATUS_DICT }

describe('3. pont 2. alpont: a tartalmi szűrő bővítése', () => {
  it('a gyógyszer-javaslat, a lefolyás és a fogszín megmarad; a magánbeszélgetés kiesik', () => {
    const f = contentFilter('Fog harminchat, extrakció. Ibuprofent javasoltam, napi háromszor. A páciens jól tűrte a beavatkozást. Fogszín A2. Tegnap moziban voltunk a gyerekekkel.')
    expect(f.kept).toContain('Ibuprofent javasoltam, napi háromszor.')
    expect(f.kept).toContain('A páciens jól tűrte a beavatkozást.')
    expect(f.kept).toContain('Fogszín A2.')
    expect(f.removed).toEqual(['Tegnap moziban voltunk a gyerekekkel.'])
    expect(f.free).toEqual(['Ibuprofent javasoltam, napi háromszor.', 'A páciens jól tűrte a beavatkozást.', 'Fogszín A2.'])
  })
  it('„erősen vérzett”, „rosszul lett”, színkulcs, megjegyzés is megmarad; a panasz és a régi tanács változatlan', () => {
    for (const t of ['A beavatkozás alatt erősen vérzett.', 'A páciens rosszul lett, lefektettük.', 'Színkulcs szerint B1.', 'Megjegyzem, hogy a kezelést a páciens kérte.']) expect(contentFilter(t).kept).toEqual([t])
    const f = contentFilter('Hideg italra érzékeny. Két óráig ne egyen.')
    expect(f.complaints).toEqual(['Hideg italra érzékeny.'])
    expect(f.advice).toEqual(['Két óráig ne egyen.'])
  })
  it('a kétes mondat Megjegyzés-jelöltként marad (4b)', () => {
    const f = contentFilter('A páciens ma sietett.')
    expect(f.kept).toEqual(['A páciens ma sietett.']); expect(f.doubtful).toEqual(['A páciens ma sietett.'])
  })
})

describe('3. pont 3. alpont: gyógyszer-javaslat tanácsként, kategorizálás', () => {
  it('a gyógyszer-javaslat szabályalapon tanács', () => {
    expect(freeKind('Ibuprofent javasoltam, napi háromszor.')).toBe('med')
    expect(freeKind('Paracetamolt szedjen szükség esetén.')).toBe('med')
    expect(freeKind('Amoxicillint felírtam, naponta kétszer egyet.')).toBe('med')
    expect(contentFilter('Ibuprofent javasoltam, napi háromszor.').advice).toEqual(['Ibuprofent javasoltam, napi háromszor.'])
    // fogászati javaslat nem gyógyszer-tanács
    expect(contentFilter('A 26-os tömését javasoltam.').advice).toEqual([])
  })
  it('kategóriák: tanács / gyógyszer, lefolyás / megjegyzés, egyéb; a tényt adó mondat és a panasz nem szabad közlés', () => {
    const text = 'Fog harminchat, extrakció. A páciens hideg-meleg érzékenységre panaszkodik. Ibuprofent javasoltam, napi háromszor. A páciens jól tűrte a beavatkozást. Fogszín A2. A páciens ma sietett.'
    const f = contentFilter(text)
    const hasFacts = (s: string) => lfFacts(s, ctx).fogszám!.length > 0 || lfFacts(s, ctx).elvégzett!.length > 0
    const fr = freeStatements(f.kept, { hasFacts, complaints: f.complaints, advice: f.advice })
    expect(fr.map(x => [x.text, x.cat, x.doubtful])).toEqual([
      ['Ibuprofent javasoltam, napi háromszor.', 'tanacs', false],
      ['A páciens jól tűrte a beavatkozást.', 'lefolyas', false],
      ['Fogszín A2.', 'egyeb', false],
      ['A páciens ma sietett.', 'lefolyas', true],
    ])
    expect(fr[0]!.id).toBe(stmtId('ibuprofent javasoltam,  napi haromszor.'))
  })
  it('a csővezeték is átadja a megtartott és a szabad mondatokat', () => {
    const p = preprocess('Fog harminchat, extrakció. Fogszín A2.', { vocab })
    expect(p.contentKept).toEqual(['Fog harminchat, extrakció.', 'Fogszín A2.'])
    expect(p.free).toEqual(['Fogszín A2.'])
  })
})

describe('3. pont 4. alpont: számellenőrzés szóval írt számokkal', () => {
  it('szóval írt számok normalizálása', () => {
    expect(wordNumber('harominchat')).toBe(null)
    expect(wordNumber('harminchat')).toBe(36)
    expect(wordNumber('tizennegytol')).toBe(14)
    expect(wordNumber('haromszor')).toBe(3)
    expect(wordNumber('ketszer')).toBe(2)
    expect(wordNumber('ketto')).toBe(2)
    expect(wordNumber('egyen')).toBe(null)
    expect(wordNumber('hatas')).toBe(null)
    expect(numbersIn('A 36-os fog, 1,7 ml, napi 3×, másfél')).toEqual([36, 1.7, 3, 1.5])
  })
  it('az AI-mondat számai a forrásban (számjeggyel vagy szóval) – rendben', () => {
    expect(numberCheck('Ibuprofen szedése javasolt, naponta 3 alkalommal.', 'Ibuprofent javasoltam, napi háromszor.').ok).toBe(true)
    expect(numberCheck('A 36-os fog kezelése jól zajlott.', 'Fog harminchat, a páciens jól tűrte.').ok).toBe(true)
  })
  it('eltérő vagy kitalált szám – az AI-mondat elvetve, a forrásmondat szó szerint', () => {
    const c = numberCheck('Ibuprofen 400 mg, naponta 3 alkalommal.', 'Ibuprofent javasoltam, napi háromszor.')
    expect(c.ok).toBe(false); expect(c.missing).toEqual([400])
    const f = { id: 'free:x', text: 'Ibuprofent javasoltam, napi háromszor.', cat: 'tanacs' as const, doubtful: false }
    const bad = freeLine(f, { text: 'Ibuprofen 400 mg naponta négyszer.' })
    expect(bad.text).toBe(f.text); expect(bad.mark).toBe('raw'); expect(bad.check?.ok).toBe(false)
    const good = freeLine(f, { text: 'Ibuprofen szedését javasoltam, naponta háromszor.' })
    expect(good.text).toBe('Ibuprofen szedését javasoltam, naponta háromszor.'); expect(good.mark).toBe('ai'); expect(good.section).toBe('Tanács a páciensnek')
  })
  it('AI nélkül (5.): szó szerint, „nem feldolgozott diktálás” jelöléssel; a kétes mondat Megjegyzés-jelölt', () => {
    const l = freeLine({ id: 'free:a', text: 'A páciens jól tűrte a beavatkozást.', cat: 'lefolyas', doubtful: false })
    expect([l.text, l.mark, l.section]).toEqual(['A páciens jól tűrte a beavatkozást.', 'raw', 'Megjegyzés'])
    expect(freeLine({ id: 'free:b', text: 'A páciens ma sietett.', cat: 'lefolyas', doubtful: true }, { text: 'A páciens sietett.' }).mark).toBe('doubt')
  })
  it('a jelölt sorok a vázban a helyükön; a véglegesített szöveg jelölés nélkül', () => {
    const L = summarySkeleton({ complaints: [], findings: [], done: ['36-os fog – Foghúzás.'], mats: [], advice: [], next: ['Javasolt: kontroll.'] }, [],
      [{ id: 'free:1', section: 'Megjegyzés', text: 'A páciens jól tűrte a beavatkozást.', mark: 'raw', src: 'A páciens jól tűrte a beavatkozást.' }, { id: 'free:2', section: 'Tanács a páciensnek', text: 'Ibuprofen naponta háromszor.', mark: 'ai', src: 'x' }])
    // v2.11c 10. pont: Terv / következő teendő a Tanács után, a Megjegyzés előtt
    expect(L.map(l => l.section)).toEqual(['Elvégzett kezelés', 'Tanács a páciensnek', 'Terv / következő teendő', 'Megjegyzés'])
    expect(L.filter(l => l.ai).map(l => l.mark)).toEqual(['ai', 'raw'])
    expect(summaryText(L)).toBe('Elvégzett kezelés: 36-os fog – Foghúzás.\nTanács a páciensnek: Ibuprofen naponta háromszor.\nTerv / következő teendő: Javasolt: kontroll.\nMegjegyzés: A páciens jól tűrte a beavatkozást.')
  })
})

describe('3. pont 6. alpont: laikus változat, szakszó-ellenőrzés', () => {
  it('szakszó → laikus megfelelő; cserélhetetlen rövidítés jelölve', () => {
    const c = layCheck('Extrakció után okkluzális kompozit tömés.')
    expect(c.text).toBe('foghúzás után rágófelszíni fogszínű tömőanyag tömés.')
    expect(c.replaced.map(r => r[0])).toEqual(['Extrakció', 'okkluzális', 'kompozit'])
    expect(layCheck('MOD tömés készült.').flagged).toEqual(['MOD'])
    expect(layCheck('Naponta háromszor vegyen be egy tablettát.').flagged).toEqual([])
  })
  it('AI nélkül a szakszót tartalmazó szabad mondat nem kerül automatikusan a laikus változatba; a tanács igen, a többi csak kapcsolóval', () => {
    const jar = freeLine({ id: 'free:j', text: 'Pulpitisz miatt ibuprofent javasoltam, napi háromszor.', cat: 'tanacs', doubtful: false })
    expect(jar.layFlag.length).toBeGreaterThan(0)
    expect(layIncluded(jar, { otherOn: true, forced: false })).toBe(false)
    expect(layIncluded(jar, { otherOn: false, forced: true })).toBe(true)
    const adv = freeLine({ id: 'free:k', text: 'Ibuprofent javasoltam, napi háromszor.', cat: 'tanacs', doubtful: false })
    expect(layIncluded(adv, { otherOn: false, forced: false })).toBe(true)
    const note = freeLine({ id: 'free:l', text: 'A páciens jól tűrte a beavatkozást.', cat: 'lefolyas', doubtful: false })
    expect(layIncluded(note, { otherOn: false, forced: false })).toBe(false)
    expect(layIncluded(note, { otherOn: true, forced: false })).toBe(true)
  })
  it('az AI laikus mondata szám- és szakszó-ellenőrzéssel', () => {
    const l = freeLine({ id: 'free:m', text: 'Ibuprofent javasoltam, napi háromszor.', cat: 'tanacs', doubtful: false }, { text: 'Ibuprofen javasolt, naponta 3-szor.', lay: 'Fájdalom esetén ibuprofent szedhet, naponta háromszor.' })
    expect(l.lay).toBe('Fájdalom esetén ibuprofent szedhet, naponta háromszor.'); expect(l.layFlag).toEqual([])
  })
  it('a tényrész laikus sablonja: fognév és felszín', () => {
    expect(layTooth(36)).toBe('bal alsó első nagyőrlőfog (36)')
    expect(laySurfaces(['M', 'O', 'D'])).toBe('a fog rágófelszínén és két oldalán')
    const db = seed()
    const r = { ...db.records.find(x => x.typeIds.includes('tomes'))!, surfaces: { 36: ['M', 'O', 'D'] } as never, typeIds: ['tomes'], teeth: [36] }
    const t = patientInfoDraft(db, r, { advice: ['Fájdalom esetén ibuprofent szedhet, naponta háromszor.'], notes: ['A beavatkozást jól tűrte.'] })
    expect(t).toContain('bal alsó első nagyőrlőfog (36) (a fog rágófelszínén és két oldalán)')
    expect(t).toContain('• Fájdalom esetén ibuprofent szedhet, naponta háromszor.')
    expect(t).toContain('Megjegyzés a kezelésről: A beavatkozást jól tűrte.')
  })
})

describe('3. pont 8. alpont és Worker: tokenszám, kérés / válasz', () => {
  it('tokenszám: a usage, különben becslés jelölve', () => {
    expect(tokenUse({ prompt_tokens: 120, completion_tokens: 30 }, 0, 0)).toEqual({ in: 120, out: 30, exact: true })
    expect(tokenUse(undefined, 400, 80)).toEqual({ in: 100, out: 20, exact: false })
  })
  it('a Worker a szabad közlést és a laikus változatot is fogadja; régi és új válaszalak', () => {
    const f = sumFacts([{ id: 'dev:amp', text: 'x' }, { id: 'free:1', text: 'Fogszín A2.', kind: 'free', cat: 'egyeb' }, { id: 5 }])
    expect(f).toEqual([{ id: 'dev:amp', text: 'x', kind: 'dev' }, { id: 'free:1', text: 'Fogszín A2.', kind: 'free', cat: 'egyeb' }])
    expect(sumLines({ 'dev:amp': 'Mondat.', 'free:1': { text: 'Fogszín: A2.', lay: 'A fog színe: A2.' }, idegen: 'x' }, f)).toEqual({ lines: { 'dev:amp': 'Mondat.', 'free:1': 'Fogszín: A2.' }, lay: { 'free:1': 'A fog színe: A2.' } })
    expect(SUM_SYSTEM).toMatch(/ne változtass számot/)
  })
})

describe('2. pont: lefedettségi mondatok a tesztkészletben', () => {
  const lf = lfItems('demó v2.10 · gyűjtő v2.10', '2026-12-04T10:00:00Z')
  it('122 szöveges, hang nélküli tétel LF-azonosítóval, kategóriával, körrel (v2.11b: +6 a 11. ponthoz, v2.11c: +3 a 13. ponthoz, v2.12b: +4 a parodontális státuszhoz, v2.12c: +4 a 11. ponthoz, v2.14: +4 a 8. ponthoz, v2.15: +1 az 1. ponthoz, v2.16: +1 a B-081-hez, v2.17: +1 a B-083-hoz, v2.19a: +7 a díjlistához, v2.19b: +27 életszerű mondat, LF-053–079)', () => {
    expect(lf).toHaveLength(122)
    expect(lf.every(i => !i.hasAudio && i.tags.includes('hang nélkül') && i.tags.includes('lefedettség'))).toBe(true)
    const i1 = lf[0]!
    expect(i1.id).toBe('lf-001'); expect(i1.tags).toContain('lf-001'); expect(i1.tags).toContain('kat: művelet (kezeléstípussal)')
    expect(i1.expected.fogszám).toEqual(['36']); expect(i1.expected.művelet).toEqual(['huzas'])
    expect(i1.lf).toMatchObject({ id: 'LF-001', expect: '36: foghúzás', baseline: '✓' })
    expect(filterByTags(lf, ['kör: (a)'])).toHaveLength(9)
  })
  it('idempotens betöltés: a meglévő tételek maradnak, ismételt betöltés nem duplikál, a már bent lévő nem íródik felül', () => {
    const own = { ...lf[0]!, id: 'k1', lf: undefined, ref: 'saját' } as SetItem
    const changed = { ...lf[1]!, ref: 'kézzel javított' }
    const a = mergeLf([own, changed], lf)
    expect(a.added).toBe(121); expect(a.skipped).toBe(1); expect(a.list).toHaveLength(123)
    expect(a.list.find(i => i.id === 'lf-002')!.ref).toBe('kézzel javított')
    const b = mergeLf(a.list, lfItems('x'))
    expect(b.added).toBe(0); expect(b.list).toHaveLength(123)
    // a ZIP-import is azonosító szerint fésül – az LF-tétel nem kettőződik
    expect(mergeById(b.list, lf).added).toBe(0)
  })
  it('a v2.9 (a60e217) „jelenlegi eredmény” oszlopa: 5 / 28 (az eredeti 28 sor)', () => {
    const c = coverage(LF_ROWS.filter(r => r.id <= 'LF-028').map(r => ({ cat: r.cat, round: r.round, verdict: r.baseline })))
    expect(coverageHeadline(c.all)).toBe('5 / 28 teljesen felismerve (18%)')
  })
  it('v2.11b: az (a)–(e) kör minden sora ✓, a diagnózis-sorok is; v2.12b (gyűjtő v2.12 2. pont): a parodontológia (LF-021) is ✓ – 28 / 28', () => {
    const now = LF_ROWS.filter(r => r.id <= 'LF-028').map(r => ({ r, v: lfVerdict(r.facts, lfFacts(r.text, ctx)) }))
    const notOk = now.filter(x => x.v.verdict !== '✓').map(x => `${x.r.id}:${x.v.verdict}`)
    expect(notOk).toEqual([])
    const c = coverage(now.map(x => ({ cat: x.r.cat, round: x.r.round, verdict: x.v.verdict })))
    expect(c.all).toEqual({ n: 28, '✓': 28, 'részben': 0, '✗': 0, 'téves': 0 })
    expect(c.byRound.find(([k]) => k === '(a)')![1]).toMatchObject({ n: 9, '✓': 9 })
    expect(coverageTsv(now.slice(14, 15).map(x => ({ id: x.r.id, ...x.v })))).toBe('azonosító\tjelenlegi eredmény\thiányzó\ttéves\nLF-015\t✓\t\t')
  })
  it('a következő teendő (LF-025) már nem elvégzett kontroll, hanem javaslat; a téves eredmény jelzése továbbra is működik', () => {
    const v = lfVerdict({ javaslat: ['kontroll'] }, lfFacts('Két hét múlva kontroll.', ctx))
    expect(v.verdict).toBe('✓')
    const w = lfVerdict({ javaslat: ['kontroll'] }, { elvégzett: ['kontroll'] })
    expect(w.verdict).toBe('téves'); expect(w.wrong).toEqual(['elvégzett:kontroll'])
  })
})
