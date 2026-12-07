// Demó v2.11b – gyűjtő v2.11 6., 8., 9., 11. pont + B-044 (regresszió).
import { describe, expect, it } from 'vitest'
import { unzipSync, strFromU8 } from 'fflate'
import { defaultItems, defaultTypes } from '../app/utils/defaults'
import { analyze, DEFAULT_STATUS_DICT } from '../app/utils/parser'
import { buildVocab } from '../app/utils/dict/vocab'
import { preprocess, type PersonalRule } from '../app/utils/dict/pipeline'
import { BASE_ROWS } from '../app/utils/dict/base'
import { DEFAULT_SYNONYMS } from '../app/utils/codesets'
import { contentFilter, summarySkeleton, summaryText, SUMMARY_SECTIONS } from '../app/utils/v26'
import { LF_ROWS, lfFacts, lfVerdict } from '../app/utils/lfSet'
import {
  anesthFacts, candidatesCsv, detailFacts, diagLine, diagnoses, ensureV211b, eventSentences, extraKinds, fillPrefix, generalHit, infoFacts, learnCandidates, learnUpdate,
  missingData, missingLine, noteDismiss, providerBundle, REQUIRED_DEFAULT, ruleKey, sentenceDetails, stageOf, suspendRule, termList, termsCsv, termsJson,
} from '../app/utils/v211b'
import { seed } from '../app/utils/seed'
import type { SetItem } from '../app/utils/labSet'

const items = defaultItems(), types = defaultTypes(), st = { items, types }
const vocab = buildVocab({ items, types, statusDict: DEFAULT_STATUS_DICT })
const ctx = { items, types, vocab, statusDict: DEFAULT_STATUS_DICT }
const teethOf = (s: string) => analyze(preprocess(s, { vocab, contentFilter: false }).text, st).teeth
const rule = (o: Partial<PersonalRule>): PersonalRule => ({ id: 'r1', from: 'polifixa', to: 'polírpaszta', active: true, source: 'javitas', created: '', ...o })

describe('B-044: a „30 g*” kulcsszó nem teszi ismertté a g-vel kezdődő szavakat', () => {
  it('a g-kezdetű félrehallott szó ismeretlen, ⚠ jelzést kap (regresszió)', () => {
    expect(vocab.isKnown('gumipercha')).toBe(false)
    expect(vocab.isKnown('gorbulet')).toBe(false)
    const r = preprocess('Fog 36, gumipercha.', { vocab })
    expect(r.flags.some(f => f.kind === 'similar' && f.title.includes('gumipercha'))).toBe(true)
  })
  it('a valódi g-kezdetű szakszó ismert marad; a „30 g” egészként továbbra is a 30G tű', () => {
    expect(vocab.isKnown('guttapercha')).toBe(true)
    expect(vocab.isKnown('gyokerkezeles')).toBe(true)
    expect(analyze(preprocess('Injekciós tű 30 g, egy darab.', { vocab }).text, st).qty).toEqual({ tu3: 1 })
  })
  it('többszavas kulcsszó rövid tövű mintarésze („harmincas tu*” → „tu*”) sem tesz ismertté önálló szót', () => {
    expect(vocab.isKnown('tunetmentes')).toBe(false)
  })
})

