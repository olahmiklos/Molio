// Demó v2.19a – gyűjtő v2.19: 11. pont (117 tételes díjlista, csoportos kezelésválasztó) és 1. pont (B-091, PWA-frissítés)
// @ts-expect-error – a Node típusdefiníciói nincsenek telepítve
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
// @ts-expect-error – a Node típusdefiníciói nincsenek telepítve
import { tmpdir } from 'node:os'
// @ts-expect-error – a Node típusdefiníciói nincsenek telepítve
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { defaultItems, defaultTypes } from '../app/utils/defaults'
import { analyze, analyzeItems, DEFAULT_STATUS_DICT } from '../app/utils/parser'
import { preprocess } from '../app/utils/dict/pipeline'
import { buildVocab } from '../app/utils/dict/vocab'
import { feeFor, itemFee } from '../app/utils/logic'
import { matchType } from '../app/utils/v213'
import { ensureV211 } from '../app/utils/v211'
import { CATALOG_ROWS } from '../app/utils/catalog219'
import { BASE_ROWS, rowActive } from '../app/utils/dict/base'
import { DICT_ONLY_SEARCH, FREQ_DEFAULT, GROUPS, LEGACY_IDS, ensureV219, frequentTypes, groupOf, isRow, pickerGroups, priceOf, resolveForTooth, searchTypes, setGroupOn, variantsOf } from '../app/utils/v219'
import { autoUpdateAllowed, fetchServedVersion, isNewer } from '../app/utils/updates'
import { VERSION_LINE } from '../app/utils/meta'
import type { DB, TreatmentType } from '../app/utils/types'

const src = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8') as string
const items = defaultItems()
const fresh = () => defaultTypes()
const T = fresh()
const db = { types: T } as Pick<DB, 'types'>
/** a diktálás lánca: előfeldolgozás (számszavak, ékezet), majd értelmezés */
const pre = (text: string, types: TreatmentType[]) => preprocess(text, { vocab: buildVocab({ items, types, statusDict: DEFAULT_STATUS_DICT }) }).text
const ids = (text: string, types: TreatmentType[] = T) => [...analyze(pre(text, types), { items, types }).types].sort()
const done = (text: string, types: TreatmentType[] = T) => analyzeItems(pre(text, types), { items, types }).done.map(d => `${d.tooth ?? '-'}:${d.typeId}`)

describe('11. pont 1–2.: díjlista és adatmodell', () => {
  it('117 tétel, 13 csoport; a táblázat minden sora kezeléstípus (a változatok az alaptétel sorában)', () => {
    expect(CATALOG_ROWS).toHaveLength(117)
    const rows = T.filter(t => t.code && isRow(t))
    expect(rows).toHaveLength(117)
    expect(new Set(rows.map(groupOf)).size).toBe(13)
    expect(pickerGroups(T).map(g => g.n).reduce((a, b) => a + b, 0)).toBe(117)
    expect(pickerGroups(T).map(g => g.id)).toEqual(GROUPS.map(g => g.id))
  })
  it('a meglévő 20 típus azonosítója marad, kódot, csoportot és egységet kap', () => {
    expect(LEGACY_IDS).toHaveLength(20)
    LEGACY_IDS.forEach(id => { const t = T.find(x => x.id === id)!; expect(t, id).toBeTruthy(); expect(t.code, id).toMatch(/^[A-Z]{2}\d{2}$/); expect(t.unit, id).toBeTruthy() })
    expect(T.find(t => t.id === 'gyoker')).toMatchObject({ code: 'GY02', group: 'GY', unit: 'fog', name: 'Gyökérkezelés' })
  })
  it('a 4. és 7. pont díjkódjai megvannak: KO06, GY01, GY03, GY04, GY06', () => {
    for (const c of ['KO06', 'GY01', 'GY03', 'GY04', 'GY06']) expect(T.some(t => t.code === c), c).toBe(true)
  })
  it('a meglévő típusok árai a díjlista referenciaszintjén (tömés 39 500, foghúzás 33 000, implantátum 165 000)', () => {
    expect(itemFee(db, 'tomes', ['O'])).toBe(39500)
    expect(itemFee(db, 'huzas', [], 21)).toBe(33000)
    expect(itemFee(db, 'implant', [], 36)).toBe(165000)
    expect(itemFee(db, 'fogko')).toBe(27000)
  })
})

