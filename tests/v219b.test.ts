// Demó v2.19b – gyűjtő v2.19 3–10. pont: a diktálás-értelmező életszerű mondatai (tagadás – B-092, eltávolítás-igék – B-093, felsorolt fogak,
// távirati diktálás, a gyökérkezelés lépései, jövő / befejezett alak, ritka fogszám-alakok és felismerő-torzítás, a tesztkészlet megújítása).
// A regressziós tesztek a pontokban szereplő mondatokkal, a kezelés teljes láncán (előfeldolgozás → értelmezés → tételek / anyagok / fogállapot).
// @ts-expect-error – a Node típusdefiníciói nincsenek telepítve
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { defaultItems, defaultTypes } from '../app/utils/defaults'
import { analyze, analyzeItems, analyzeStatus, DEFAULT_STATUS_DICT, findTeeth, inferredPairs, negatedFacts, removalNotes, rootStepLines, tokenize } from '../app/utils/parser'
import { preprocess } from '../app/utils/dict/pipeline'
import { buildVocab } from '../app/utils/dict/vocab'
import { BASE_ROWS } from '../app/utils/dict/base'
import { LF_ROWS, LF_SUM, RENUMBERED, lfFacts, lfItems, lfSummary, lfVerdict, mergeLf } from '../app/utils/lfSet'
import { statusOfSentences, classifySentence } from '../app/utils/v212c'
import { assembleItems } from '../app/utils/v27d'
import { ensureV219b, insertLines, joinSplitTerms, negItemsExpand, negNotes, removalObject, rewriteRemoval, rootStepsOf } from '../app/utils/v219b'
import { buildLifeSet, buildSet } from './accuracy/set'
import { VERSION_LINE } from '../app/utils/meta'
import type { DB } from '../app/utils/types'

const src = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8') as string
const items = defaultItems(), types = defaultTypes()
const vocab = buildVocab({ items, types, statusDict: DEFAULT_STATUS_DICT })
const C = { items, types, vocab, statusDict: DEFAULT_STATUS_DICT }
const st = { items, types }
const pre = (t: string) => preprocess(t, { vocab, contentFilter: false }).text
/** a teljes lánc adatai (mint a kezelés feldolgozása): fog, felszín, elvégzett, javaslat, anyag, mennyiség, állapot */
const F = (t: string) => lfFacts(t, C)
const sum = (t: string) => lfSummary(t, C).map(l => `${l.section}: ${l.text}`)

