// Demó v2.27b – gyűjtő v2.27 3. pont (célzott értelmező-javítások: tejfog, ige, felsorolt fogak, önjavítás, jövő idő, szinonimák), B-158, B-159.
// Kitalált mondatok (a fejlesztési készlet mintájára, nem a vizsgakészletből).
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as vue from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { dedupeExtraction, dropPerio, isFdi, rawPre227b, rewrite227b } from '../app/utils/v227b'
import { PONTOSITO_RE, corrections } from '../app/utils/v211c'
import { CORR_RE } from '../app/utils/v227'
import { BASE_ROWS, BASE_VERSION, isV06New } from '../app/utils/dict/base'
import { RELEASE_SHORT, VERSION_LINE, VERSION_BADGE, APP_VERSION } from '../app/utils/meta'

async function load() {
  vi.resetModules()
  Object.assign(globalThis, { ref: vue.ref, computed: vue.computed, watch: vue.watch, reactive: vue.reactive, shallowRef: vue.shallowRef, useRuntimeConfig: () => ({ public: { dataSource: 'browser' } }), nextTick: vue.nextTick })
  setActivePinia(createPinia())
  const { useDataStore } = await import('../app/stores/data')
  const { useTreatmentStore } = await import('../app/stores/treatment')
  const data = useDataStore(); await data.load()
  data.db.patients.push({ ...data.db.patients[2]!, id: 'p227b', name: 'Próba Páciens', birth: '1985-01-01', healthWarning: '' })
  const t = useTreatmentStore()
  const dictate = (text: string) => {
    t.startNew('p227b'); t.setText(text, 0); t.applyParse()
    return { items: t.doneItems.map(i => `${i.tooth}:${i.typeId}`).sort(), sug: t.suggestList.map(g => `${g.tooth}:${g.typeId}`).sort(), qs: t.askBlock.questions.map(q => q.title), net: [...t.netLines], mats: Object.keys(t.parsed.qty) }
  }
  return { t, dictate }
}
afterEach(() => { vi.unstubAllGlobals() })

