// Demó v2.20 – gyűjtő v2.20 4. (4–9a.), 5. pont és B-094–B-106: a diktálás-értelmező. Minden mondat kitalált (a nyelvi jelenség azonos, az adat nem).
// @ts-expect-error – a Node típusdefiníciói nincsenek telepítve
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { defaultItems, defaultTypes } from '../app/utils/defaults'
import { analyze, analyzeItems, DEFAULT_STATUS_DICT, findTeeth, tokenize } from '../app/utils/parser'
import { preprocess } from '../app/utils/dict/pipeline'
import { buildVocab } from '../app/utils/dict/vocab'
import { LF_ROWS, lfFacts, lfSummary, lfVerdict } from '../app/utils/lfSet'
import { applyVariants, ensureV211 } from '../app/utils/v211'
import { ensureV220, kindred, plainAiItems, plainTypeId, rewriteV220 } from '../app/utils/v220'
import { addHeardMaterial, findNewMaterials, learnMatSynonym, matKw, matStem } from '../app/utils/newMaterial'
import { buildTasks } from '../app/utils/v22'
import { orderSuggestions } from '../app/utils/stock'
import { seed } from '../app/utils/seed'
import { norm } from '../app/utils/dates'
import { toothLabel } from '../app/utils/teeth'
import type { DB, Item } from '../app/utils/types'

const src = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8') as string
const items = defaultItems(), types = defaultTypes()
const ctx = (it: Item[] = items) => ({ items: it, types, vocab: buildVocab({ items: it, types, statusDict: DEFAULT_STATUS_DICT }), statusDict: DEFAULT_STATUS_DICT })
const C = ctx()
const F = (t: string, c = C) => lfFacts(t, c)
const mats = (t: string, it: Item[] = items) => preprocess(t, { vocab: ctx(it).vocab, materials: it, types }).flags.filter(f => f.kind === 'material')
const flags = (t: string) => preprocess(t, { vocab: C.vocab, materials: items, types }).flags