describe('3. pont (B-092): tagadás', () => {
  it('„A 36-ost nem húztuk ki, csak ideiglenes tömést kapott.” → 36 ideiglenes tömés, foghúzás nincs (a tagadás csak a saját mondatrészére hat)', () => {
    const f = F('A 36-ost nem húztuk ki, csak ideiglenes tömést kapott.')
    expect(f.elvégzett).toEqual(['36:ideigtomes'])
    expect(f.fogszám).toEqual(['36'])
  })
  it('„Nem kellett érzésteleníteni.” és „Érzéstelenítés nélkül dolgoztunk.” → nincs érzéstelenítő-levonás', () => {
    for (const t of ['Nem kellett érzésteleníteni.', 'Érzéstelenítés nélkül dolgoztunk.']) {
      const f = F(t)
      expect(f.anyag, t).toEqual([])
      expect(negatedFacts(pre(t), st).items, t).toEqual(['amp'])
    }
  })
  it('„A páciens nem kért érzéstelenítést, a 36-ost nem tömtük.” → nincs tömés, nincs érzéstelenítő; a tagadott tételből nincs fogállapot', () => {
    const t = 'A páciens nem kért érzéstelenítést, a 36-ost nem tömtük.'
    const f = F(t)
    expect(f.elvégzett).toEqual([]); expect(f.anyag).toEqual([]); expect(f.állapot).toEqual([])
    expect(negatedFacts(pre(t), st)).toEqual({ pairs: [{ tooth: 36, typeId: 'tomes' }], items: ['amp'] })
  })
  it('tagadó kifejezések: „nem” + ige, „nem kellett”, „nem kért”, „… nélkül”, „elmaradt”, „nem történt”, „nem végeztük el”, „mégsem”', () => {
    const none = (t: string) => analyzeItems(pre(t), st).done.length === 0 && Object.keys(analyze(pre(t), st).qty).length === 0
    expect(none('A foghúzás elmaradt.')).toBe(true)
    expect(none('Gyökérkezelés nem történt.')).toBe(true)
    expect(none('A tömést nem végeztük el.')).toBe(true)
    expect(none('A 46-ost mégsem húztuk ki.')).toBe(true)
    expect(none('Tampon nélkül.')).toBe(true)
  })
  it('5.: a javító „nem” változatlanul működik („Nem, a 37-es.”, „Három, nem, négy tampon.”, „nem 3, hanem 5”)', () => {
    expect(F('Fog harminchat, kompozit tömés. Nem, a harminchetes.').elvégzett).toEqual(['37:tomes'])
    expect(F('Három, nem, négy tampon.').mennyiség).toEqual(['tamp=4'])
    expect(analyze(pre('Nem 3, hanem 5 polírpaszta.'), st).qty).toEqual({ polir: 5 })
    expect(tokenize('nem, a 37-es')).toEqual(['nem', '|', 'a', '37', 'es'])
  })
  it('4.: a csomag szerint előre bejelölt anyag (érzéstelenítő) a kimondott tagadással kiesik – az injekciós tűvel együtt (az öblítőtű marad)', () => {
    expect(negItemsExpand(['amp'], items).sort()).toEqual(['amp', 'amp2', 'lido', 'mepi', 'topik', 'tu', 'tu2', 'tu3'].sort())
    expect(negItemsExpand(['tamp'], items)).toEqual(['tamp'])
    const tx = src('../app/stores/treatment.ts')
    expect(tx).toContain('negItemsExpand(negated.value.items, db.value.items)')
    expect(tx).toContain('if (!x.extra.includes(id) && x.overrides[id] === undefined) delete pkg[id]')
  })
  it('7.: az előnézetben a tagadott művelet / anyag áthúzva, „nem történt” jelzéssel; a mentett tételek közé nem kerül', () => {
    const v = src('../app/pages/kezeles.vue')
    expect(v).toContain('data-test="nem-tortent"')
    expect(v).toMatch(/<s>\{\{ n\.label \}\}<\/s> <span class="badge b-gray">nem történt<\/span>/)
    expect(src('../app/stores/treatment.ts')).toContain('const negatedView = computed')
  })
  it('8.: az előjegyzett tétel tagadása („a tömést ma nem csináltuk meg”) „nem végeztük el”, díj nélkül; a terv megmarad', () => {
    const neg = negatedFacts(pre('A tömést ma nem csináltuk meg.'), st)
    expect(neg.pairs).toEqual([{ tooth: null, typeId: 'tomes' }])
    const base = { planItems: [{ tooth: 36, typeId: 'tomes', surfaces: ['O'] }], dictDone: [], assign: {}, teeth: [36], types: ['tomes'], rmPairs: [], itemState: {}, notDone: {}, hasPlan: true, isBound: () => true, surfaces: {}, fee: () => 39500 } as never
    const a = assembleItems(base)
    expect(a[0]).toMatchObject({ state: 'planned', fee: 39500 })
    const b = assembleItems({ ...(base as object), negDone: neg.pairs } as never)
    expect(b[0]).toMatchObject({ state: 'notdone', fee: 0, note: 'diktálás: nem végeztük el' })
    expect(src('../app/stores/treatment.ts')).toContain("notDone.push({ tooth: i.tooth, typeId: i.typeId, note: 'diktálás: nem végeztük el' })")
  })
  it('9.: a csomag szerint várt, de elmaradt lépés megjegyzésként az összefoglalóba („Érzéstelenítés nem történt.”)', () => {
    expect(sum('Nem kellett érzésteleníteni.')).toEqual(['Megjegyzés: Érzéstelenítés nem történt.'])
    expect(sum('A páciens nem kért érzéstelenítést, a 36-ost nem tömtük.')).toEqual(['Megjegyzés: 36: esztétikus tömés nem történt.', 'Megjegyzés: Érzéstelenítés nem történt.'])
    // a mégis elvégzett tétel nem kerül megjegyzésbe
    expect(negNotes({ pairs: [{ tooth: 36, typeId: 'huzas' }], items: [] }, types, items, [{ tooth: 36, typeId: 'huzas' }])).toEqual([])
  })
})