describe('v2.27 3. pont – tiszta függvények', () => {
  it('FDI-érvényesség (maradó és tejfog)', () => {
    expect([11, 18, 48, 51, 55, 85].every(isFdi)).toBe(true)
    expect([19, 49, 56, 86, 10, 90].some(isFdi)).toBe(false)
  })
  it('6.: szinonimák a nyers szövegen (OP, CT, szutúra, Calxyl, „szorul”) – a szutúraszedés varratszedés', () => {
    expect(rawPre227b('OP lement.')).toBe('panorámaröntgen elkészült.')
    expect(rawPre227b('Megvan a CT.')).toBe('Megvan a CBCT.')
    expect(rawPre227b('utána szutúra')).toBe('utána sebvarrás')
    expect(rawPre227b('38-as, szutúraszedés.')).toBe('38-as, varratszedés.')
    expect(rawPre227b('Calxyl betét')).toBe('kalcium-hidroxid betét')
    expect(rawPre227b('gyökérkezelésre szorul')).toBe('gyökérkezelésre szükséges')
    // szórészben nem ír át
    expect(rawPre227b('operáció, octan')).toBe('operáció, octan')
  })
  it('2.: ige és távirati alak a normalizált szövegen', () => {
    expect(rewrite227b('a 36-ost betomtuk.')).toBe('a 36-ost tomes.')
    expect(rewrite227b('36-os, gyt.')).toBe('36-os, gyokertomes.')
    expect(rewrite227b('46-os, varrateltavolitas.')).toBe('46-os, varratszedes.')
    expect(rewrite227b('46, vezeteses.')).toContain('vezeteses erzestelenites')
    expect(rewrite227b('vezeteses anesztezia.')).toBe('vezeteses anesztezia.')
    expect(rewrite227b('46-os, lenyomat.')).toBe('46-os, lenyomatvetel.')
    expect(rewrite227b('36-os korona, lenyomat.')).toBe('36-os korona, lenyomat.')
    expect(rewrite227b('na szoval 36, mo, kompozit.')).toBe('na szoval fog 36, mo, kompozit.')
    expect(rewrite227b('36-osz mod.')).toBe('36-os mod.')
    // a puszta szám mennyiség marad
    expect(rewrite227b('2 ampulla.')).toBe('2 ampulla.')
  })
  it('2.: az „eltávolítva” tárgy nélkül foghúzás, tárggyal (korona, varrat, tömés) nem', () => {
    expect(rewrite227b('a 36-os fog eltavolitva.')).toBe('a 36-os fog kihuztuk.')
    expect(rewrite227b('a 36-os koronaja eltavolitva.')).toBe('a 36-os koronaja eltavolitva.')
    expect(rewrite227b('a 46-osrol a varrat eltavolitva.')).toBe('a 46-osrol a varratszedes.') // varratszedés, nem foghúzás
  })
  it('1.: tejfog – eltávolításnál „tejfog húzás”; a kvadráns és a betűjel közti vessző', () => {
    expect(rewrite227b('jobb also otos tejfog eltavolitva.')).toBe('jobb also otos tejfog tejfog huzas.')
    expect(rewrite227b('jobb also, d-s tejfog, huzas.')).toBe('jobb also d tejfog, tejfog huzas.')
    expect(rewrite227b('tejfog hatvanotos, szuvas fog, betomtuk.')).toBe('tejfog hatvanotos, szuvas fog, tomes.')
  })
  it('3.: felsorolt fogak – vesszős felsorolás, a második fog a kimondott kvadránsé; paro-mondatban nem', () => {
    expect(rewrite227b('36, 37, tomes.')).toBe('36-os es 37-os, tomes.')
    expect(rewrite227b('a jobb also 5-oson meg 7-esen okkluzalis tomes.')).toBe('a jobb also 5-oson meg jobb also 7-esen okkluzalis tomes.')
    expect(rewrite227b('46 bukkalis: 4, 3, 4.')).toBe('46 bukkalis: 4, 3, 4.')
    expect(rewrite227b('19, 37, tomes.')).toBe('19, 37, tomes.')
  })
  it('4.: önjavítás a mondaton belül → külön, „nem,” kezdetű pontosító mondat; fog nélkül nem bont', () => {
    expect(rewrite227b('36-os tomes, javitom, 37-es.')).toBe('36-os tomes. nem, 37-es.')
    expect(rewrite227b('harminchetes, nem, bocs, harminchatos, foghuzas.')).toBe('harminchetes. nem, harminchatos, foghuzas.')
    expect(rewrite227b('ket ampulla, nem, bocs, harom.')).toBe('ket ampulla, nem, bocs, harom.')
    expect(PONTOSITO_RE.test('ja nem, harminchetes volt.')).toBe(true)
    expect(PONTOSITO_RE.test('nem bocs, 37')).toBe(true)
    expect(PONTOSITO_RE.test('nem tomtuk be')).toBe(false)
    expect(CORR_RE.test('javitom')).toBe(true)
  })
  it('4.: a pontosítás csak a fogszámot írja felül; a mondat kezelése megmarad (a javító szó nélkül)', () => {
    const facts = (s: string) => ({ teeth: /37|harminchet/.test(s) ? [37] : /36|harminchat/.test(s) ? [36] : [], qty: {}, types: /huzas/.test(s) ? ['huzas'] : [] })
    const r = corrections('harminchetes. nem, harminchatos, foghuzas.', facts)
    expect(r.toothSub).toEqual({ 37: 36 })
    expect(r.text).toBe('harminchetes. harminchatos, foghuzas.')
    const r2 = corrections('harminchatos tomes. ja nem, harminchetes volt.', facts)
    expect(r2.toothSub).toEqual({ 36: 37 })
    expect(r2.text).toBe('harminchatos tomes.')
  })
  it('5.: jövő idő és következő teendő', () => {
    expect(rewrite227b('a 46-os fogat majd el kell tavolitani.')).toBe('a 46-os fogat foghuzas szukseges.')
    expect(rewrite227b('a 26-os fogat ki kell venni.')).toBe('a 26-os fogat foghuzas szukseges.')
    expect(rewrite227b('a koronat el kell tavolitani.')).toBe('a koronat el kell tavolitani.')
    expect(rewrite227b('ket heten belul kontroll.')).toBe('ket het mulva kontroll.')
    expect(rewrite227b('kontroll, ooo, ket het mulva.')).toBe('ket het mulva kontroll.')
  })
  it('B-158: a paro-szakasz mondatai kimaradnak a kezelési szövegből; paro nélkül nincs változás', () => {
    const segs = [{ text: '37 szuvas, tomes.', kind: 'treat', to: 'treat' }, { text: 'tasakmeres.', kind: 'perioIn', to: 'none' }, { text: '46 bukkalis: 4 3 4.', kind: 'perio', to: 'perio' }, { text: 'vissza a kezeleshez.', kind: 'perioOut', to: 'none' }, { text: 'ket tampont kerek', kind: 'treat', to: 'treat' }]
    expect(dropPerio(segs)).toBe('37 szuvas, tomes. ket tampont kerek.')
    expect(dropPerio([{ text: 'a 36-os tomes.', kind: 'treat', to: 'treat' }])).toBeNull()
  })
  it('B-159: a specifikus foghúzás-tétel mellett ugyanazon a fogon nincs általános foghúzás; más fogon marad', () => {
    expect(dedupeExtraction([{ tooth: 38, typeId: 'huzas' }, { tooth: 38, typeId: 'ss05_3' }])).toEqual([{ tooth: 38, typeId: 'ss05_3' }])
    expect(dedupeExtraction([{ tooth: 85, typeId: 'huzas' }, { tooth: 85, typeId: 'ss02' }])).toEqual([{ tooth: 85, typeId: 'ss02' }])
    expect(dedupeExtraction([{ tooth: 36, typeId: 'huzas' }, { tooth: 38, typeId: 'ss05' }])).toHaveLength(2)
  })
  it('6.: alapszótár v0.7 – a négy új sor (SZ-434–SZ-437), nem v0.6-os NEAK-sor', () => {
    const rows = BASE_ROWS.filter(r => r.id >= 'SZ-434')
    expect(rows.map(r => r.forms[0])).toEqual(['OP', 'CT', 'szutúra', 'Calxyl'])
    expect(rows.every(r => !isV06New(r))).toBe(true)
    expect(rows.find(r => r.forms[0] === 'Calxyl')!.note).toMatch(/ellenőrizendő/)
    expect(BASE_VERSION.version).toBe('v0.7')
  })
})