describe('6. pont: általánosító öntanulás', () => {
  it('ismétlésszámláló: 1. javítás javaslat, 2. egyező javítás automatikus; eltérő javítás ütközés; felfüggesztett újra javaslat', () => {
    const a = learnUpdate(undefined, 'polírpaszta'); expect(a).toEqual({ count: 1, stage: 'javaslat', conflict: null })
    const b = learnUpdate({ to: 'polírpaszta', stage: a.stage, count: a.count }, 'Polírpaszta'); expect(b.stage).toBe('auto'); expect(b.count).toBe(2)
    const c = learnUpdate({ to: 'polírpaszta', stage: 'auto', count: 2 }, 'kompozit'); expect(c).toEqual({ count: 1, stage: 'javaslat', conflict: 'polírpaszta' })
    expect(learnUpdate({ to: 'polírpaszta', stage: 'felfuggesztve', count: 3 }, 'polírpaszta').stage).toBe('javaslat')
    // a régi (állapot nélküli) szabály automatikus marad
    expect(stageOf({})).toBe('auto'); expect(learnUpdate({ to: 'x', count: undefined }, 'x').stage).toBe('auto')
  })
  it('visszajavításkor az automatikus szabály felfüggesztődik, a javaslat nem', () => {
    const r = rule({ stage: 'auto' }); expect(suspendRule(r)).toBe(true); expect(r.stage).toBe('felfuggesztve')
    expect(suspendRule(rule({ stage: 'javaslat' }))).toBe(false)
  })
  it('hangzáskulcs: csak egyszavas, szám nélküli rossz alakból; a hasonló torzítás illeszkedik', () => {
    expect(ruleKey('két tű')).toBeUndefined(); expect(ruleKey('36os')).toBeUndefined()
    expect(generalHit('polifiksza', rule({}))).toBe(true)
    expect(generalHit('polirpaszta', rule({}))).toBe(false)
  })
  it('javaslat: nem cserél magától, jelölt ajánlást ad (a helyes alak az ajánlott); elfogadva cserél', () => {
    const p = [rule({ stage: 'javaslat', count: 1 })]
    const r = preprocess('Fog 36, polifixa.', { vocab, personal: p })
    expect(r.text).toContain('polifixa')
    const f = r.flags.find(x => x.kind === 'learn')!
    expect(f.suggested).toBe('to'); expect(f.title).toContain('polírpaszta')
    expect(preprocess('Fog 36, polifixa.', { vocab, personal: p, picks: { [f.key]: 'to' } }).text).toContain('polirpaszta')
    // a hasonló hangzású torzításra is ajánl
    expect(preprocess('Fog 36, polifiksza.', { vocab, personal: p }).flags.some(x => x.kind === 'learn' && x.data?.general)).toBe(true)
  })
  it('automatikus szabály: a pontos és a hasonló hangzású alak is javul; a felfüggesztett nem fut', () => {
    const p = [rule({ stage: 'auto', count: 2 })]
    const a = preprocess('Fog 36, polifixa.', { vocab, personal: p }), b = preprocess('Fog 36, polifiksza.', { vocab, personal: p })
    expect(a.text).toContain('polirpaszta'); expect(b.text).toContain('polirpaszta')
    expect(b.steps.find(s => s.kind === 'personal')).toMatchObject({ from: 'polifiksza', rule: 'r1', general: true })
    expect(analyze(b.text, st).qty).toHaveProperty('polir')
    expect(preprocess('Fog 36, polifixa.', { vocab, personal: [rule({ stage: 'felfuggesztve' })] }).text).toContain('polifixa')
  })
  it('az ismert szót az általánosítás nem írja át', () => {
    const p = [rule({ from: 'kompozid', to: 'amalgám', stage: 'auto' })]
    expect(preprocess('Fog 36, kompozit tömés.', { vocab, personal: p }).text).toContain('kompozit')
  })
  it('rendelői jelöltek: ugyanaz a javítás legalább 2 eszközön (központi napló); különben eszközön belül (≥ 2 egyező javítás); CSV', () => {
    const batches = [{ device: 'a', rules: [{ from: 'polifixa', to: 'polírpaszta', cat: 'anyag' }] }, { device: 'b', rules: [{ from: 'Polifixa', to: 'polírpaszta' }, { from: 'xy', to: 'z' }] }, { device: 'b', rules: [{ from: 'xy', to: 'z' }] }]
    const c = learnCandidates(batches, [])
    expect(c).toHaveLength(1); expect(c[0]).toMatchObject({ from: 'polifixa', to: 'polírpaszta', users: 2, corrections: 2, source: 'központi' })
    const local = learnCandidates(null, [rule({ stage: 'auto', count: 2 }), rule({ id: 'r2', from: 'abc', to: 'def', stage: 'javaslat', count: 1 })])
    expect(local.map(x => x.from)).toEqual(['polifixa']); expect(local[0]!.source).toBe('eszköz')
    expect(candidatesCsv(c, 'demó v2.11b').split('\n')[1]).toContain('polifixa;polírpaszta;anyag;2;2;központi')
  })
})