describe('4. pont (B-093): „eltávolít”, „levesz” – a tárgy dönt', () => {
  it('„…a negyvenhatoson fogkő van, azt eltávolítottuk, utána polírozás.” → fogkő-eltávolítás, foghúzás nincs', () => {
    const f = F('Akkor kezdjük, a páciens panaszmentes, a negyvenhatoson fogkő van, azt eltávolítottuk, utána polírozás.')
    expect(f.elvégzett).toEqual(['fogko'])
  })
  it('„A régi tömést eltávolítottam a 36-osból.” → nincs új tömés tétel; megjegyzés az összefoglalóban', () => {
    const t = 'A régi tömést eltávolítottam a 36-osból.'
    expect(F(t).elvégzett).toEqual([])
    expect(removalNotes(pre(t), st)).toEqual(['36: régi tömés eltávolítva.'])
    expect(sum(t)).toEqual(['Megjegyzés: 36: régi tömés eltávolítva.'])
    // ha új tömés is elhangzik, az az egyetlen tömés tétel
    expect(F('A régi tömést eltávolítottam a 36-osból, utána MO kompozit tömés.').elvégzett).toEqual(['36:tomes'])
  })
  it('„A 21-es fogon a régi koronát levettük.” → Korona eltávolítása (KO06, 9 000 Ft), a fog állapota nem „korona”', () => {
    const f = F('A 21-es fogon a régi koronát levettük.')
    expect(f.elvégzett).toEqual(['21:ko06']); expect(f.állapot).toEqual([])
    expect(types.find(t => t.id === 'ko06')).toMatchObject({ name: 'Korona eltávolítása', price: 9000 })
  })
  it('2.: „Varratot eltávolítottam / kiszedtem” → varratszedés', () => {
    expect(F('Varratot eltávolítottam a 46-oson.').elvégzett).toEqual(['46:varratszedes'])
    expect(F('A 46-oson a varratot kiszedtem.').elvégzett).toEqual(['46:varratszedes'])
  })
  it('5. regresszió: „Fogkő eltávolítva, polírozás.”, „A 46-osról a fogkövet eltávolítottam.”, „Foghúzás 46.”, „Kivettem a nyolcast alul balra.”', () => {
    expect(F('Fogkő eltávolítva, polírozás.').elvégzett).toEqual(['fogko'])
    expect(F('A 46-osról a fogkövet eltávolítottam.').elvégzett).toEqual(['fogko'])
    expect(F('Foghúzás 46.').elvégzett).toEqual(['46:huzas'])
    expect(F('Kivettem a nyolcast alul balra.').elvégzett).toEqual(['38:huzas'])
    // a fog tárgyként: foghúzás; a puszta fogszám mellett a „kivettem” kétes marad (⚠ kérdés)
    expect(F('Eltávolítottam a 36-ost.').elvégzett).toEqual(['36:huzas'])
    expect(preprocess('36-os kivettem', { vocab }).flags.some(f => f.kind === 'ambig')).toBe(true)
  })
  it('a tárgy felismerése és az átírás (fogkő / varrat / korona / régi tömés / fog; régi gyökértömés változatlan)', () => {
    expect(removalObject('azt eltavolitottuk', 'a negyvenhatoson fogko van')).toBe('fogko')
    expect(removalObject('a regi tomest eltavolitottam a 36-osbol')).toBe('tomes')
    expect(removalObject('a regi koronat levettuk')).toBe('korona')
    expect(removalObject('kivettem a nyolcast')).toBe('tooth')
    expect(rewriteRemoval('a regi gyokertomes eltavolitasa, revizio')).toBe('a regi gyokertomes eltavolitasa, revizio')
    expect(F('Huszonhat, a régi gyökértömés eltávolítása, revízió.').elvégzett).toEqual(['26:gy06'])
  })
})