describe('v2.27 3. pont és B-158, B-159 – a kezelési store-ban', () => {
  it('1.: tejfog – fogszám bármely sorrendben, kvadráns + szám, betűjel; felnőttnél is kérdés nélkül, ha a „tejfog” elhangzik', async () => {
    const { dictate } = await load()
    expect(dictate('Tejfog hatvanötös, szuvas fog, betömtük.').items).toEqual(['65:tomes'])
    expect(dictate('A hetvenötös tejfog szuvas volt, betömtük.').items).toEqual(['75:tomes'])
    expect(dictate('Jobb alsó ötös tejfog eltávolítva.').items).toEqual(['85:ss02'])
    expect(dictate('Jobb alsó D tejfog, eltávolítás.').items).toEqual(['84:ss02'])
    const r = dictate('Jobb alsó, D-s tejfog, húzás.')
    expect(r.items).toEqual(['84:ss02'])
    expect(r.qs.some(q => /tejfog-szám/.test(q))).toBe(false)
  })
  it('1.: a „tejfog” szó nélkül mondott tejfog-szám felnőttnél továbbra is kérdés', async () => {
    const { dictate } = await load()
    expect(dictate('A 65-ös, tömés.').qs.some(q => /tejfog-szám/.test(q))).toBe(true)
  })
  it('2.: ige alapú kezelés, távirati alak, „vezetéses”, „lenyomat”, „varrateltávolítás”, „gyt”', async () => {
    const { dictate } = await load()
    expect(dictate('Harminchat meg harminchét, betömtük.').items).toEqual(['36:tomes', '37:tomes'])
    expect(dictate('A 36-os fog eltávolítva.').items).toEqual(['36:huzas'])
    expect(dictate('Na szóval 36, MO, kompozit, A3-as.').items).toEqual(['36:tomes'])
    expect(dictate('46, vezetéses.').items).toEqual(['null:vezeteses'])
    expect(dictate('46-os, lenyomat.').items).toEqual(['46:lenyomat'])
    expect(dictate('46-os, varrateltávolítás.').items).toEqual(['46:varratszedes'])
    expect(dictate('36-os, gyt.').items).toEqual(['36:gy03'])
    expect(dictate('Harminchatos: trepanáltam, tágítottam a csatornákat, kalcium-hidroxid betét.').items).toEqual(['36:gy01', '36:gy04', '36:gyoker'])
  })
  it('3.: felsorolt fogak – minden felsorolt fogra', async () => {
    const { dictate } = await load()
    expect(dictate('36, 37, tömés.').items).toEqual(['36:tomes', '37:tomes'])
    expect(dictate('A jobb alsó 5-ösön meg 7-esen okkluzális tömés.').items).toEqual(['45:tomes', '47:tomes'])
  })
  it('4.: önjavítás – a javított fogszám felülírja az előzőt, a háló nem jelez a felülírt fogra', async () => {
    const { dictate } = await load()
    expect(dictate('Harminchatos tömés, kompozit. Ja nem, harminchetes volt.').items).toEqual(['37:tomes'])
    expect(dictate('Harminchetes, nem, bocs, harminchatos, foghúzás.').items).toEqual(['36:huzas'])
    const r = dictate('36-os tömés, javítom, 37-es.')
    expect(r.items).toEqual(['37:tomes'])
    expect(r.net).toEqual([])
    // a mennyiség javítása (más adatfajta) a fogat nem érinti
    expect(dictate('A 36-os tömés, két ampulla. Nem, három ampulla.').items).toEqual(['36:tomes'])
  })
  it('5.: jövő idő – javasolt kezelés, nem elvégzett; „kontroll N múlva” következő teendő', async () => {
    const { dictate } = await load()
    const a = dictate('A 46-os fogat majd el kell távolítani.')
    expect(a.items).toEqual([]); expect(a.sug).toEqual(['46:huzas'])
    const b = dictate('A 46-os gyökérkezelésre szorul.')
    expect(b.items).toEqual([]); expect(b.sug).toEqual(['46:gyoker']); expect(b.qs.some(q => /Új anyag/.test(q))).toBe(false)
    for (const t of ['Két héten belül kontroll.', 'Kontroll, ööö, két hét múlva.']) { const r = dictate(t); expect(r.items).toEqual([]); expect(r.sug).toEqual(['null:kontroll']) }
  })
  it('6.: OP, CT, szutúra, Calxyl', async () => {
    const { dictate } = await load()
    const op = dictate('OP lement.')
    expect(op.items).toEqual(['null:opg']); expect(op.qs).toEqual([])
    expect(dictate('Megvan a CT.').items).toEqual(['null:vd11'])
    expect(dictate('Na, harmincnyolc, foghúzás, utána szutúra.').items).toEqual(['38:huzas', '38:varras'])
    expect(dictate('Bal felső hatos fog, trepanálás, csatornatágítás, Calxyl betét, ideiglenes zárás.').items).toContain('26:gy04')
    expect(dictate('Ultrahangos fogkő-eltávolítás, fluorid lakk.').mats).toContain('fluorlakk')
  })
  it('B-158: a paro-szakasz után a tömés a kimondott 37-esre kerül, a 46-os nem kap kezelési tételt', async () => {
    const { dictate } = await load()
    const r = dictate('37 szuvas, betömtük, tömés. 18 hiányzik. Tasakmérés. 46 bukkális: 4 3 4. Vissza a kezeléshez. Két tampont kérek.')
    expect(r.items).toEqual(['37:tomes'])
    expect(r.items.some(i => i.startsWith('46:'))).toBe(false)
  })
  it('B-159: „bölcsességfogat eltávolítottuk, harmadik fokozat” → egyetlen tétel (ss05_3), általános foghúzás és kérdés nélkül', async () => {
    const { dictate } = await load()
    const r = dictate('A 38-as bölcsességfogat eltávolítottuk, harmadik fokozat.')
    expect(r.items).toEqual(['38:ss05_3'])
    expect(r.qs).toEqual([])
    // a sima foghúzás változatlan
    expect(dictate('A 36-ost kihúztuk.').items).toEqual(['36:huzas'])
  })
  it('a már működő mondatok nem változnak', async () => {
    const { dictate } = await load()
    expect(dictate('A 36-os okkluzális kompozit tömés. A 46-os gyökérkezelés.').items).toEqual(['36:tomes', '46:gyoker'])
    expect(dictate('A 36-ost ma nem tömtük be.').items).toEqual([])
    expect(dictate('Két hét múlva kontroll.').sug).toEqual(['null:kontroll'])
  })
})

describe('v2.27b verziójelzés', () => {
  it('Demó v2.27b – a v2.27 módosítási gyűjtő alapján készült, a build dátumával', () => {
    expect(APP_VERSION).toBe('2.27.1')
    expect(RELEASE_SHORT).toBe('v2.27b')
    expect(VERSION_LINE).toBe('Demó v2.27b – a v2.27 módosítási gyűjtő alapján készült')
    expect(VERSION_BADGE).toMatch(/^Demó v2\.27b · gyűjtő 2\.27 · \d{4}-\d{2}-\d{2}$/)
  })
})