describe('5. pont: gyári szinonimák', () => {
  it('2.: fent = fenn = fönt = fönn = felül = felső; lent = lenn = alul = alsó', () => {
    for (const w of ['fent', 'fenn', 'fönt', 'fönn', 'felül', 'felső']) { expect(F(`Jobb ${w} 5, foghúzás.`).elvégzett, w).toEqual(['15:huzas']); expect(F(`Jobb ${w} hatos, foghúzás.`).elvégzett, w).toEqual(['16:huzas']) }
    for (const w of ['lent', 'lenn', 'alul', 'alsó']) expect(F(`Bal ${w} 5-ös, foghúzás.`).elvégzett, w).toEqual(['35:huzas'])
  })
  it('3. (B-096): minden felszínpár és -hármas mindkét sorrendben, egybeírva, kötőjellel, külön és rövidítve', () => {
    const N: Record<string, [string, string]> = { M: ['mezio', 'meziális'], O: ['okkluzo', 'okkluzális'], D: ['diszto', 'disztális'], V: ['bukko', 'bukkális'], L: ['lingvo', 'linguális'] }
    const L: Record<string, string> = { M: 'M', O: 'O', D: 'D', V: 'B', L: 'L' }
    const surf = (t: string) => [...(F(t).felszín || [])].sort()
    for (const [a, b] of [['M', 'O'], ['O', 'D'], ['M', 'D'], ['O', 'V'], ['O', 'L'], ['M', 'V'], ['D', 'L']] as const) for (const [x, y] of [[a, b], [b, a]] as const) {
      const want = [`37${x}`, `37${y}`].sort()
      for (const f of [`${N[x]![0]}${N[y]![1]}`, `${N[x]![0]}-${N[y]![1]}`, `${N[x]![0]} ${N[y]![1]}`, `${N[x]![1]} ${N[y]![1]}`]) expect(surf(`Harminchetes, ${f} tömés.`), f).toEqual(want)
      if (/[MOD]/.test(x + y)) expect(surf(`37-es, ${L[x]}${L[y]} tömés.`), L[x]! + L[y]!).toEqual(want)
    }
    for (const f of ['meziookkluzodisztális', 'disztookkluzomeziális', 'mezio-okkluzo-disztális', 'MOD', 'DOM', 'M-O-D']) expect(surf(`Huszonhatos, ${f} tömés.`), f).toEqual(['26D', '26M', '26O'])
  })
  it('3a.: az önálló B / P / L csak közvetlenül a fogszám és a tömés között felszín', () => {
    expect(F('45-ös, B tömés.').felszín).toEqual(['45V'])
    expect(F('25-ös P kompozit tömés.').felszín).toEqual(['25L'])
    expect(F('45-ös, L tömés.').felszín).toEqual(['45L'])
    for (const t of ['45-ös B terv szerint.', 'B vitamint javasoltam, 45-ös okkluzális tömés.', '45-ös foghúzás, B csoport.']) expect(F(t).felszín?.some(x => /V|L/.test(x)) || false, t).toBe(false)
  })
  it('4.: röntgen, exó, gyk., szutúra, fedőtömés, következő ülés', () => {
    for (const t of ['OP felvétel készült.', 'Panoráma.', 'Panorámát készítettünk.', 'OPG.']) expect(F(t).elvégzett, t).toEqual(['opg'])
    for (const t of ['CT felvétel készült.', 'Kúpsugaras CT.', 'CBCT.']) expect(F(t).elvégzett, t).toEqual(['vd11'])
    expect(F('27-es kisröntgen.').elvégzett).toEqual(['27:rtg'])
    expect(F('28-as exó.').elvégzett).toEqual(['28:huzas'])
    expect(F('A 17-es gyk. befejezése.').elvégzett).toEqual(['17:gyoker'])
    expect(F('17-es gyk.').elvégzett).toEqual(['17:gyoker'])
    expect(F('35-ös fedőtömés.').elvégzett).toEqual(['35:tomes'])
    expect(F('35-ös fedő tömés.').elvégzett).toEqual(['35:tomes'])
    expect(F('35-ös ideiglenes fedőtömés.').elvégzett).toEqual(['35:ideigtomes'])
    // a „panorámán látszik” lelet, nem felvétel
    expect(F('A panorámán jól látszik.').elvégzett).toEqual([])
  })
  it('5.: a szópárok a lefedettségi készletben (LF-087–122), mind ✓; az átírás ismételve sem változtat', () => {
    const rows = LF_ROWS.filter(r => r.id >= 'LF-087')
    expect(rows.map(r => r.id)).toEqual(Array.from({ length: 36 }, (_, k) => `LF-${String(87 + k).padStart(3, '0')}`))
    rows.forEach(r => { expect(lfVerdict(r.facts, F(r.text), r.absent).verdict, r.id).toBe('✓'); const a = rewriteV220(norm(r.text)); expect(rewriteV220(a), r.id).toBe(a) })
  })
})

describe('4. pont 9., 9a.: a kompozit színe a diktált fogszín', () => {
  it('Gradia = kompozit; A3 → A3-as, A2 / szín nélkül → az eddigi; a szín nem mennyiség', () => {
    expect(F('37-es nyaki tömés, Gradia A3.')).toMatchObject({ elvégzett: ['37:tomes'], anyag: ['komp3'], mennyiség: ['komp3=1'] })
    expect(F('37-es okkluzális tömés, A3-as kompozit.').anyag).toEqual(['komp3'])
    expect(F('37-es okkluzális tömés, két A3-as kompozit.').mennyiség).toEqual(['komp3=2'])
    expect(F('37-es okkluzális tömés Gradia A2-ből.').anyag).toEqual(['komp'])
    expect(F('37-es okkluzális tömés, kompozit.').anyag).toEqual(['komp'])
    expect(F('37 OD, Gradia.').elvégzett).toEqual(['37:tomes'])
    expect(F('45-ös okkluzális tömés. A3-as fogszín.').anyag).toEqual(['komp3'])
    // a korona fogszíne nem választ kompozitot a másik fog tömésének
    expect(F('45-ös okkluzális kompozit tömés. 21-es cirkónium korona, A3-as fogszín.').anyag).toEqual(['komp'])
  })
  it('a csomag A2-es kompozitját az A3-as váltja; két színnél megoszlik', () => {
    expect(applyVariants({ komp: 2, bond: 2 }, ['komp3'], items).pkg).toEqual({ komp3: 2, bond: 2 })
    expect(applyVariants({ komp: 2 }, ['komp', 'komp3'], items).pkg).toEqual({ komp: 1, komp3: 1 })
    expect(analyze('36 A2 kompozit tömés, 37 A3 kompozit tömés.', { items, types }).typeMat!.sort()).toEqual(['komp', 'komp3'])
  })
  it('mintakészlet: Ionoseal, folyékony kompozit, A3-as kompozit; a próbaanyagok (Fuji Plus, PRF, sticky bone) nincsenek benne', () => {
    expect(items.map(i => i.id)).toEqual(expect.arrayContaining(['ionoseal', 'kompflow', 'komp3']))
    expect(items.some(i => /fuji|prf|sticky/i.test(i.name + i.kw.join()))).toBe(false)
    expect(F('A 14-es tömésnél Gradia Flow, folyékony kompozit.').anyag).toEqual(['kompflow'])
  })
})