describe('5. pont: felsorolt fogak közös művelettel, felszínnel vagy állapottal', () => {
  it('„36, 37 okkluzális tömés.” → 36 O és 37 O tömés', () => {
    const f = F('36, 37 okkluzális tömés.')
    expect(f.elvégzett).toEqual(['36:tomes', '37:tomes']); expect(f.felszín).toEqual(['36O', '37O'])
  })
  it('„Harminchat, harminchét, tömés.” → 36 és 37 tömés', () => {
    expect(F('Harminchat, harminchét, tömés.').elvégzett).toEqual(['36:tomes', '37:tomes'])
  })
  it('„A 36-os és a 37-es fogon okkluzális kompozit tömés.” → a felszín mindkét fogon; a „tömés” szóból nincs „tömött” állapot', () => {
    const f = F('A 36-os és a 37-es fogon okkluzális kompozit tömés.')
    expect(f.felszín).toEqual(['36O', '37O']); expect(f.elvégzett).toEqual(['36:tomes', '37:tomes']); expect(f.állapot).toEqual([])
  })
  it('„A tizennyolc, huszonnyolc, harmincnyolc, negyvennyolc hiányzik.” → mind a négy hiányzik (státusz-mondatként is)', () => {
    expect(F('A tizennyolc, huszonnyolc, harmincnyolc, negyvennyolc hiányzik.').állapot).toEqual(['18:hianyzik', '28:hianyzik', '38:hianyzik', '48:hianyzik'])
    expect(Object.keys(statusOfSentences([pre('A tizennyolc, huszonnyolc, harmincnyolc, negyvennyolc hiányzik.')], DEFAULT_STATUS_DICT).teeth)).toEqual(['18', '28', '38', '48'])
    expect(Object.keys(analyzeStatus('tizennyolcas, huszonnyolcas hianyzik', DEFAULT_STATUS_DICT, 'permanent').teeth)).toEqual(['18', '28'])
  })
  it('2.: fogonként külön felszín („36 MO, 37 DO tömés”) – a saját felszín marad; a közös rövidítés („36, 37 MO tömés”) mindkettőé', () => {
    const f = F('36 MO, 37 DO tömés.')
    expect(f.felszín).toEqual(['36M', '36O', '37D', '37O']); expect(f.elvégzett).toEqual(['36:tomes', '37:tomes'])
    expect(F('36, 37 MO tömés.').felszín).toEqual(['36M', '36O', '37M', '37O'])
  })
  it('3–4.: a tartomány a meglévő szabály szerint; mennyiségként is érthető szám anyag mellett nem fogszám-lista; mondaton át nem köt össze', () => {
    expect(F('Híd tizennégytől tizenhatig.').elvégzett).toEqual(['14-16:hid'])
    expect(F('Harminchat, két tampon.')).toMatchObject({ fogszám: ['36'], mennyiség: ['tamp=2'], elvégzett: [] })
    expect(F('Fog tizenhat. Fog harminchat, tömés.').elvégzett).toEqual(['36:tomes'])
    expect(F('A 17-es és a 27-es hiányzik.').állapot).toEqual(['17:hianyzik', '27:hianyzik'])
    // a pontosító mondatrész nem felsorolás (a meglévő működés marad)
    expect(F('Fog 21, nem a 22-es, tömés.').elvégzett).toEqual(['22:tomes'])
  })
})

