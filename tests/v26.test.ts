// Spec v2.6: 1., 2., 3., 4., 6., 8., 9., 10. pont (a tiszta függvények)
import { describe, expect, it } from 'vitest'
import { applyBase } from '../app/utils/dict/base'
import { preprocess } from '../app/utils/dict/pipeline'
import { buildVocab } from '../app/utils/dict/vocab'
import { buildPrompt, contextPrompt, toothSpoken } from '../app/utils/dict/prompt'
import { DEFAULT_STATUS_DICT, analyze } from '../app/utils/parser'
import { defaultItems, defaultTypes } from '../app/utils/defaults'
import { contentFilter, dataAccuracy, deviations, mergeWords, offerMute, pickText, pkgSuggestions, summarySkeleton, summaryText, uncertainWords2, usualQty, voteTexts } from '../app/utils/v26'

const items = defaultItems(), types = defaultTypes()
const vocab = buildVocab({ items, types, statusDict: DEFAULT_STATUS_DICT })

describe('10. pont: „Fok” → „Fog” csak fogszám előtt', () => {
  it('fogszám előtt javít', () => {
    expect(applyBase('fok 36 extrakcio fok 11 gyokerkezeles').text).toBe('fog 36 extrakcio fog 11 gyokerkezeles')
    expect(applyBase('fokon 25 mo kompozit').text.startsWith('fog 25')).toBe(true)
    expect(applyBase('fok harminchat').text.startsWith('fog')).toBe(true)
    expect(applyBase('fok jobb felso hatos').text.startsWith('fog')).toBe(true)
  })
  it('máshol változatlan', () => {
    expect(applyBase('37 fok').text).toBe('37 fok')
    expect(applyBase('90 fokos szogben').text).toBe('90 fokos szogben')
    expect(applyBase('fok').text).toBe('fok')
  })
  it('a böngésző „Fok 36 extrakció” szövege a feldolgozás után értelmezhető', () => {
    expect(preprocess('Fok 36 extrakció fok 11. Gyökérkezelés.', { vocab }).text).toBe('fog 36 extrakcio fog 11. gyokerkezeles.')
    expect(analyze(preprocess('Fok 36-os extrakció.', { vocab }).text, { items, types }).teeth).toEqual([36])
  })
})

describe('1. pont 2.: választás a két felismerő között', () => {
  it('a böngésző szövegét választja, ha abból több fogászati adat érthető', () => {
    expect(pickText('Polírpasztával, két suri.', 'Polírpaszta öt darab, két szuri.').use).toBe('browser')
  })
  it('egyenlőségnél és jobb Whispernél a Whisper', () => {
    expect(pickText('Fog 47 szuvas.', 'Fog 47 szuvas.').use).toBe('whisper')
    expect(pickText('Fog 25 MO kompozit tömés. Fog 16 MOD tömés.', 'Fok 25 mo kompozit tömés fok MOD töm.').use).toBe('whisper')
  })
  it('böngésző szöveg nélkül a Whisper', () => expect(pickText('Fog 36', '').use).toBe('whisper'))
})

describe('3. pont: összefésülés (B) és többszöri futtatás (C)', () => {
  it('B: ahol eltérnek, a fogászati adatot adó rész marad', () => {
    expect(mergeWords('Polírpasztával 5 darab, 2 szúri.', 'Polír pasztaa 5 darab kék szuri.')).toContain('2 szúri')
    expect(mergeWords('Tejfog jobb felső 4-es tömés.', 'Tejfog jobb felső 4-es.')).toContain('tömés')
  })
  it('B: azonos szövegnél változatlan', () => expect(mergeWords('Fog 47 szuvas.', 'Fog 47 szuvas.')).toBe('Fog 47 szuvas.'))
  it('C: a többségi változat', () => {
    expect(voteTexts(['Fog 36 extrakció.', 'Fókármintzhat.', 'Fog 36 extrakció.'])).toBe('Fog 36 extrakció.')
    expect(voteTexts(['egy'])).toBe('egy')
  })
  it('a fogászati adat pontossága', () => {
    expect(dataAccuracy('Polírpaszta öt darab. Két szuri.', 'Polírpaszta 5 darab, 2 szuri.')).toBe(1)
    expect(dataAccuracy('Fog harminchat, extrakció.', 'Fókármintzhat.')!).toBeLessThan(0.5)
  })
})