describe('4. pont 4–8.: ismeretlen anyag', () => {
  it('anyagra utaló környezetben jelez, a kimondott névvel (rag nélkül)', () => {
    const N = (t: string) => mats(t).map(f => f.data!.name)
    expect(N('46-os okkluzális tömés, alábélelésnek Dycal.')).toEqual(['Dycal'])
    expect(N('Foghúzás 37, a sebbe sticky bone, majd PRF került.')).toEqual(['Sticky bone', 'PRF'])
    expect(N('A 14-es koronát Fuji Plusszal rögzítettük.')).toEqual(['Fuji Plus'])
    expect(N('Két adag Biodentine a 36-osra.')).toEqual(['Biodentine'])
    expect(N('Használtunk MTA-t a 36-oson.')).toEqual(['MTA'])
    expect(N('47-es gyökértömés, rezinbázisú sealer.')).toEqual(['Rezinbázisú sealer'])
    expect(N('45-ös okkluzális tömés, A1-es kompozit.')).toEqual(['Kompozit tömőanyag A1'])
  })
  it('köznapi szóra, ismert anyagra, tagadásra, eszközre nem jelez', () => {
    for (const t of ['A páciens kedves volt, gyorsan végeztünk.', 'Használtunk operációs mikroszkópot.', 'Nem használtunk PRF-et.', 'Foghúzás 37, varrat, két gézlap a sebre.', 'Alábélelésnek Ionoseal, 46-os tömés.', 'Ragasztás után ellenőriztük a harapást.',
      'Kovács Anna kíséri a beteget.', 'A sebre hideg borogatást ajánlottam.', '46-os MOD kompozit tömés.']) expect(mats(t), t).toEqual([])
    const quiet = LF_ROWS.filter(r => mats(r.text).length).map(r => r.id)
    expect(quiet).toEqual([])
  })
  it('jóváhagyás után törzsadat + felismerés kérdés nélkül, a kimondott mennyiséggel; jóváhagyás nélkül egyik sem', () => {
    const db = { items: defaultItems() }, t = 'Foghúzás 37, a sebbe két adag PRF.'
    const f = mats(t, db.items)[0]!
    expect(F(t, ctx(db.items)).anyag).toEqual([])
    const it = addHeardMaterial(db, String(f.data!.name), String(f.data!.heard), () => 'x1')
    expect(it).toMatchObject({ name: 'PRF', incomplete: true, stock: 0, price: 0 })
    expect(mats(t, db.items)).toEqual([])
    expect(F(t, ctx(db.items)).mennyiség).toEqual([`${it.id}=2`])
    // ugyanazon a néven nem keletkezik második anyag
    expect(addHeardMaterial(db, 'prf', 'prf', () => 'x2').id).toBe(it.id)
  })
  it('7.: félrehallott név → meglévő anyag; a hallott alak a szinonimája', () => {
    const it = defaultItems(), t = '45-ös okkluzális tömés, alábélelésre Ionosz jövő.'
    const f = mats(t, it)[0]!
    expect(f.data!.heard).toBe('ionosz jovo')
    expect(f.choices.map(c => c.id)).toContain('item:ionoseal')
    learnMatSynonym(it.find(i => i.id === 'ionoseal')!, String(f.data!.heard))
    expect(mats(t, it)).toEqual([]); expect(F(t, ctx(it)).anyag).toContain('ionoseal')
  })
  it('a következő alkalomra mondott új anyag jelölve, ma nem fogy', () => {
    const f = mats('Következő alkalommal a korona rögzítése Fuji Plusszal.')
    expect(f).toHaveLength(1); expect(f[0]!.data!.next).toBe(true)
  })
  it('rag levágása és kulcsszó', () => {
    expect(matStem('plusszal', true, false)).toBe('plus'); expect(matStem('cemmel', true, false)).toBe('cem'); expect(matStem('mta-val', true, false)).toBe('mta')
    expect(matKw('Fuji Plus')).toBe('fuji* plus*')
    expect(findNewMaterials('', '', C.vocab)).toEqual([])
  })
  it('8.: „adatai hiányosak” – Teendő az asszisztensnek, rendelési javaslat és készletlevonás nélkül; az érintéses felület elemei', () => {
    const db = seed(); const it = addHeardMaterial(db, 'Vitrebond', 'vitrebond', () => 'v')
    expect(buildTasks(db).filter(t => t.kind === 'material').map(t => [t.ref, t.status])).toEqual([[it.id, 'adatai hiányosak']])
    expect(orderSuggestions(db).some(s => s.item.id === it.id)).toBe(false)
    const v = src('../app/components/dict/AskBlock.vue') // v2.25 5. pont 1a.: a kérdésblokkban
    for (const d of ['kerdes-nev', 'kerdes-valasz', 'kerdes-anyag', 'kerdes-rendben']) expect(v).toContain(`data-test="${d}"`)
    expect(src('../app/components/modals/ItemModal.vue')).toContain('delete i.incomplete')
  })
})