describe('8. pont: szakszólista és szolgáltató-összevető csomag', () => {
  const terms = termList({ items, types, statusDict: DEFAULT_STATUS_DICT, base: BASE_ROWS, personal: [rule({ stage: 'auto', uses: 3 })], synonyms: DEFAULT_SYNONYMS, corpus: LF_ROWS.map(r => r.text) })
  it('kategóriák, súly, ismert félrehallott alakok (alapszótár, szinonima, tanult javítás)', () => {
    const cats = new Set(terms.map(t => t.cat))
    for (const c of ['fogszám-minta', 'művelet', 'anyag', 'felszín', 'állapot']) expect(cats.has(c as never), c).toBe(true)
    expect(terms.find(t => t.term === 'harminchat')).toBeTruthy()
    const polir = terms.find(t => t.term.toLowerCase() === 'polírpaszta')!
    expect(polir.misheard).toEqual(expect.arrayContaining(['polifixa', 'polír pasta']))
    expect(polir.weight).toBeGreaterThan(1)
    expect(terms.find(t => /^kompozit$/i.test(t.term))!.misheard).toContain('kompozíció')
  })
  it('CSV és JSON: semleges formátum', () => {
    expect(termsCsv(terms).split('\n')[0]).toBe('﻿kifejezés;kategória;súly;ismert félrehallott alakok;forrás')
    const j = JSON.parse(termsJson(terms, 'v')); expect(j.format).toBe('molio-szakszolista'); expect(j.terms.length).toBe(terms.length)
  })
  it('a csomag: tesztkészlet (visszatölthető formátum) + hang + elvárt szöveg / adatok + szakszólista', () => {
    const it1 = { id: 'lf-001', ref: 'Fog harminchat, extrakció.', tags: ['hang nélkül'], expected: { fogszám: ['36'], művelet: ['huzas'] }, hasAudio: false } as unknown as SetItem
    const it2 = { ...it1, id: 'k1', hasAudio: true } as SetItem
    const files = unzipSync(providerBundle([it1, it2], [], { k1: new Uint8Array([1, 2, 3]) }, 'demó v2.11b', terms))
    expect(Object.keys(files).sort()).toEqual(['OLVASSEL.txt', 'elvart.csv', 'hang/k1.wav', 'szakszolista.json', 'tesztkeszlet.json'])
    const csvTxt = strFromU8(files['elvart.csv']!)
    expect(csvTxt).toContain('lf-001;nincs (szöveges tétel);;Fog harminchat, extrakció.;36;;huzas')
    expect(csvTxt).toContain('k1;van;hang/k1.wav')
    expect(JSON.parse(strFromU8(files['tesztkeszlet.json']!)).format).toBe('molio-tesztkeszlet')
  })
})