describe('6. pont: távirati diktálás', () => {
  it('„Na jó, a 36-os, az MO, kompozit, A3-as színnel.” → 36 MO tömés, kompozit, fogszín A3 (a töltelékszavak nem zavarnak)', () => {
    const t = 'Na jó, a 36-os, az MO, kompozit, A3-as színnel.'
    const f = F(t)
    expect(f).toMatchObject({ fogszám: ['36'], felszín: ['36M', '36O'], elvégzett: ['36:tomes'], anyag: ['komp3'] /* v2.20 4. pont 9.: A3-as fogszín → A3-as kompozit */ })
    expect(sum(t)[0]).toBe('Elvégzett kezelés: 36-os fog – Esztétikus (kompozit) tömés (MO), fogszín A3.')
  })
  it('„Fog harminchat, MO, kompozit.” → 36 MO tömés; az üvegionomer a megfelelő anyagváltozattal', () => {
    expect(F('Fog harminchat, MO, kompozit.')).toMatchObject({ elvégzett: ['36:tomes'], anyag: ['komp'] })
    expect(F('Fog harminchat, MO, üvegionomer.')).toMatchObject({ elvégzett: ['36:tomes'], anyag: ['gic'] })
  })
  it('4.: fogszám nélkül kimondott anyag ezután sem hoz létre tételt; 3.: „ugye”, „szóval” sem zavar', () => {
    expect(F('Kompozit, MO.').elvégzett).toEqual([])
    expect(F('Szóval ugye a 46-oson, izé, MOD kompozit tömés.')).toMatchObject({ felszín: ['46M', '46O', '46D'], elvégzett: ['46:tomes'] })
  })
  it('6.: „Fog harminchat, MO.” (anyag és „tömés” nélkül) → tömés ⚠ megerősítéssel (egy kattintás); a bukkális mérés nem', () => {
    expect(F('Fog harminchat, MO.').elvégzett).toEqual(['36:tomes'])
    expect(inferredPairs(pre('Fog harminchat, MO.'), st)).toEqual([{ tooth: 36, typeId: 'tomes', why: 'felszin' }])
    expect(inferredPairs(pre('Fog harminchat, MO kompozit tömés.'), st)).toEqual([])
    expect(F('Tizenhat bukkális.').elvégzett).toEqual([])
    // a kvadránssal mondott fog utáni rövidítés is a fogé
    expect(F('Bal alsó hatos, MOD.')).toMatchObject({ felszín: ['36M', '36O', '36D'], elvégzett: ['36:tomes'] })
    const tx = src('../app/stores/treatment.ts')
    expect(tx).toContain("kind: 'megerosites' as const")
    expect(src('../app/stores/treatment.ts')).toContain("ma történt?`") // v2.25 5. pont 1a.: a megerősítés a kérdésblokkban, előre kijelölt „Igen” válasszal
  })
})