describe('B-094–B-100: tömés és gyökérkezelés', () => {
  it('B-094: „alábélelésnek …” a tömés részlete; fogsornál a fogsor-tétel; önállóan gyógyszeres alábélelés', () => {
    expect(F('Alábélelésnek folyékony kompozit meg Ionoseal került be, a 27-es fog disztookkluzális tömése kompozitból készült.')).toMatchObject({ elvégzett: ['27:tomes'], anyag: expect.arrayContaining(['komp', 'ionoseal', 'kompflow']) })
    for (const t of ['Alsó fogsor alábélelése.', 'A teljes protézis alábélelése.', 'Protézis alábélelés.']) expect(F(t).elvégzett, t).toEqual(['ki08'])
    expect(F('27-es alábélelés.').elvégzett).toEqual(['27:to04'])
    expect(F('27-es okkluzális tömés, gyógyszeres alábélelés.').elvégzett!.sort()).toEqual(['27:to04', '27:tomes'])
  })
  it('B-095: „fenn” + okkluzo-összetétel + a Gradia termékváltozata → 15 OD tömés', () => {
    const f = F('Jobb fenn 5 a fog, Ionoseal alábélelésnek, fölé Gradia Posterior A2, okkluzodisztális tömés.')
    expect(f).toMatchObject({ fogszám: ['15'], elvégzett: ['15:tomes'] }); expect(f.felszín!.sort()).toEqual(['15D', '15O']); expect(f.anyag!.sort()).toEqual(['ionoseal', 'komp'])
  })
  it('B-097: a tágítás mérete nem fogszám és nem darabszám; a gyökérnév nem felszín; a gyógyszeres tömés a gyökérkezelt fogra', () => {
    const f = F('Bal alsó 7-es gyökérkezelés, a disztális csatorna 40-esig, a meziobukkális és meziolingvális gyökér 35-ösig FKG géppel tágítva, kalcium-hidroxid paszta, ideiglenes tömés.')
    expect(f.fogszám).toEqual(['37']); expect(f.felszín).toEqual([]); expect(f.elvégzett).toEqual(expect.arrayContaining(['37:gyoker', '37:gy04'])); expect(f.anyag).not.toContain('resz'); expect(f.anyag).not.toContain('gutta'); expect(f.anyag).not.toContain('polir')
    expect(F('37-es gyökérkezelés, 25-ösig tágítva.')).toMatchObject({ fogszám: ['37'], anyag: [] })
    expect(F('37-es gyökérkezelés, harmincötösig tágítottuk.')).toMatchObject({ fogszám: ['37'], anyag: [] })
    expect(F('37-es gyökérkezelés, 45-ös tágítóval.')).toMatchObject({ fogszám: ['37'], mennyiség: ['resz=1'] })
    expect(F('37-es gyökérkezelés, 3 reszelő.').mennyiség).toEqual(['resz=3'])
    // tágítás nélkül a 25-ös, 35-ös fogszám marad; a tömés felszíne gyökérkezelés mellett is
    expect(F('35-ös gyökérkezelés.').fogszám).toEqual(['35'])
    expect(F('A 34-estől a 35-ösig fémkerámia híd.').fogszám).toEqual(['34', '35'])
    expect(F('35-ös gyökérkezelés, disztális kompozit tömés.').felszín).toEqual(['35D'])
  })
  it('B-098: guttapercha csak guttapercha / gyökértöltő csúcsra; kalcium-hidroxid paszta nem polírpaszta; a polírpaszta jó', () => {
    expect(F('Tágítás csúcsig.').anyag).toEqual([])
    expect(F('Kalcium-hidroxid pasztát tettem be.').anyag).toEqual(['caoh'])
    expect(F('Négy guttapercha csúcs.').mennyiség).toEqual(['gutta=4']); expect(F('Két gyökértöltő csúcs.').mennyiség).toEqual(['gutta=2'])
    expect(F('Három adag polírpaszta.').mennyiség).toEqual(['polir=3']); expect(F('Polír paszta.').anyag).toEqual(['polir'])
  })
  it('B-099: gyökértömés + fedőtömés külön tétel; a fogszín csak a kompozit tömésen; a kónicitás nem fog és nem mennyiség', () => {
    const t = 'Jobb lent 5-ös végleges gyökértömés, guttapercha 6-os kónicitású csúccsal, fölé fedőtömés Gradia A3.'
    expect(F(t)).toMatchObject({ fogszám: ['45'], elvégzett: ['45:gy03', '45:tomes'], mennyiség: expect.arrayContaining(['gutta=1']) })
    const s = lfSummary(t, C).map(l => l.text)
    expect(s.find(x => x.includes('gyökértömés') && x.startsWith('45'))).not.toContain('fogszín')
    expect(s.find(x => x.includes('kompozit'))).toContain('fogszín A3')
  })
  it('B-100: szutúra → sebészi varróanyag', () => {
    expect(F('Foghúzás 28, fedésnek szutúra.')).toMatchObject({ elvégzett: ['28:huzas', '28:varras'], anyag: ['varrat'] })
    expect(F('28-as, szutúraszedés.').elvégzett).toEqual(['28:varratszedes'])
  })
})