describe('11. pont 2.: díjszámítás', () => {
  it('fogtípus szerinti ár a fogszámból (frontfog / kisőrlő / nagyőrlő)', () => {
    expect([11, 14, 36].map(n => itemFee(db, 'gyoker', [], n))).toEqual([66000, 74000, 85000])
    expect([13, 25, 47].map(n => itemFee(db, 'gy03', [], n))).toEqual([61000, 66000, 78000])
    expect([21, 45, 16].map(n => itemFee(db, 'gy06', [], n))).toEqual([25000, 30000, 35000])
    // foghúzás: egygyökerű 33 000, őrlőfog (többgyökerű) 40 000
    expect([21, 34, 36].map(n => itemFee(db, 'huzas', [], n))).toEqual([33000, 33000, 40000])
    // fog nélkül a frontfog ára; a tervezett (fogszámos) díj foganként
    expect(itemFee(db, 'gyoker', [])).toBe(66000)
    expect(feeFor(db as DB, ['gyoker'], [11, 36])).toBe(66000 + 85000)
  })
  it('felszínszám szerinti díj (kompozit tömés 39 500 / 43 000 / 46 000)', () => {
    expect([['O'], ['M', 'O'], ['M', 'O', 'D'], ['M', 'O', 'D', 'B']].map(s => itemFee(db, 'tomes', s as never))).toEqual([39500, 43000, 46000, 46000])
    expect([['O'], ['M', 'O']].map(s => itemFee(db, 'to02', s as never))).toEqual([53000, 58000])
  })
  it('választható változat: külön ár, az alaptétel sorában', () => {
    const ss05 = T.find(t => t.id === 'ss05')!
    expect(variantsOf(T, ss05).map(v => [v.variantLabel, v.price])).toEqual([['I. fokozat', 44000], ['II. fokozat', 52000], ['III. fokozat', 62000]])
    expect(itemFee(db, 'im04_2')).toBe(199000)
  })
  it('tejfogszámnál (51–85) a foghúzás automatikusan „Tejfog eltávolítása”', () => {
    expect(resolveForTooth(T, 'huzas', 75)).toBe('ss02')
    expect(resolveForTooth(T, 'huzas', 36)).toBe('huzas')
    expect(resolveForTooth(T, 'gyoker', 75)).toBe('gyoker')
    expect(done('Tejfog hetvenöt, foghúzás.')).toEqual(['75:ss02'])
    expect(analyzeItems(pre('Tejfog hetvenöt, foghúzás.', T), { items, types: T }).doneTypes).toEqual(['ss02'])
    expect(itemFee(db, 'ss02', [], 75)).toBe(20000)
    // maradó fognál marad a foghúzás
    expect(done('Harminchat, foghúzás.')).toEqual(['36:huzas'])
  })
})

describe('11. pont 3.: kereső', () => {
  const s = (q: string) => searchTypes(T, q).map(t => t.id)
  it('ékezet nélkül és ékezettel ugyanaz', () => {
    expect(s('gyokerkezeles')[0]).toBe('gyoker')
    expect(s('Gyökérkezelés')[0]).toBe('gyoker')
    expect(s('KORONA ELTAVOLITAS')).toContain('ko06')
  })
  it('a diktálási kulcsszavakra és a csak-kereső szinonimákra is talál', () => {
    expect(s('bleaching')).toEqual(['fe01'])
    expect(s('airflow')).toEqual(['sz02'])
    expect(s('nyolcas')).toContain('ss05')
    expect(s('talyog')).toContain('ss09')
    expect(s('emax')).toEqual(['ko04'])
  })
  it('a változat a sorát adja (egyszer); kódra is talál; üres keresés üres', () => {
    expect(s('kulso')).toEqual(['im04'])
    expect(s('GY03')).toEqual(['gy03'])
    expect(s('  ')).toEqual([])
  })
})