describe('7. pont: a gyökérkezelés lépései és a „kontroll röntgen”', () => {
  it('„Fog harminchat, gyökértömés.” → 36 végleges gyökértömés (GY03)', () => {
    expect(F('Fog harminchat, gyökértömés.').elvégzett).toEqual(['36:gy03'])
  })
  it('„Fog harminchat, trepanálás, csatornatágítás, kalcium-hidroxid betét, ideiglenes zárás.” → GY01 + gyökérkezelés + GY04; kalcium-hidroxid és ideiglenes anyag; ideiglenes tömés tétel nincs', () => {
    const t = 'Fog harminchat, trepanálás, csatornatágítás, kalcium-hidroxid betét, ideiglenes zárás.'
    const f = F(t)
    expect(f.elvégzett).toEqual(['36:gy01', '36:gyoker', '36:gy04'])
    expect(f.anyag).toEqual(['caoh', 'ideig'])
    expect(rootStepLines(pre(t), st)).toEqual([{ tooth: 36, steps: ['trepanálás', 'csatornatágítás', 'kalcium-hidroxid betét', 'ideiglenes zárás'], text: '36: gyökérkezelés lépései: trepanálás, csatornatágítás, kalcium-hidroxid betét, ideiglenes zárás.' }])
    expect(sum(t)).toContain('Elvégzett kezelés: 36: gyökérkezelés lépései: trepanálás, csatornatágítás, kalcium-hidroxid betét, ideiglenes zárás.')
    // a gyökérkezelés díja a fogtípusból (nagyőrlő)
    expect(types.find(t => t.id === 'gyoker')!.byTooth).toEqual([66000, 74000, 85000])
  })
  it('„Fog harminchat, végleges gyökértömés, kontroll röntgen.” → GY03 + röntgen; „Állapotfelmérés, kontroll” nincs', () => {
    expect(F('Fog harminchat, végleges gyökértömés, kontroll röntgen.').elvégzett).toEqual(['36:gy03', '36:rtg'])
    expect(F('Fog harminchat, kontrollfelvétel.').elvégzett).toEqual(['36:rtg'])
    expect(F('Fog harminchat, ellenőrző röntgen.').elvégzett).toEqual(['36:rtg'])
    expect(F('Két hét múlva kontroll.').javaslat).toEqual(['kontroll'])
  })
  it('1.: az alapszótár / értelmező új alakjai: csatornatömés, csatornafeltárás, gépi tágítás, gyógyszeres betét', () => {
    expect(F('Fog harminchat, csatornatömés.').elvégzett).toEqual(['36:gy03'])
    expect(F('Fog harminchat, csatornafeltárás.').elvégzett).toEqual(['36:gy01'])
    expect(F('Fog harminchat, gépi tágítás.').elvégzett).toEqual(['36:gyoker'])
    expect(F('Fog harminchat, gyógyszeres betét.').elvégzett).toEqual(['36:gy04'])
    expect(rootStepsOf('trepanalas, gepi tagitas, gyogyszeres betet')).toEqual(['trepanálás', 'gépi tágítás', 'gyógyszeres betét'])
  })
  it('5.: az alapszótár új sorai (SZ-230–236) „fogorvosi ellenőrzés: nincs” jelöléssel (átírást a sor kódja nem végez)', () => {
    const rows = BASE_ROWS.filter(r => r.id >= 'SZ-230' && r.id <= 'SZ-236') // v2.26a: SZ-237-től a v0.6 sorai
    expect(rows.map(r => r.id)).toEqual(['SZ-230', 'SZ-231', 'SZ-232', 'SZ-233', 'SZ-234', 'SZ-235', 'SZ-236'])
    expect(rows.every(r => r.note.includes('fogorvosi ellenőrzés: nincs'))).toBe(true)
    expect(rows.find(r => r.code === 'GY01')!.forms).toEqual(['trepanálás', 'trepanáció', 'csatornafeltárás'])
  })
  it('4a.: a kalcium-hidroxid külön anyag (Cooldent minta, adag); a GY04 csomagja ebből von le; korábbi demóadatnál pótolva', () => {
    expect(items.find(i => i.id === 'caoh')).toMatchObject({ unit: 'adag', group: 'Gyökérkezelés' })
    expect(types.find(t => t.code === 'GY04')!.mats.some(m => m.item === 'caoh')).toBe(true)
    const db = { types: types.map(t => (t.code === 'GY04' ? { ...t, mats: t.mats.filter(m => m.item !== 'caoh') } : t)), items } as unknown as DB
    ensureV219b(db); ensureV219b(db)
    expect(db.types.find(t => t.code === 'GY04')!.mats.filter(m => m.item === 'caoh')).toHaveLength(1)
  })
})