describe('B-101, B-102: AI-értelmezés', () => {
  it('B-101: a speciális változat csak kimondva', () => {
    const ai = [{ tooth: 27, typeId: 'huzas' }, { tooth: 27, typeId: 'ss03' }]
    expect(plainAiItems(ai, 'Bal felső hetes foghúzás, extrakció.', types)).toEqual([{ tooth: 27, typeId: 'huzas' }])
    expect(plainTypeId('ss03', 'Nehéz foghúzás, fogszétvágással.', types)).toBe('ss03')
    expect(plainTypeId('ss04', 'Foghúzás 27.', types)).toBe('huzas'); expect(plainTypeId('ss04', 'Sebészi foghúzás.', types)).toBe('ss04')
    expect(plainTypeId('to02', 'Kompozit tömés.', types)).toBe('tomes'); expect(plainTypeId('hid_2', 'Fémkerámia híd.', types)).toBe('hid')
    expect(plainTypeId('gyoker', 'Gyökérkezelés.', types)).toBe('gyoker')
    const w = src('../worker/index.ts'); expect(w).toContain('plainAiItems('); expect(w).toContain('CSAK akkor adj, ha a szövegben szó szerint elhangzott')
  })
  it('B-102: rokon műveletek; a fogszám ragja helyes', () => {
    const T = (id: string) => types.find(t => t.id === id)
    expect(kindred(T('huzas'), T('ss03'))).toBe(true); expect(kindred(T('hid'), T('hid_2'))).toBe(true); expect(kindred(T('huzas'), T('tomes'))).toBe(false); expect(kindred(T('gyoker'), T('rtg'))).toBe(false)
    expect([16, 24, 36, 45, 13].map(toothLabel)).toEqual(['16-os fog', '24-es fog', '36-os fog', '45-ös fog', '13-as fog'])
    for (const f of ['../app/stores/treatment.ts', '../app/utils/lfSet.ts', '../app/utils/dict/review.ts', '../app/utils/v22.ts']) expect(src(f), f).not.toMatch(/\}-es fog|\+ '-es fog/)
  })
})