describe('11. pont 5.: csoport kikapcsolása', () => {
  it('a kikapcsolt csoport a választóban nem látszik, a keresőben nincs, és a diktálásban sem keletkezik', () => {
    const t2 = fresh()
    expect(ids('Rögzített fogszabályzó felhelyezése.', t2)).toContain('fs05')
    setGroupOn(t2, 'FS', false)
    expect(pickerGroups(t2).some(g => g.id === 'FS')).toBe(false)
    expect(pickerGroups(t2, true).find(g => g.id === 'FS')).toMatchObject({ on: false, n: 18 })
    expect(searchTypes(t2, 'fogszabalyzo')).toEqual([])
    expect(ids('Rögzített fogszabályzó felhelyezése.', t2)).toEqual([])
    expect(matchType('Retainer', t2).state).toBe('none')
    setGroupOn(t2, 'FS', true)
    expect(ids('Rögzített fogszabályzó felhelyezése.', t2)).toContain('fs05')
  })
  it('kikapcsolt Szájsebészetnél nincs foghúzás és tejfog-csere sem', () => {
    const t2 = fresh(); setGroupOn(t2, 'SS', false)
    expect(ids('Harminchat, foghúzás.', t2)).toEqual([])
    expect(resolveForTooth(t2, 'huzas', 75)).toBe('huzas')
  })
})

describe('11. pont 6.: diktálási kulcsszavak, ütközések', () => {
  it('új tételek a táblázat kulcsszavaival', () => {
    expect(done('Harminchat, végleges gyökértömés.')).toEqual(['36:gy03'])
    expect(done('Negyvenhat, korona eltávolítása.')).toEqual(['46:ko06'])
    expect(done('Huszonhat, ideiglenes gyökértömés.')).toEqual(['26:gy04'])
    expect(ids('CBCT felvétel készült.')).toEqual(['vd11'])
    expect(done('Tizenhat, cirkónium korona.')).toEqual(['16:ko03'])
    expect(done('Negyvenhat, zárt küret.')).toEqual(['46:pa02'])
    expect(ids('Homokfúvás és polírozás.')).toEqual(['sz02'])
    expect(ids('Fogszabályozó készülék kontroll.')).toEqual(['fs06'])
  })
  it('a kimondott változat dönt', () => {
    expect(done('Harmincnyolc, bölcsességfog eltávolítása, harmadik fokozat.')).toEqual(['38:ss05_3'])
    // a „bölcsességfog” szót az alapszótár (SZ-013) fogszám-pozícióra írja át – az alaptétel (I. fokozat) a fokozattal mondható
    expect(done('Harmincnyolc, bölcsességfog eltávolítása, első fokozat.')).toEqual(['38:ss05'])
    expect(done('Harmincnyolc, bölcsességfog eltávolítása, második fokozat.')).toEqual(['38:ss05_2'])
    expect(ids('Külső sinuslift.')).toEqual(['im04_2'])
    expect(ids('Sinuslift.')).toEqual(['im04'])
  })
  it('a meglévő felismerés nem változik (rövid, általános kulcsszavak csak a keresőben)', () => {
    expect(DICT_ONLY_SEARCH.SS05).toEqual(['nyolcas*', 'retinalt*'])
    expect(ids('Kihúztam a nyolcast.')).toEqual(['huzas'])
    expect(ids('Negyvennyolc retinált.')).toEqual([])
    // v2.19b (gyűjtő v2.19 7. pont 2.): a trepanálás a díjlista külön tétele – „Gyökérkezelés, első ülés (trepanálás, feltárás)” (GY01); korábban gyökérkezelés
    expect(ids('Huszonhat trepanáltam.')).toEqual(['gy01'])
    expect(ids('Tályog látszik a röntgenen.')).toEqual(['rtg'])
    expect(ids('Foghúzás közben letört a gyökércsúcs.')).toEqual(['huzas'])
    expect(ids('Koronához csiszoltam, lenyomat.')).toContain('korona')
    expect(ids('Kontroll.')).toEqual(['kontroll'])
    expect(ids('Konzultáció.')).toEqual(['konzultacio'])
    expect(ids('Fém kerámia híd.')).toContain('hid')
  })
  it('az új kulcsszavak az alapszótárba „fogorvosi ellenőrzés: nincs” jelöléssel, átírás nélkül', () => {
    const rows = BASE_ROWS.filter(r => r.id >= 'SZ-133' && r.id <= 'SZ-229') // v2.19b: SZ-230–236 a 7. pont sorai
    expect(rows).toHaveLength(97)
    expect(rows.every(r => r.cat === 'Művelet' && r.note.includes('fogorvosi ellenőrzés: nincs'))).toBe(true)
    expect(rows.find(r => r.code === 'KO06')).toMatchObject({ official: 'Korona eltávolítása' })
    expect(rows.some(r => rowActive(r))).toBe(false)
  })
})