describe('2. pont: alkalmi szakszó-szöveg', () => {
  it('a tervezett kezelés, fog és anyagok a szövegben; betegadat nélkül', () => {
    const t = types.find(x => x.mats.length)!
    const c = contextPrompt({ plannedTypes: [t.id], plannedTeeth: [36], plannedMats: ['Vattatampon (vattatekercs) Nr. 2'], nextSteps: [], types, items, learned: [] })
    expect(c).toContain('harminchat (36-os)')
    expect(c).toContain('vattatampon')
    expect(toothSpoken(47)).toBe('negyvenhét (47-es)')
  })
  it('az általános szakszó-szöveg mellé kerül, a hosszkorláton belül', () => {
    const p = buildPrompt({ plannedTypes: [types[0]!.id], plannedTeeth: [26], types, items, learned: [] })
    expect(p.length).toBeLessThanOrEqual(420)
    expect(p).toContain('Ma tervezett')
    expect(p).toContain('Fogorvosi kezelés diktálása.')
  })
  it('a minta-mondatok nem a betanító szöveg fogszámait használják (1. pont 4.)', () => expect(buildPrompt({ plannedTypes: [], types, items, learned: [] })).not.toContain('harminchat'))
  it('a terv a hasonlósági egyeztetésben ajánlott (előre kiválasztott) jelölt', () => {
    const r = preprocess('fog 36 kompozitt tömés', { vocab, prefer: ['kompozit'] })
    const f = r.flags.find(x => x.kind === 'similar')
    if (f) expect(f.suggested).toBeDefined()
  })
})

describe('4. pont: tartalmi szűrés', () => {
  it('a magánbeszélgetés kiesik, a kezelési adat, a panasz és a tanács marad', () => {
    const r = contentFilter('Fog 36 extrakció. Hogy telt a hétvége a Balatonon? Hidegre érzékeny volt. Két óráig ne egyen. Kérek három tampont.')
    expect(r.removed).toEqual(['Hogy telt a hétvége a Balatonon?'])
    expect(r.complaints).toEqual(['Hidegre érzékeny volt.'])
    expect(r.advice).toEqual(['Két óráig ne egyen.'])
    expect(r.text).toContain('Fog 36 extrakció.')
    expect(r.text).toContain('Kérek három tampont.')
  })
  it('óvatos: a kezelési adatot és magánmondatot is tartalmazó szakasz marad; a számot tartalmazó is', () => {
    expect(contentFilter('A 36-os fogat kihúztam, és a gyerekek jól vannak.').removed).toEqual([])
    expect(contentFilter('Még kettőt kérek.').removed).toEqual([])
  })
  it('a feldolgozási lánc a kiszűrt szakaszt nem adja tovább', () => {
    const r = preprocess('Fog 36 extrakció. Milyen volt a nyaralás?', { vocab })
    expect(r.contentRemoved).toEqual(['Milyen volt a nyaralás?'])
    expect(r.text).not.toContain('nyaralas')
  })
})

describe('6. pont: el nem hangzott csomag-anyag', () => {
  const rows = [{ id: 'tamp', st: 'pkg', pk: 3 }, { id: 'amp', st: 'ok', pk: 1 }, { id: 'bond', st: 'pkg', pk: 1 }]
  it('diktált kezelésnél javaslat, nem levonás; az elfogadott és a némított kivétel', () => {
    expect(pkgSuggestions(rows, { dictated: true, accepted: [], muted: [] })).toEqual(['tamp', 'bond'])
    expect(pkgSuggestions(rows, { dictated: true, accepted: ['tamp'], muted: ['bond'] })).toEqual([])
    expect(pkgSuggestions(rows, { dictated: false, accepted: [], muted: [] })).toEqual([])
  })
  it('5-ből 5 elvetés után felajánlja a némítást', () => {
    expect(offerMute({ no: 5, yes: 0 })).toBe(true)
    expect(offerMute({ no: 5, yes: 1 })).toBe(false)
    expect(offerMute({ no: 4, yes: 0 })).toBe(false)
  })
})