describe('9. pont: teljességi ellenőrzés', () => {
  it('az új adatok felismerése: fogszín, csatornák száma, munkahossz, varrat, érzéstelenítés, töltőanyag', () => {
    expect(sentenceDetails('A 36-os fogszín A2.').fogszin).toBe('A2')
    expect(sentenceDetails('A2-es szín.').fogszin).toBe('A2')
    expect(sentenceDetails('Fog 36, a 3 ampulla.').fogszin).toBeUndefined()
    expect(sentenceDetails('Három csatorna, munkahossz huszonegy egész öt milliméter, guttapercha.')).toEqual({ csatorna: 3, munkahossz: [21.5], toltoanyag: 'guttapercha' })
    expect(sentenceDetails('Varrat nem kellett, érzéstelenítés nélkül.')).toEqual({ erz: false, varrat: false })
    expect(sentenceDetails('Infiltrációs érzéstelenítés, két öltés.')).toMatchObject({ erz: true, erzMod: 'infiltrációs', varrat: true })
  })
  it('a munkahossz száma nem fogszám („21 mm”, „huszonegy milliméter”)', () => {
    expect(teethOf('Fog 46, munkahossz 21 mm.')).toEqual([46])
    expect(teethOf('Fog negyvenhat, munkahossz huszonegy milliméter.')).toEqual([46])
  })
  it('fogonkénti hozzárendelés; „Hiányzik: fogszín (36), munkahossz (46)”', () => {
    const text = 'Fog 36, kompozit tömés, MO, érzéstelenítés. Fog 46, gyökérkezelés, három csatorna, guttapercha, egy ampulla.'
    const f = detailFacts(text, teethOf)
    expect(f.byTooth[46]).toMatchObject({ csatorna: 3, toltoanyag: 'guttapercha', erz: true })
    const its = [{ tooth: 36, typeId: 'tomes', surfaces: ['M', 'O'] }, { tooth: 46, typeId: 'gyoker', surfaces: [] }]
    const c = { types, mats: [{ id: 'komp', group: 'Tömőanyagok és ragasztók' }], advice: [], doneTypes: ['tomes', 'gyoker'] }
    const m = missingData(its, f, c)
    expect(missingLine(m)).toBe('Hiányzik: fogszín (36), munkahossz (46)')
    // pótlás diktálással: a pótló mondat után nincs hiány
    const f2 = detailFacts(text + ' ' + fillPrefix(m[0]!) + 'A2. ' + fillPrefix(m[1]!) + '21 mm.', teethOf)
    expect(missingLine(missingData(its, f2, c))).toBe('')
  })
  it('nem releváns: ebben a kezelésben elvethető; 2 egyező elvetés után a program nem kéri (némítás)', () => {
    const its = [{ tooth: 36, typeId: 'tomes', surfaces: ['O'] }]
    const c = { types, mats: [{ id: 'komp', group: 'Tömőanyagok és ragasztók' }], advice: [], doneTypes: ['tomes'] }
    const f = detailFacts('Fog 36, okkluzális kompozit tömés, érzéstelenítés.', teethOf)
    const m = missingData(its, f, c); expect(m.map(x => x.key)).toEqual(['36:tomes:fogszin'])
    expect(missingData(its, f, { ...c, dismissed: ['36:tomes:fogszin'] })).toEqual([])
    const stats: Record<string, number> = {}
    expect(noteDismiss(stats, 'tomes', 'fogszin').muted).toBe(false); expect(noteDismiss(stats, 'tomes', 'fogszin').muted).toBe(true)
    expect(missingData(its, f, { ...c, muted: ['tomes:fogszin'] })).toEqual([])
  })
  it('foghúzás: érzéstelenítés, varrat, utasítás – a tanács-mondat és a sebvarrás tétel is teljesíti', () => {
    const its = [{ tooth: 38, typeId: 'huzas', surfaces: [] }]
    const f = detailFacts('Fog 38, foghúzás, két ampulla.', teethOf)
    const c = { types, mats: [{ id: 'amp', group: 'Érzéstelenítők' }], advice: [], doneTypes: ['huzas'] }
    expect(missingLine(missingData(its, f, c))).toBe('Hiányzik: varrat (38), utasítás a páciensnek (38)')
    expect(missingData(its, f, { ...c, advice: ['Két óráig ne egyen.'], doneTypes: ['huzas', 'varras'] })).toEqual([])
  })
  it('kezeléstípus-törzs: az elvárt adatok pótlása a meglévő adatokhoz; a szerkesztett lista megmarad', () => {
    const db = seed(); db.types.forEach(t => { delete t.required })
    const tomes = db.types.find(t => t.id === 'tomes')!; tomes.required = ['fog']
    ensureV211b(db)
    expect(tomes.required).toEqual(['fog'])
    expect(db.types.find(t => t.id === 'gyoker')!.required).toEqual(REQUIRED_DEFAULT.gyoker)
    expect(db.types.find(t => t.id === 'konzultacio')!.required).toBeUndefined()
  })
})