describe('B-103–B-106', () => {
  it('B-103: a felsorolt további pozíciók ugyanabba a kvadránsba; mennyiség, méret nem lesz fog', () => {
    const T = (t: string) => findTeeth(tokenize(t)).map(m => m.n)
    expect(T('Jobb alsó 5-ös, 7-es.')).toEqual([45, 47]); expect(T('Jobb alsó 4-es, 5-ös és 7-es tömés.')).toEqual([44, 45, 47]); expect(T('Bal felső hármas, ötös.')).toEqual([23, 25])
    expect(T('Bal felső 3-as, jobb alsó 7-es.')).toEqual([23, 47])
    for (const t of ['Bal alsó 6-os, 5 tampon.', 'Bal alsó 6-os, 2-es ampulla.', 'Bal alsó 6-os, 4-es kónicitású csúcs.', 'Bal alsó 6-os, 30-asig tágítva.']) expect(T(t), t).toEqual([36])
  })
  it('B-104: egy cirkónium híd a kimondott fogakkal; tartomány, fémkerámia híd és cirkónium korona változatlan', () => {
    const t = 'Lenyomattal, ideiglenes koronával készült a jobb felső 3-as, 5-ös cirkonkerámia híd.'
    const f = F(t)
    // v2.22 3–4. pont: a pótolt 14-es hídtag, a kimondott ideiglenes korona tagonként
    expect(f.elvégzett.sort()).toEqual(['13+14+15:hid_2', '13:ko07', '14:ko07', '15:ko07']); expect(f.fogszám.sort()).toEqual(['13', '14', '15']); expect(f.állapot).toEqual(['14:hidtag'])
    expect(F('13-tól 15-ig cirkónium híd.')).toMatchObject({ elvégzett: ['13-15:hid_2'], állapot: ['14:hidtag'] })
    expect(F('13-as, 15-ös fémkerámia híd.').elvégzett).toEqual(['13+14+15:hid']); expect(F('13-tól 15-ig híd.').elvégzett).toEqual(['13-15:hid'])
    expect(F('13-as cirkónium korona.').elvégzett).toEqual(['13:ko03'])
    const h = types.find(x => x.id === 'hid_2')!, k = types.find(x => x.code === 'KO03')!
    expect(h).toMatchObject({ price: k.price, group: 'KO', variantOf: 'hid', span: true, unit: 'tag' })
  })
  it('B-105: a „Következő ülésben …” mondat teendő; ma nincs tétel és anyag; puszta „ragasztás” nem Bond', () => {
    const f = F('14-es cirkónium korona. Következő ülésben átadás, ragasztás, két ampulla érzéstelenítő.')
    expect(f.elvégzett).toEqual(['14:ko03']); expect(f.javaslat).toEqual(['14:cementezes']); expect(f.anyag).toEqual([])
    expect(lfSummary('14-es cirkónium korona. Következő ülésben átadás, két ampulla érzéstelenítő.', C).map(l => `${l.section}: ${l.text}`)).toContain('Terv / következő teendő: Anyag a következő alkalomra: Artikain 4% + adrenalin 1:100 000.')
    expect(F('Következő alkalommal 36-os okkluzális tömés, kompozit. Ma fogkő-eltávolítás.')).toMatchObject({ elvégzett: ['fogko'], javaslat: ['36:tomes'], anyag: [] })
    expect(F('Ragasztás.').anyag).toEqual([]); expect(F('Savazás, bond, kompozit.').anyag).toContain('bond'); expect(F('Ragasztót használtam.').anyag).toEqual(['bond'])
    expect(F('A 21-es koronát beragasztottuk.').elvégzett).toEqual(['21:cementezes'])
    expect(analyzeItems('36-os tömés, következő alkalommal kontroll.', { items, types }).done.map(d => d.typeId)).toEqual(['tomes'])
  })
  it('B-106: köznapi szóra nincs kérdés; a valódi félrehallásra marad', () => {
    for (const w of ['együtt', 'pedig', 'tovább', 'szépen', 'alaposan', 'egyszerre', 'közben', 'később']) expect(flags(`A tömés ${w} elkészült, 36-os fog.`), w).toEqual([])
    expect(flags('36-os fog, kompozid tömés, gyökérkezelő oldat.').some(f => f.kind === 'similar') || preprocess('36-os kompozid tömés.', { vocab: C.vocab }).text.includes('kompozit')).toBe(true)
  })
})