describe('11. pont: „Gyakori” sor és adat-összefésülés', () => {
  it('üres adatnál az alaplista, egyébként az utolsó 90 nap leggyakoribb tételei', () => {
    expect(frequentTypes({ records: [], types: T }, '2026-12-14')).toEqual(FREQ_DEFAULT)
    const rec = (date: string, typeIds: string[]) => ({ date, typeIds }) as never
    const f = frequentTypes({ records: [rec('2026-12-01', ['gy03']), rec('2026-12-02', ['gy03']), rec('2026-11-30', ['im04_2']), rec('2026-01-01', ['ko06'])], types: T }, '2026-12-14')
    expect(f.slice(0, 2)).toEqual(['gy03', 'im04'])
    expect(f).not.toContain('ko06')
    expect(f.length).toBeGreaterThanOrEqual(6)
  })
  it('korábbi demóadat: az új típusok megjelennek, a nem módosított ár igazodik, a saját módosítás megmarad', () => {
    const old = fresh().filter(t => LEGACY_IDS.includes(t.id)).map(t => { const c = { ...t }; delete c.code; delete c.group; delete c.unit; delete c.byTooth; delete c.search; return c })
    old.find(t => t.id === 'tomes')!.price = 25000; old.find(t => t.id === 'tomes')!.priceBySurf = [25000, 32000, 38000]
    old.find(t => t.id === 'huzas')!.price = 22000
    old.find(t => t.id === 'gyoker')!.price = 61000 // a rendelő saját ára
    const d = { types: old, items: defaultItems(), settings: { statusDict: [] } } as unknown as DB
    ensureV219(ensureV211(d))
    expect(d.types.filter(t => t.code && isRow(t))).toHaveLength(117)
    expect(d.types.find(t => t.id === 'tomes')!.priceBySurf).toEqual([39500, 43000, 46000])
    expect(itemFee(d, 'huzas', [], 36)).toBe(40000)
    expect(d.types.find(t => t.id === 'gyoker')).toMatchObject({ price: 61000, code: 'GY02' })
    expect(itemFee(d, 'gyoker', [], 36)).toBe(61000)
    // ismételt futtatás nem változtat
    const snap = JSON.stringify(d.types); ensureV219(ensureV211(d)); expect(JSON.stringify(d.types)).toBe(snap)
  })
  it('díjmentes tétel 0 Ft; az ár a fog nélkül is számolható', () => {
    expect(priceOf(T.find(t => t.code === 'VD06')!)).toBe(0)
  })
})