describe('11. pont: több szabad közlés', () => {
  it('a tartalmi szűrő megtartja a tájékoztatást, a szövődményt, a diagnózist; a rendeléstől független beszéd kiesik', () => {
    const r = contentFilter('Tájékoztattam a kockázatokról. A páciens rosszul lett. Pulpitisz. Tegnap esett az eső.')
    expect(r.kept).toEqual(['Tájékoztattam a kockázatokról.', 'A páciens rosszul lett.', 'Pulpitisz.'])
    expect(r.removed).toEqual(['Tegnap esett az eső.'])
    expect(extraKinds('Letört a gyökércsúcs.')).toEqual(['event'])
  })
  it('érzéstelenítés: típus, fog / terület, ampullaszám, anyag', () => {
    const a = anesthFacts('Vezetéses érzéstelenítés a negyvenhatoshoz, két ampulla artikain. Infiltrációs érzéstelenítés jobb felső területen, egy ampulla lidokain.', teethOf)
    expect(a.map(x => x.text)).toEqual(['Vezetéses érzéstelenítés (46), 2 ampulla, artikain.', 'Infiltrációs érzéstelenítés (jobb felső terület), 1 ampulla, lidokain.'])
  })
  it('diagnózis fogszámmal; a „szuvas” állapot nem diagnózis', () => {
    expect(diagnoses('Fog harminchat, pulpitisz. Fog 37, mély szuvasodás.', teethOf).map(diagLine)).toEqual(['36: pulpitis.', '37: mély szuvasodás.'])
    expect(diagnoses('Tejfog hetvenöt, szuvas, tömés.', teethOf)).toEqual([])
  })
  it('szövődmény / rendkívüli esemény és tájékoztatás (a digitális beleegyező nyilatkozatra hivatkozik, ha van)', () => {
    expect(eventSentences('Erősen vérzett. Jól tűrte. Foghúzás közben letört a gyökércsúcs.')).toEqual(['Erősen vérzett.', 'Foghúzás közben letört a gyökércsúcs.'])
    const i = infoFacts('Tájékoztattam a kockázatokról, a páciens beleegyezett.', ['Beleegyező nyilatkozat – foghúzás'])
    expect(i[0]!.consent).toBe(true); expect(i[0]!.text).toContain('(Aláírt digitális beleegyező nyilatkozat: Beleegyező nyilatkozat – foghúzás.)')
  })
  it('az összefoglaló új szakaszai: Diagnózis (a lelet után), érzéstelenítés az Elvégzett kezelésben, Tájékoztatás (a Megjegyzés után), jelölt esemény', () => {
    expect(SUMMARY_SECTIONS.indexOf('Diagnózis')).toBe(SUMMARY_SECTIONS.indexOf('Lelet / státusz') + 1)
    expect(SUMMARY_SECTIONS.indexOf('Tájékoztatás')).toBe(SUMMARY_SECTIONS.indexOf('Megjegyzés') + 1)
    const L = summarySkeleton({ complaints: [], findings: [], done: ['36-os fog – Foghúzás.'], mats: [], advice: [], next: [], diagnoses: ['36: pulpitis.'], anesth: ['Vezetéses érzéstelenítés (36), 2 ampulla, artikain.'], info: ['Tájékoztattam a kockázatokról.'] }, [],
      [{ id: 'free:x', section: 'Megjegyzés', text: 'Erősen vérzett.', mark: 'event', src: 'Erősen vérzett.' }])
    expect(L.find(l => l.id === 'free:x')).toMatchObject({ ai: true, mark: 'event' })
    expect(summaryText(L)).toBe('Diagnózis: 36: pulpitis.\nElvégzett kezelés: 36-os fog – Foghúzás. Vezetéses érzéstelenítés (36), 2 ampulla, artikain.\nMegjegyzés: Erősen vérzett.\nTájékoztatás: Tájékoztattam a kockázatokról.')
  })
  it('mérés: a 6 új lefedettségi mondat (LF-029–034) mind ✓ (a v2.11a-ban 4 részben, 2 ✗)', () => {
    const rows = LF_ROWS.filter(r => r.id >= 'LF-029' && r.id <= 'LF-034')
    expect(rows).toHaveLength(6)
    expect(rows.map(r => r.baseline)).toEqual(['részben', 'részben', 'részben', 'részben', '✗', '✗'])
    for (const r of rows) expect(lfVerdict(r.facts, lfFacts(r.text, ctx)).verdict, r.id).toBe('✓')
  })
})