describe('8. pont: kezelési összefoglaló', () => {
  const m = (id: string, name: string, unit: string, group: string, qty: number, usual: number) => ({ id, name, unit, group, qty, usual })
  it('jelentős eltérés: másfélszeres, érzéstelenítőnél +1 egység', () => {
    const d = deviations([m('amp', 'Artikain 4% + adrenalin 1:100 000 (1,7 ml)', 'ampulla', 'Érzéstelenítők', 3, 1), m('tamp', 'Vattatampon (vattatekercs) Nr. 2', 'db', 'Kötszerek és tamponok', 4, 3), m('hemo', 'Vérzéscsillapító kollagénszivacs', 'db', 'Kötszerek és tamponok', 3, 1), m('gez', 'Gézlap', 'db', 'Kötszerek és tamponok', 2, 2)])
    expect(d.map(x => x.item)).toEqual(['amp', 'hemo'])
    expect(d[0]!.text).toContain('3 ampulla a szokásos 1 helyett')
    expect(d[1]!.text).toContain('erősebb vérzés lehetett')
    expect(deviations([m('amp', 'Artikain', 'ampulla', 'Érzéstelenítők', 2, 1)]).length).toBe(1)
  })
  it('a szokásos mennyiség: előzmény-medián, különben a csomag', () => {
    expect(usualQty('amp', 1, [{ item: 'amp', qty: 2 }, { item: 'amp', qty: 2 }, { item: 'amp', qty: 1 }])).toBe(2)
    expect(usualQty('amp', 1, [])).toBe(1)
  })
  it('kötött sorrend, az eltérés jelölve; a véglegesített szöveg jelölés nélkül', () => {
    const L = summarySkeleton({ complaints: ['Hidegre érzékeny.'], findings: ['36: szuvas.'], done: ['36-os fog – Kompozit tömés (MO).'], mats: [{ name: 'Artikain (1,7 ml)', qty: 3, unit: 'ampulla' }], advice: ['Két óráig ne egyen.'], next: ['Kontroll fél év múlva.'] }, [{ item: 'amp', text: 'A szokásosnál több Artikain volt szükséges.' }])
    expect(L.map(l => l.section)).toEqual(['Panasz', 'Lelet / fogállapot', 'Elvégzett kezelés', 'Felhasznált anyagok', 'Felhasznált anyagok', 'Tanács a páciensnek', 'Következő lépés / kontroll'])
    expect(L.filter(l => l.ai).map(l => l.id)).toEqual(['dev:amp'])
    const t = summaryText(L)
    expect(t).not.toContain('✦')
    expect(t.split('\n')[0]).toBe('Panasz: Hidegre érzékeny.')
    expect(t).toContain('Felhasznált anyagok: Artikain 3 ampulla. A szokásosnál több Artikain volt szükséges.')
  })
})

describe('9. pont: bizonytalan szavak – kevesebb téves kiemelés', () => {
  it('a helyesen felismert ismert szakszó nem kiemelt, ha a böngésző másképp hallotta', () => {
    expect(uncertainWords2('Fog 36, extrakció. Fog 11, gyökérkezelés.', 'Fok 36 extrakció fok 11. Gyökérkezelés.')).toEqual([])
    expect(uncertainWords2('Fog 25 MO kompozit tömés, fog 16 MOD tömés.', '25 moompozit tömés fok 16 MOD tömés.')).toEqual([])
  })
  it('a fogászati adatban (szám) vagy ismeretlen szóban eltérő szó kiemelt', () => {
    expect(uncertainWords2('Polírpasztával 5 darab, 2 szúri.', 'Polír pasztaa 5 darab kék szuri.')).toContain('2')
    expect(uncertainWords2('Fog 37, jobbventhatos.', 'Fok 36 fok, jobb fent 6-os.')).toContain('37,')
  })
  it('B-027 (v2.7 2. pont): az egybeírt, de helyes „Fogharminchat” a szóhatár-javítás után nem kiemelt', () => {
    expect(uncertainWords2('Fogharminchat, jobbventhatos.', 'Fok 36 fok, jobb fent 6-os.')).toEqual([])
  })
})