describe('11. pont 3–4., 7.: a választó felülete', () => {
  const p = src('../app/components/TypePicker.vue')
  it('kereső, „Mondd”, „Gyakori”, csoportok, tételek, kijelöltek, összeg, „Hozzáadás (N)”', () => {
    for (const d of ['kv-kereso', 'kv-mondd', 'kv-gyakori', 'kv-csoportok', 'kv-tetelek', 'kv-kijeloltek', 'kv-osszeg', 'kv-hozzaadas']) expect(p, d).toContain(`data-test="${d}"`)
    expect(p).toMatch(/picked\.length \? ` \(\$\{picked\.length\}\)` : ''/)
  })
  it('billentyűzet: ↑ / ↓, Enter, Esc; telefonon teljes képernyő és vízszintes csoportsáv', () => {
    for (const k of ["'ArrowDown'", "'ArrowUp'", "'Enter'", "'Escape'"]) expect(p).toContain(k)
    expect(p).toMatch(/@media \(max-width: 760px\)[\s\S]*\.tp-groups \{[^}]*flex-direction: row[^}]*overflow-x: auto/)
    expect(p).toMatch(/\.tp \{ width: 100%; height: 100dvh/)
  })
  it('mindenhol ugyanaz a választó: Új időpont, Kezelés → tétel, „A szokásos”, Diktálás-labor', () => {
    for (const f of ['../app/components/modals/BookingModal.vue', '../app/pages/kezeles.vue', '../app/components/modals/MacroModal.vue', '../app/components/dev/DictLab.vue']) expect(src(f), f).toMatch(/<TypePicker /)
    expect(src('../app/components/modals/BookingModal.vue')).not.toMatch(/v-for="t in db\.types"/)
    expect(src('../app/components/modals/MacroModal.vue')).not.toMatch(/v-for="t in db\.types"/)
  })
  it('Beállítások → Kódtáblák: Díjlista csoportkapcsolókkal', () => {
    expect(src('../app/components/dict/CodesPanel.vue')).toContain("['fees', 'Díjlista']")
    expect(src('../app/components/dict/FeeList.vue')).toMatch(/setGroupOn\(types\.value, gid, on\)/)
  })
})