describe('migráció: a böngészőben tárolt adatok', () => {
  const old = (): DB => {
    const db = seed(); delete db.v220
    db.items = db.items.filter(i => !['komp3', 'kompflow', 'ionoseal'].includes(i.id)); db.types = db.types.filter(t => t.id !== 'hid_2')
    const K: Record<string, string[]> = { gutta: ['gutta*', 'csucs*', 'csuccsal', 'gyokertolt*', 'sajat*'], polir: ['polirpaszt*', 'paszt*'], bond: ['bond*', 'ragaszt*', 'adheziv*'], komp: ['kompozit*', 'kapszul*'] }
    db.items.forEach(i => { if (K[i.id]) i.kw = K[i.id]! }); db.items.find(i => i.id === 'gutta')!.stock = 7
    db.types.find(t => t.code === 'KI08')!.kw = ['fogsor alabelel*', 'alabeleles*']; delete db.types.find(t => t.id === 'hid')!.variantLabel
    return db
  }
  it('a téves gyári kulcsszavak kikerülnek, a saját kulcsszó, készlet és páciens marad; az új anyagok és a cirkónium híd bekerülnek; csak egyszer fut', () => {
    const db = old(), n = db.patients.length, a = db.appointments.length
    ensureV220(ensureV211(db))
    const it = (id: string) => db.items.find(i => i.id === id)!
    expect(it('gutta').kw).toEqual(expect.arrayContaining(['gutta*', 'sajat*'])); expect(it('gutta').kw).not.toContain('csucs*'); expect(it('gutta').stock).toBe(7)
    expect(it('polir').kw).not.toContain('paszt*'); expect(it('bond').kw).toEqual(['bond*', 'adheziv*']); expect(it('komp').kw).toContain('gradia*')
    for (const id of ['komp3', 'kompflow', 'ionoseal']) expect(it(id), id).toBeTruthy()
    expect(db.types.find(t => t.id === 'hid_2')).toBeTruthy(); expect(db.types.find(t => t.id === 'hid')!.variantLabel).toBe('fémkerámia')
    expect(db.types.find(t => t.code === 'KI08')!.kw).not.toContain('alabeleles*')
    expect([db.patients.length, db.appointments.length]).toEqual([n, a])
    // a felhasználó által később visszatett kulcsszó megmarad
    it('polir').kw.push('paszt*'); ensureV220(db); expect(it('polir').kw).toContain('paszt*')
  })
  it('a már felvett, azonos nevű saját anyag mellé nem kerül második', () => {
    const db = old(); db.items.push({ ...db.items[0]!, id: 'sajat1', name: 'Ionoseal', kw: ['ionoseal*'] })
    ensureV220(ensureV211(db)); expect(db.items.filter(i => /ionoseal/i.test(i.name))).toHaveLength(1)
  })
})
