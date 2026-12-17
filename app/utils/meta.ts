// A program verziója és a specifikáció, amely alapján készült
declare const __MOLIO_BUILD__: { commit: string; branch: string; builtAt: string } | undefined

export const APP_VERSION = '2.25.0'
/** a verziójelzés alapja: demó v2.25 (teszt ági kiadás, a v2.25 módosítási gyűjtő 3., 4. pontja, az 5. pont első lépése és a B-133–B-146 hibák alapján) */
export const APP_LABEL = 'Molio – bemutató (demó) verzió v2.25'
/** a kiadás rövid jelölése (a teszt ági részkiadásoknál betűvel: v2.13a, v2.13b…) */
export const RELEASE_SHORT = 'v2.25'
/** a módosítási gyűjtő, amely alapján a részkiadás készült (a main-kiadásnál a specifikáció verziója) */
export const COLLECTOR = 'v2.25'
/** részkiadásnál a gyűjtő megvalósított pontjai (üres = a teljes gyűjtő; a v2.12a a v2.12 gyűjtő 1. pontja, a v2.12b a 2. és 3. pontja – a felirat a feladat szerint pontlista nélkül) */
export const COLLECTOR_POINTS = ''
/** true: a kiadás a kész specifikáción alapul (main-kiadás); false: a teszt ági részkiadás a még ki nem adott gyűjtőn alapul */
export const SPEC_RELEASE = false
export const SPEC = {
  title: 'Molio_fogorvosi_szoftver_specifikacio_v2.12',
  name: 'Molio — Fogorvosi Szoftver — Funkcionális Specifikáció',
  version: 'v2.12',
  /** a specifikáció utolsó módosítása */
  date: '2026. december 10.',
}

/** a buildkor (nuxt.config.ts) a ténylegesen fordított kódból kerül be: build ideje, ág és commit; nem kézzel írt szöveg */
export interface BuildInfo { commit: string; short: string; branch: string; builtAt: string; env: 'TESZT' | 'DEMÓ' | 'FEJLESZTŐI' }
export function buildInfo(): BuildInfo {
  const b = typeof __MOLIO_BUILD__ !== 'undefined' ? __MOLIO_BUILD__ : { commit: '', branch: '', builtAt: new Date().toISOString() }
  // a main ág a nyilvános (ügyfeleknek szóló) demó, minden más ág tesztkörnyezet
  const env: BuildInfo['env'] = b.branch === 'main' ? 'DEMÓ' : b.branch ? 'TESZT' : 'FEJLESZTŐI'
  return { commit: b.commit, short: b.commit.slice(0, 7), branch: b.branch, builtAt: b.builtAt, env }
}
/** v2.4 4., 12., 20. pont: a fejlesztői rétegek (Fejlesztői részletek, Diktálás-labor, Látogatások) csak a nem-main buildben vannak.
 * Fordításkor (nuxt.config.ts → vite define) dől el: a main buildben `false`, így a hozzá tartozó kód a csomagból kimarad. */
declare const __MOLIO_DEV__: boolean | undefined
export const DEV_TOOLS: boolean = typeof __MOLIO_DEV__ !== 'undefined' ? __MOLIO_DEV__ : buildInfo().env !== 'DEMÓ'
/** a látogatási naplóban és a központi mentésben használt ágjelölés */
export const BRANCH_TAG = (): 'main' | 'teszt' => (buildInfo().env === 'DEMÓ' ? 'main' : 'teszt')
const HU_DATE = (iso: string) => new Intl.DateTimeFormat('hu-HU', { timeZone: 'Europe/Budapest', year: 'numeric', month: 'long', day: 'numeric' }).format(new Date(iso))
const HU_TIME = (iso: string) => new Intl.DateTimeFormat('hu-HU', { timeZone: 'Europe/Budapest', hour: '2-digit', minute: '2-digit' }).format(new Date(iso))
const ISO_DAY = (iso: string) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Budapest' }).format(new Date(iso))
/** a build dátuma és ideje (budapesti idő szerint) */
export const BUILD_DATE = ISO_DAY(buildInfo().builtAt)
export const BUILD_DATE_HU = HU_DATE(buildInfo().builtAt)
export const BUILD_TIME_HU = `${HU_DATE(buildInfo().builtAt)} ${HU_TIME(buildInfo().builtAt)}`
/** B-053: a felületi „Demó vX.Y” jelölés – minden felirat ebből (és a RELEASE_SHORT-ból) készül, kézzel írt verziószám nincs */
export const DEMO_LABEL = `Demó ${RELEASE_SHORT}`
/** a felületi verziójelzés: „Demó v2.12b – a v2.12 módosítási gyűjtő alapján készült” (a build dátumával együtt jelenik meg) */
export const VERSION_LINE = SPEC_RELEASE
  ? `${DEMO_LABEL} – a specifikáció ${SPEC.version} alapján készült`
  : `${DEMO_LABEL} – a ${COLLECTOR} módosítási gyűjtő${COLLECTOR_POINTS ? ` (${COLLECTOR_POINTS})` : ''} alapján készült`
/** rövid jelvény a láblécben és a bejelentkezési képernyőn: „Demó v2.12b · gyűjtő 2.12 · 2026-12-09” */
export const VERSION_BADGE = SPEC_RELEASE
  ? `${DEMO_LABEL} · spec ${SPEC.version.replace(/^v/, '')} · ${BUILD_DATE}`
  : `${DEMO_LABEL} · gyűjtő ${COLLECTOR.replace(/^v/, '')} · ${BUILD_DATE}`
/** B-032: az exportok (labor CSV, próbanapló) verziójelölése – ugyanabból a forrásból, mint a lábléc: „demó v2.9 · gyűjtő v2.9” (a commit külön oszlopban) */
export const EXPORT_VERSION = `demó ${RELEASE_SHORT} · ${SPEC_RELEASE ? 'spec' : 'gyűjtő'} ${SPEC_RELEASE ? SPEC.version : COLLECTOR}`
/** a verzióadatok másolható, szöveges formában (hibabejelentéshez) */
export function versionReport(dataVersion: number): string {
  const b = buildInfo()
  return [VERSION_LINE, `Program: Molio ${APP_VERSION}`, `Specifikáció: ${SPEC.title}`, `Kiadás: ${BUILD_TIME_HU}`, `Környezet: ${b.env}${b.branch ? ' (' + b.branch + ' ág)' : ''}`, `Adatverzió: ${dataVersion}`, `Build: ${b.short || 'ismeretlen'}`].join('\n')
}
/** a demóban egy diktálás-gombnyomás legfeljebb ennyi másodpercig rögzít (a végleges változatban hosszabb diktálás engedélyezett) */
export const DICTATION_LIMIT_S = 30
/** a felhasználói kézikönyv (a buildkor készül a docs/kezikonyv.md-ből) */
export const MANUAL = { pdf: '/kezikonyv/Molio_felhasznaloi_kezikonyv.pdf', meta: '/kezikonyv/meta.json' }