describe('8. pont: jövő idő és befejezett alak', () => {
  it('„A 26-ost majd ki kell húzni.” → javasolt foghúzás (nem elvégzett); a „tömés, majd polírozás” nem javaslat', () => {
    const f = F('A 26-ost majd ki kell húzni.')
    expect(f.javaslat).toEqual(['26:huzas']); expect(f.elvégzett).toEqual([])
    expect(F('Fog harminchat, tömés, majd polírozás.').elvégzett).toEqual(['36:tomes'])
    expect(F('Jövő héten a 46-os gyökérkezelése következik.').javaslat).toEqual(['46:gyoker'])
    expect(F('A következő alkalommal a 46-os gyökérkezelése.').javaslat).toEqual(['46:gyoker'])
  })
  it('„Jobb alsó ötös tejfog kihúzva.” → kezelésben tejfog eltávolítása (⚠ megerősítéssel) és „hiányzik”; státuszfelvételben csak állapot', () => {
    const t = 'Jobb alsó ötös tejfog kihúzva.'
    expect(F(t)).toMatchObject({ elvégzett: ['85:ss02'], állapot: ['85:hianyzik'] })
    expect(inferredPairs(pre(t), st)).toEqual([{ tooth: 85, typeId: 'ss02', why: 'befejezett' }])
    const rc = { types, items, statusDict: DEFAULT_STATUS_DICT }
    expect(classifySentence(pre(t), rc, false, { status: false })).toBe('treat')
    expect(classifySentence(pre(t), rc, false, { status: true })).toBe('status')
    expect(F('Fog harminchat tömve.').elvégzett).toEqual(['36:tomes'])
  })
})

describe('9. pont: ritkább fogszám-alakok és a felismerő szövegtorzításai', () => {
  it('1.: „lent / fent” + „balra / jobbra” (fordított sorrendben is)', () => {
    expect(F('Lent balra a hatost kihúztuk.').elvégzett).toEqual(['36:huzas'])
    expect(findTeeth(tokenize('a nyolcast alul balra')).map(m => m.n)).toEqual([38])
    expect(findTeeth(tokenize('fent jobbra a hetes')).map(m => m.n)).toEqual([17])
  })
  it('2.: a tejfog betűjele (A–E) és római jelölése kvadránssal: „jobb alsó D” és „jobb alsó IV-es” → 84; betű csak „tejfog” mellett vagy gyermek páciensnél', () => {
    expect(F('Jobb alsó D tejfog, extrakció.').elvégzett).toEqual(['84:ss02'])
    expect(findTeeth(tokenize('jobb also iv-es')).map(m => m.n)).toEqual([84])
    expect(findTeeth(tokenize('jobb also d')).map(m => m.n)).toEqual([])
    expect(findTeeth(tokenize('jobb also d'), { primary: true }).map(m => m.n)).toEqual([84])
  })
  it('3.: „mind a négy bölcsességfog”, „az összes bölcsességfog”, „mind a négy nyolcas” → 18, 28, 38, 48', () => {
    for (const t of ['Mind a négy bölcsességfog hiányzik.', 'Az összes bölcsességfog hiányzik.', 'Mind a négy nyolcas hiányzik.']) expect(F(t).állapot, t).toEqual(['18:hianyzik', '28:hianyzik', '38:hianyzik', '48:hianyzik'])
  })
  it('4.: szétesett szakszó („kom pozit”) és sziszegő számnév („hatosz”) javítása a szövegben', () => {
    expect(pre('36-os kom pozit tömés.')).toBe('36-os kompozit tomes.')
    expect(F('36-os kom pozit tömés.')).toMatchObject({ elvégzett: ['36:tomes'], anyag: ['komp'] })
    expect(F('Harminc hatosz MOD.')).toMatchObject({ fogszám: ['36'], felszín: ['36M', '36O', '36D'], elvégzett: ['36:tomes'] })
    expect(joinSplitTerms('fog ko', w => w === 'fogko', () => true).hits).toEqual([])
  })
})