describe('1. pont (B-091): új kiadás után az új verzió fut', () => {
  const run = { commit: 'aaa', builtAt: '2026-12-14T10:00:00.000Z' }
  it('a kiszolgált build összevetése a futóval', () => {
    expect(isNewer({ commit: 'bbb', builtAt: '2026-12-14T09:00:00.000Z' }, run)).toBe(true)
    expect(isNewer({ commit: 'aaa', builtAt: '2026-12-14T11:00:00.000Z' }, run)).toBe(true)
    expect(isNewer({ commit: 'aaa', builtAt: '2026-12-14T10:00:00.000Z' }, run)).toBe(false)
    expect(isNewer(null, run)).toBe(false)
    expect(isNewer({ commit: 'bbb', builtAt: 'x' }, { commit: '', builtAt: '' })).toBe(false)
  })
  it('a /version.json lekérése gyorsítótár nélkül; hibánál null', async () => {
    let opt: RequestInit | undefined, url = ''
    const ok = (async (u: string, o: RequestInit) => { url = u; opt = o; return { ok: true, json: async () => ({ commit: 'c', builtAt: 'b' }) } }) as unknown as typeof fetch
    expect(await fetchServedVersion(ok)).toEqual({ commit: 'c', builtAt: 'b', release: undefined })
    expect(opt?.cache).toBe('no-store'); expect(url).toMatch(/^\/version\.json\?t=\d+$/)
    expect(await fetchServedVersion((async () => { throw new Error('offline') }) as unknown as typeof fetch)).toBeNull()
    expect(await fetchServedVersion((async () => ({ ok: false })) as unknown as typeof fetch)).toBeNull()
  })
  it('betöltéskori automatikus frissítés célverziónként egyszer (nincs újratöltési hurok)', () => {
    const m = new Map<string, string>(), st = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v) } }
    const v = { commit: 'bbb', builtAt: 't1' }
    expect(autoUpdateAllowed(v, st)).toBe(true)
    expect(autoUpdateAllowed(v, st)).toBe(false)
    expect(autoUpdateAllowed({ commit: 'ccc', builtAt: 't2' }, st)).toBe(true)
  })
  it('frissítési beállítások: _headers no-cache (sw.js, manifest, version.json), version.json a buildben, prompt + átvétel', () => {
    const h = src('../public/_headers')
    for (const p of ['/sw.js', '/manifest.webmanifest', '/version.json']) expect(h, p).toMatch(new RegExp('^' + p.replace('.', '\\.') + '\\n\\s+Cache-Control: no-cache', 'm'))
    const n = src('../nuxt.config.ts')
    expect(n).toContain("registerType: 'prompt'"); expect(n).toContain("'nitro:build:public-assets'"); expect(n).toContain("'version.json'")
    expect(n).toMatch(/globPatterns: \['\*\*\/\*\.\{js,css,html,png,svg,ico,woff,woff2,ttf\}'\]/) // a version.json nincs a precache-ben
    const u = src('../app/utils/updates.ts')
    expect(u).toContain("type: 'SKIP_WAITING'"); expect(u).toContain('r.unregister()'); expect(u).toMatch(/caches\.delete/)
    expect(u).not.toMatch(/indexedDB\.deleteDatabase/)
  })
  it('a felületen: „Új verzió érhető el – Frissítés” sáv; betöltéskor magától, folyamatban lévő munkánál nem', () => {
    const l = src('../app/layouts/default.vue')
    expect(l).toMatch(/data-test="uj-verzio-sav"[\s\S]*<b>Új verzió érhető el<\/b>[\s\S]*data-test="uj-verzio-frissites"[^>]*>Frissítés</)
    expect(l).toContain('if (justStarted() && !busy.value && autoUpdateAllowed(served)) { void hardRefresh(); return }')
    expect(l).toContain("if (document.visibilityState === 'visible') { void checkForUpdate(); void versionCheck() }")
  })
  it('a build utáni ellenőrzés a frissítési lánc fájljait is nézi', async () => {
    const { checkUpdateChain } = await import('../scripts/check-sw.mjs')
    const dir = mkdtempSync(join(tmpdir(), 'molio-sw-'))
    expect(checkUpdateChain(dir).ok).toBe(false)
    writeFileSync(join(dir, '_headers'), src('../public/_headers'))
    writeFileSync(join(dir, 'version.json'), JSON.stringify({ commit: 'x', builtAt: '2026-12-14T00:00:00Z' }))
    expect(checkUpdateChain(dir)).toEqual({ ok: true, errors: [] })
    writeFileSync(join(dir, '_headers'), '/sw.js\n  Cache-Control: public, max-age=3600\n')
    expect(checkUpdateChain(dir).ok).toBe(false)
  })
})

describe('verziójelzés', () => {
  it('Demó v2.19b – a v2.19 módosítási gyűjtő alapján; a Névjegyben új sor, a korábbiak megmaradnak', () => {
    expect(VERSION_LINE).toBe('Demó v2.19b – a v2.19 módosítási gyűjtő alapján készült')
    const nv = src('../app/pages/nevjegy.vue')
    expect(nv).toContain('<b>Új a v2.19a részkiadásban (v2.19 módosítási gyűjtő):</b>')
    expect(nv.indexOf('Új a v2.19a')).toBeGreaterThan(nv.indexOf('Új a v2.18'))
    expect(nv).toContain('<b>Új a v2.18 módosítási gyűjtőben:</b>')
  })
})