describe('10. pont: a tesztkészlet megújítása', () => {
  it('a lefedettségi lista: LF-053–079 a 3–10. pont próbamondatai, a v2.19a díjtétel-sorai LF-080–086-ra átszámozva; mind ✓ (téves nincs)', () => {
    expect(LF_ROWS).toHaveLength(122)
    const life = LF_ROWS.filter(r => r.id >= 'LF-053' && r.id <= 'LF-079')
    expect(life).toHaveLength(27)
    expect(life.every(r => r.round.startsWith('v2.19b'))).toBe(true)
    expect(LF_ROWS.filter(r => r.id >= 'LF-080' && r.id <= 'LF-086').map(r => r.text)).toEqual(Object.values(RENUMBERED))
    expect(Object.keys(LF_SUM)).toHaveLength(122)
    for (const r of life) expect(lfVerdict(r.facts, lfFacts(r.text, C), r.absent).verdict, r.id).toBe('✓')
  })
  it('a téves adat külön számít: a nem várt (tagadott) adat „téves”', () => {
    const r = LF_ROWS.find(x => x.id === 'LF-054')!
    expect(lfVerdict(r.facts, { anyag: ['amp'] }, r.absent)).toMatchObject({ verdict: 'téves', wrong: ['anyag:amp'] })
    expect(lfVerdict(r.facts, {}, r.absent).verdict).toBe('✓')
  })
  it('a korábban LF-053–059 azonosítóval betöltött díjtétel-sor az új sorra cserélődik; a kézzel átírt szövegű nem', () => {
    const cur = lfItems('v2.19b')
    const old = { ...cur.find(i => i.id === 'lf-053')!, ref: RENUMBERED['LF-053']!, whisper: RENUMBERED['LF-053']! }
    const own = { ...cur.find(i => i.id === 'lf-054')!, ref: 'kézzel javított', whisper: 'kézzel javított' }
    const m = mergeLf([old, own], cur)
    expect(m.list.find(i => i.id === 'lf-053')!.ref).toBe('A 36-ost nem húztuk ki, csak ideiglenes tömést kapott.')
    expect(m.list.find(i => i.id === 'lf-054')!.ref).toBe('kézzel javított')
    expect(m.list.find(i => i.id === 'lf-080')!.ref).toBe('Harminchat, végleges gyökértömés.')
  })
  it('a pontosságmérés „életszerű” csoportja (LF-053–079) és a téves adat kategória; az alapkészlet változatlan', () => {
    expect(buildSet().length).toBe(150)
    const l = buildLifeSet()
    expect(l).toHaveLength(27)
    expect(new Set(l.map(e => e.group))).toEqual(new Set(['tagadás', 'eltávolítás-igék', 'felsorolás', 'távirati diktálás', 'gyökérkezelés lépései', 'jövő / befejezett alak', 'ritka fogszám-alak', 'felismerő-torzítás', 'töltelékszavak']))
    const sc = src('../scripts/accuracy.ts')
    expect(sc).toContain("out.worse.push(`téves adat (${prev.wrong} → ${res.wrong})`)")
    const base = JSON.parse(src('../app/data/accuracy-baseline.json'))
    expect(base).toMatchObject({ wrong: 0 })
    expect(base.groups['életszerű'].total).toBe(100)
  })
  it('az összefoglaló kiegészítő sorai a szakasz helyére kerülnek', () => {
    const L = [{ section: 'Elvégzett kezelés', text: 'a' }, { section: 'Tájékoztatás', text: 'b' }]
    expect(insertLines(L, [{ section: 'Megjegyzés', text: 'c' }]).map(l => l.text)).toEqual(['a', 'c', 'b'])
  })
})

describe('verziójelzés', () => {
  it('Demó v2.25 – a v2.25 módosítási gyűjtő alapján; a Névjegyben új v2.19b sor', () => {
    expect(VERSION_LINE).toBe('Demó v2.26b – a v2.26 módosítási gyűjtő alapján készült')
    const nv = src('../app/pages/nevjegy.vue')
    expect(nv).toContain('<b>Új a v2.19b részkiadásban (v2.19 módosítási gyűjtő):</b>')
    expect(nv.indexOf('Új a v2.19b')).toBeGreaterThan(nv.indexOf('Új a v2.19a'))
  })
})
