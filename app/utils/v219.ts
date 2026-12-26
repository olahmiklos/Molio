// Demó v2.19a – gyűjtő v2.19 11. pont: bővített kezelési díjlista (117 tétel, 13 csoport) és a csoportos, kereshető kezelésválasztó adatai.
// – a díjlista-táblázat sorai (catalog219.ts) kezeléstípusokká: csoport, kód, egység, ár-változatok (fogtípus / felszínszám / választható változat);
// – a meglévő 20 típus azonosítója marad (a korábbi kezelések, sablonok, tesztek érvényesek), csak a díjlista-adatai bővülnek;
// – a diktálási kulcsszavak a táblázatból, de a meglévő felismerést elvivő rövid / általános kulcsszavak csak a keresőben élnek (DICT_ONLY_SEARCH);
// – kereső (ékezet nélkül, kulcsszóra / szinonimára), „Gyakori” sor (utolsó 90 nap), csoportok ki-be kapcsolása, tejfog → „Tejfog eltávolítása”,
// – adat-összefésülés a korábbi demóhasználók böngészőjében tárolt adataival (a saját módosítások megmaradnak).
// Szabályalapú díjszámítás és választó – AI-funkciót nem érint.
import { CATALOG_ROWS, TOOTH_SCOPE, type CatRow } from './catalog219'
import { addDays, norm, today } from './dates'
import type { DB, PackageLine, Synonym, TreatmentType } from './types'

/** a 13 csoport a választó sorrendjében (a terv / mockup szerint), színjellel */
export const GROUPS: { id: string; name: string; color: string }[] = [
  { id: 'VD', name: 'Vizsgálat és diagnosztika', color: '#2a8ccc' },
  { id: 'SZ', name: 'Szájhigiénia és megelőzés', color: '#13b0a5' },
  { id: 'TO', name: 'Tömések', color: '#3fa463' },
  { id: 'GY', name: 'Gyökérkezelés', color: '#8b4fe0' },
  { id: 'SS', name: 'Szájsebészet', color: '#e8344e' },
  { id: 'KO', name: 'Koronák és hidak', color: '#f5b31f' },
  { id: 'PA', name: 'Parodontológia', color: '#ec2f7b' },
  { id: 'IN', name: 'Ínysebészet', color: '#f5891f' },
  { id: 'IM', name: 'Implantológia', color: '#1d6fa6' },
  { id: 'KI', name: 'Kivehető fogpótlás', color: '#4e5661' },
  { id: 'FE', name: 'Fogfehérítés és esztétika', color: '#c58a00' },
  { id: 'FS', name: 'Fogszabályozás', color: '#2c8049' },
  { id: 'ER', name: 'Érzéstelenítés és szedáció', color: '#b49ae8' },
]
/** a díjlistán kívüli (a rendelő által felvett) kezeléstípusok csoportja */
export const OWN_GROUP = { id: 'EG', name: 'Saját kezelések', color: '#9aa5b1' }
export const groupMeta = (id: string) => GROUPS.find(g => g.id === id) || OWN_GROUP
export const groupOf = (t: Pick<TreatmentType, 'group' | 'code'>) => t.group || (t.code ? t.code.slice(0, 2) : OWN_GROUP.id)

/** a v2.18-ig meglévő 20 kezeléstípus (azonosítójuk marad) */
export const LEGACY_IDS = ['kontroll', 'tomes', 'fogko', 'huzas', 'korona', 'gyoker', 'implant', 'rtg', 'opg', 'varratszedes', 'varras', 'konzultacio', 'lenyomat', 'ideigtomes', 'vezeteses', 'cementezes', 'fluoridalas', 'hid', 'statuszfelvetel', 'parostatusz']
/** a meglévő típusok v2.18-as alapára – a migráció csak az ezzel egyező (a felhasználó által nem módosított) árat igazítja a díjlistához */
export const OLD_PRICE: Record<string, number> = { tomes: 25000, fogko: 20000, huzas: 22000, gyoker: 58000, implant: 280000, rtg: 6000, opg: 15000, varratszedes: 8000, ideigtomes: 12000, vezeteses: 5000, hid: 110000, parostatusz: 15000 }
export const OLD_TOMES_SURF: [number, number, number] = [25000, 32000, 38000]

/* ---------------- diktálási kulcsszavak: ütközések kezelése ---------------- */
/** a táblázat kulcsszavai közül csak a keresőben élők (a diktálásban a meglévő felismerés az irányadó – a jelentésben felsorolva):
 *  – GY01: a „trepanál*”, „trepanáci*”, „feltártam*” a meglévő Gyökérkezelés (és az alapszótár SZ-063) kulcsszava;
 *  – SS05: a „nyolcas*” fogszám-pozíció (SZ-013), a „retinált*” fogállapot (retineált) – tételt nem keletkeztethet;
 *  – SS08: a „ciszt*” diagnózis (v2.11b), SS09: a „tályog*” diagnózis, a „megnyitottam*” trepanáció (SZ-063);
 *  – SS06: a „gyökércsúcs*” rendkívüli esemény is („letört a gyökércsúcs” – LF-032), nem rezekció. */
export const DICT_ONLY_SEARCH: Record<string, string[]> = {
  GY01: ['trepanal*', 'trepanaci*', 'feltartam*'],
  SS05: ['nyolcas*', 'retinalt*'],
  SS08: ['ciszt*'],
  SS09: ['talyog*', 'megnyitottam*'],
  SS06: ['gyokercsucs*'],
}
/** pontosító diktálási kulcsszavak a kivett általánosak helyett, illetve a több szavas alakhoz (a tétel így is kimondható) */
const DICT_ADD: Record<string, string[]> = {
  SS08: ['cisztat eltavolit*', 'ciszta eltavolit*', 'cisztektomi*', 'cisztotomi*'],
  // az alapszótár SZ-013 a „bölcsességfog” szót fogszám-pozícióra („nyolcas”) írja át (meglévő viselkedés) – az alaptétel a fokozattal mondható
  SS05: ['elso fokozat*', 'elsofoku*', 'i fokozat*'],
  SS06: ['gyokercsucs rezekci*', 'gyokercsucs reszekci*', 'gyokercsucsrezekci*', 'gyokercsucsreszekci*'],
  SS09: ['talyogot megnyit*', 'talyog megnyitas*', 'talyogmegnyit*', 'talyogot felnyit*'],
  KO02: ['femkeramia koron*'],
  KO03: ['cirkonium koron*', 'cirkon koron*'],
  KO04: ['preselt keramia koron*'],
  IM02: ['premium implantatum beultet*'],
  VD11: ['haromdimenzios*'],
}
/** választható változatok kimondott alakjai (változat-sorszám szerint; az első változat az alaptétel kulcsszavaival) */
const VARIANT_KW: Record<string, string[][]> = {
  // v2.28 2. pont: a „kettes / hármas fokozatú” alak is a fokozat
  SS05: [[], ['masodik fokozat*', 'masodfoku*', 'kettes fokozat*', 'ii fokozat*'], ['harmadik fokozat*', 'harmadfoku*', 'harmas fokozat*', 'iii fokozat*']],
  SS08: [[], ['kozepes ciszt*'], ['nagy ciszt*']],
  PA02: [[], ['zart kuret kvadrans*']],
  PA03: [[], ['nyitott kuret kvadrans*']],
  IM04: [[], ['kulso sinuslift*', 'kulso szinuszlift*', 'kulso sinus lift*']],
  IM07: [[], ['nem felszivodo membran*']],
  IM09: [[], ['premium felepitmeny*', 'premium abutment*']],
  IM10: [[], ['premium ideiglenes felepitmeny*', 'premium ideiglenes abutment*']],
  IM11: [[], ['cirkonium implantatum korona*', 'implantatum cirkonium korona*']],
  FS05: [[], ['esztetikus rogzitett fogszabalyzo*', 'esztetikus rogzitett keszulek*']],
  FS08: [[], ['kivehet* retainer*']],
}
/** a kulcsszó a tokenizálóhoz igazítva: a kötőjel szóhatár („wax-up” → „wax up”), a „3d” két token („3 d”) */
export const kwClean = (k: string) => norm(k).replace(/-/g, ' ').replace(/(\d)([a-z])/g, '$1 $2').replace(/\s+/g, ' ').trim()

/* ---------------- ár-változatok ---------------- */
const parseVariants = (s: string): [string, number][] => s ? s.split(' / ').map(p => { const m = p.trim().match(/^(.*\S)\s+(\d+)$/); return [m ? m[1]! : p.trim(), m ? Number(m[2]) : 0] as [string, number] }) : []
/** fogtípus szerinti ár: [frontfog, kisőrlő, nagyőrlő] (SS01: egygyökerű / többgyökerű = őrlőfog; SS06: frontfog / hátsó fog) */
function byToothOf(code: string, v: [string, number][]): [number, number, number] | null {
  if (!v.length) return null
  const l = v.map(x => norm(x[0]))
  if (l[0] === 'frontfog' && l[1] === 'kisorlo' && l[2] === 'nagyorlo') return [v[0]![1], v[1]![1], v[2]![1]]
  if (code === 'SS01') return [v[0]![1], v[0]![1], v[1]![1]]
  if (code === 'SS06') return [v[0]![1], v[1]![1], v[1]![1]]
  return null
}
/** felszínszám szerinti ár: [1, 2, 3+ felszín] (TO02: kis / nagy tömés = 1 / 2+ felszín) */
function surfOf(code: string, v: [string, number][]): [number, number, number] | null {
  if (code === 'TO01' && v.length === 3) return [v[0]![1], v[1]![1], v[2]![1]]
  if (code === 'TO02' && v.length === 2) return [v[0]![1], v[1]![1], v[1]![1]]
  return null
}
/** fogpozíció → fogtípus (0 frontfog 1–3, 1 kisőrlő 4–5, 2 nagyőrlő 6–8); tejfognál a tejőrlő (4–5) a kisőrlő árával */
export const feeClass = (n: number): 0 | 1 | 2 => { const p = n % 10; return p <= 3 ? 0 : p <= 5 ? 1 : 2 }
export const FEE_CLASS = ['frontfog', 'kisőrlő', 'nagyőrlő'] as const
export const isMilkTooth = (n: number | null | undefined) => !!n && n >= 51 && n <= 85 && n % 10 >= 1 && n % 10 <= 5

/* ---------------- időtartam, csomag, nyilatkozat ---------------- */
const DUR: Record<string, [number, number]> = { VD: [20, 0], SZ: [45, 0], TO: [45, 0], GY: [60, 0], SS: [45, 15], KO: [60, 0], PA: [45, 0], IN: [60, 15], IM: [60, 15], KI: [45, 0], FE: [60, 0], FS: [30, 0], ER: [60, 0] }
const DUR_ROW: Record<string, [number, number]> = { VD06: [30, 0], VD11: [15, 0], VD12: [20, 0], SZ05: [20, 0], SZ06: [10, 0], GY01: [45, 0], GY05: [30, 0], SS02: [20, 0], SS04: [60, 30], SS05: [60, 30], SS06: [60, 30], SS11: [15, 0], IM02: [90, 30], IM04: [90, 30], IM05: [90, 30], KO06: [20, 0], KO07: [30, 0], FS16: [15, 0], ER02: [60, 0], ER03: [60, 0] }
const CONSENT: Record<string, string> = { TO: 'tomes', GY: 'gyoker', SS: 'huzas', IN: 'huzas', KO: 'korona', IM: 'implant' }
const STATUS_AFTER: Record<string, string> = { TO02: 'tomott', FE05: 'tomott', GY03: 'gyokerkezelt', KO02: 'korona', KO03: 'korona', KO04: 'korona', SS02: 'hianyzik', SS03: 'hianyzik', SS04: 'hianyzik', SS05: 'hianyzik', IM02: 'implantatum' }
/** anyagcsomag a gyakori ~30 új tételhez, a meglévő anyagokból (a többinél üres, kézzel bővíthető) */
const V = (item: string, qty = 1): PackageLine => ({ item, qty, per: 'visit' }), T = (item: string, qty = 1): PackageLine => ({ item, qty, per: 'tooth' })
const BASE = [V('kesz', 2), V('nyal')], ANEST = [V('amp'), V('tu')], ANEST2 = [V('amp', 2), V('tu2')]
const MATS: Record<string, PackageLine[]> = {
  SZ02: [...BASE, V('tamp', 4), V('polir', 3)], SZ03: [V('kesz', 2), V('polir')], SZ05: [...BASE, T('tamp', 2), T('sav'), T('bond')], SZ06: ANEST,
  TO02: [...ANEST, ...BASE, T('tamp', 3), T('sav'), { item: 'bond', qty: 1, per: 'surface' }, { item: 'komp', qty: 1, per: 'surface' }, T('polir')],
  TO04: [...BASE, T('gic')], TO05: [...BASE, T('bond'), T('komp')], TO06: [...BASE, T('sav'), T('bond'), T('komp')],
  GY01: [...ANEST, ...BASE, T('tamp', 3), T('resz'), T('obl', 5), T('tu4'), T('ideig')], GY03: [...BASE, T('tamp', 2), T('gutta', 6), T('obl', 5), T('tu4')],
  GY04: [...BASE, T('obl', 5), T('tu4'), T('ideig'), T('caoh')], GY05: [...BASE, T('bond'), T('cement')], GY06: [...ANEST, ...BASE, T('resz', 3), T('obl', 10), T('tu4')],
  KO02: [...BASE, V('leny', 2)], KO03: [...BASE, V('leny', 2)], KO04: [...BASE, V('leny', 2)], KO06: BASE, KO07: [...BASE, T('ideig')], KO09: [...BASE, T('bond'), T('komp')],
  SS02: [V('topik'), ...BASE, T('tamp'), T('gez')], SS03: [...ANEST2, ...BASE, T('tamp', 2), T('gez', 2)], SS04: [...ANEST2, ...BASE, T('gez', 2), T('varrat'), T('hemo')],
  SS05: [...ANEST2, ...BASE, T('gez', 2), T('varrat'), T('hemo')], SS06: [...ANEST2, ...BASE, T('gez', 2), T('varrat')], SS09: [...ANEST, ...BASE, V('gez', 2)],
  PA02: [...ANEST, ...BASE, V('obl', 5), V('gez')], PA03: [...ANEST2, ...BASE, V('varrat'), V('gez', 2)], PA05: [...BASE, T('sav'), T('bond'), T('komp')],
  PA06: [...BASE, V('polir', 2)], PA07: [...BASE, V('tamp', 4), V('polir', 3)],
  IM03: [...ANEST, ...BASE, T('gyogy')], IM11: [...BASE, T('cement')], KI08: [V('kesz', 2), V('leny')], FE01: BASE,
}

/* ---------------- a díjlista kezeléstípusai ---------------- */
interface CatInfo { row: CatRow; idx: number; group: string; byTooth: [number, number, number] | null; surf: [number, number, number] | null; variants: [string, number][] }
const INFO: CatInfo[] = CATALOG_ROWS.map((row, idx) => {
  const v = parseVariants(row[4]), byTooth = byToothOf(row[0], v), surf = surfOf(row[0], v)
  return { row, idx, group: row[0].slice(0, 2), byTooth, surf, variants: byTooth || surf ? [] : v }
})
export const CATALOG_BY_CODE = new Map(INFO.map(i => [i.row[0], i]))
/** a díjlista-sor sorszáma (a választó ezt a sorrendet követi) */
export const catalogIndex = (t: Pick<TreatmentType, 'code'>) => (t.code ? (CATALOG_BY_CODE.get(t.code.split('_')[0]!)?.idx ?? 999) : 999)
const idOf = (i: CatInfo) => i.row[8] || i.row[0].toLowerCase()

/** a diktálási kulcsszavak (a csak-kereső kulcsszavak nélkül, a pontosító alakokkal) és a kereső szinonimái */
function kwOf(code: string, kws: string[]): { kw: string[]; search: string[] } {
  const drop = new Set(DICT_ONLY_SEARCH[code] || [])
  const kw = [...new Set([...kws.filter(k => !drop.has(k)), ...(DICT_ADD[code] || [])].map(kwClean))]
  const search = [...new Set(kws.map(k => kwClean(k).replace(/\*/g, '')))]
  return { kw, search }
}
/** a meglévő 20 típus díjlista-adatai (kód, csoport, egység, fogtípus / felszín szerinti ár) – a kulcsszavak és a név változatlanok */
export function catalogMeta(id: string): Partial<TreatmentType> | null {
  const i = INFO.find(x => x.row[8] === id); if (!i) return null
  const [code, , unit, price] = i.row
  return { code, group: i.group, unit, price: i.surf ? i.surf[0] : price, ...(i.byTooth ? { byTooth: i.byTooth } : {}), ...(i.surf ? { priceBySurf: i.surf } : {}), search: kwOf(code, i.row[7]).search }
}
/** a díjlista új (a demóban eddig nem szereplő) tételei kezeléstípusként; a választható változatok külön (alaptételhez kötött) típusként */
export function v219Types(): TreatmentType[] {
  const out: TreatmentType[] = []
  INFO.filter(i => !i.row[8]).forEach(i => {
    const [code, name, unit, price, , bound, surface, kws] = i.row
    const g = groupMeta(i.group), [dur, buffer] = DUR_ROW[code] || DUR[i.group] || [30, 0]
    const { kw, search } = kwOf(code, kws)
    const base: TreatmentType = {
      id: code.toLowerCase(), code, group: i.group, unit, name, dur, buffer, price: i.variants[0]?.[1] ?? (i.surf ? i.surf[0] : price),
      ...(i.byTooth ? { byTooth: i.byTooth } : {}), ...(i.surf ? { priceBySurf: i.surf, needsSurface: true } : surface ? { needsSurface: true } : {}),
      ...(i.variants.length ? { variantLabel: i.variants[0]![0] } : {}),
      toothBound: bound, ...(TOOTH_SCOPE[code] ? { toothScope: TOOTH_SCOPE[code] } : {}), kw, search, mats: (MATS[code] || []).map(m => ({ ...m })), color: g.color,
      consent: CONSENT[i.group] || 'altalanos', ...(STATUS_AFTER[code] ? { statusAfter: STATUS_AFTER[code] } : {}), v219: true,
    }
    out.push(base)
    i.variants.slice(1).forEach(([label, p], k) => {
      out.push({ ...base, id: `${base.id}_${k + 2}`, code: `${code}_${k + 2}`, name: `${name} – ${label}`, price: p, variantOf: base.id, variantLabel: label,
        kw: (VARIANT_KW[code]?.[k + 1] || []).map(kwClean), search: [norm(label)], mats: base.mats.map(m => ({ ...m })) })
    })
  })
  return out
}
/** a választóban sorként megjelenő tételek (a változatok az alaptétel sorában) */
export const isRow = (t: TreatmentType) => !t.variantOf
export const variantsOf = (types: TreatmentType[], t: TreatmentType) => (t.variantLabel ? [t, ...types.filter(x => x.variantOf === t.id)] : [])
export const rowOf = (types: TreatmentType[], t: TreatmentType) => (t.variantOf ? types.find(x => x.id === t.variantOf) || t : t)

/* ---------------- díj ---------------- */
/** a tétel díja egy fogra / felszínszámra: felszínszám szerint, fogtípus szerint, egyébként az ár */
export function priceOf(t: TreatmentType, tooth?: number | null, nSurf = 1): number {
  if (t.priceBySurf && t.needsSurface) return t.priceBySurf[Math.min(3, Math.max(1, nSurf)) - 1]!
  if (t.byTooth && tooth) return t.byTooth[feeClass(tooth)]
  return t.price || 0
}
/** tejfogszámnál (51–85) a foghúzás automatikusan „Tejfog eltávolítása” (ha a csoportja be van kapcsolva) */
export function resolveForTooth(types: TreatmentType[], typeId: string, tooth: number | null | undefined): string {
  if (typeId === 'huzas' && isMilkTooth(tooth)) { const tj = types.find(t => t.code === 'SS02' && !t.off); if (tj) return tj.id }
  return typeId
}
/** a diktálásból: ha a kimondott változat is felismerődött, az alaptétel kiesik (a kimondott változat dönt) */
export function dropVariantBase(ids: Set<string>, types: TreatmentType[]) {
  ids.forEach(id => { const b = types.find(t => t.id === id)?.variantOf; if (b && ids.has(b)) ids.delete(b) })
  return ids
}

/* ---------------- kereső ---------------- */
const hay = (t: TreatmentType) => norm([t.name, t.code || '', groupMeta(groupOf(t)).name, t.variantLabel || '', ...(t.kw || []).map(k => k.replace(/\*/g, '')), ...(t.search || [])].join(' '))
/** keresés az összes (bekapcsolt) csoportban: ékezet és kis- / nagybetű nélkül, minden szóra; a név, a kód, a diktálási kulcsszavak, a kereső szinonimái
 *  és a rendelő szinonimái (Kódtáblák → Szinonimák) szerint. Az eredmény sorok (a változat az alaptétel sorában). Sorrend: névkezdet, név, egyéb. */
export function searchTypes(types: TreatmentType[], q: string, synonyms: Synonym[] = []): TreatmentType[] {
  const words = norm(q).replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(Boolean)
  if (!words.length) return []
  const syn = synonyms.map(s => [norm(s.from), norm(s.to)] as [string, string])
  const extra = (t: TreatmentType) => syn.filter(([, to]) => norm(t.name).includes(to) || (t.kw || []).some(k => to.startsWith(k.replace(/\*$/, '')))).map(([f]) => f).join(' ')
  const seen = new Set<string>(), out: { t: TreatmentType; sc: number }[] = []
  types.filter(t => !t.off).forEach(t => {
    const h = hay(t) + ' ' + extra(t)
    if (!words.every(w => h.includes(w))) return
    const r = rowOf(types, t); if (seen.has(r.id)) return; seen.add(r.id)
    const n = norm(r.name), w0 = words[0]!, full = words.join(' ')
    out.push({ t: r, sc: n === full || n.replace(/[^a-z0-9 ]+/g, '') === full ? -1 : n.startsWith(w0) ? 0 : n.split(/[^a-z0-9]+/).some(x => x.startsWith(w0)) ? 1 : 2 })
  })
  // sorrend: pontos név, névkezdet, szókezdet, egyéb; azon belül a rövidebb név (az általánosabb tétel), majd a díjlista sorrendje
  return out.sort((a, b) => a.sc - b.sc || a.t.name.length - b.t.name.length || catalogIndex(a.t) - catalogIndex(b.t)).map(x => x.t)
}

/* ---------------- „Gyakori” sor ---------------- */
/** üres adatnál a terv (mockup) szerinti alaplista */
export const FREQ_DEFAULT = ['tomes', 'gyoker', 'huzas', 'rtg', 'vezeteses', 'fogko']
/** a rendelő utolsó 90 napjának leggyakoribb tételei (6–8), üres adatnál az alaplista; csak bekapcsolt, sorként látszó tételek */
export function frequentTypes(db: Pick<DB, 'records' | 'types'>, now = today(), n = 8): string[] {
  const since = addDays(now, -90), cnt = new Map<string, number>()
  db.records.filter(r => r.date >= since && r.date <= now).forEach(r => {
    const ids = r.items?.length ? r.items.map(i => i.typeId) : r.typeIds
    ids.forEach(id => cnt.set(id, (cnt.get(id) || 0) + 1))
  })
  const ok = (id: string) => { const t = db.types.find(x => x.id === id); return !!t && !t.off }
  const top = [...cnt.entries()].map(([id, c]) => [rowIdOf(db.types, id), c] as [string, number]).filter(([id]) => ok(id))
  const merged = new Map<string, number>(); top.forEach(([id, c]) => merged.set(id, (merged.get(id) || 0) + c))
  const out = [...merged.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id).slice(0, n)
  for (const id of FREQ_DEFAULT) if (out.length < 6 && !out.includes(id) && ok(id)) out.push(id)
  return out
}
const rowIdOf = (types: TreatmentType[], id: string) => types.find(t => t.id === id)?.variantOf || id

/* ---------------- csoportok be- / kikapcsolása ---------------- */
export const groupTypes = (types: TreatmentType[], gid: string) => types.filter(t => groupOf(t) === gid)
export const groupOn = (types: TreatmentType[], gid: string) => groupTypes(types, gid).some(t => !t.off)
export function setGroupOn(types: TreatmentType[], gid: string, on: boolean) { groupTypes(types, gid).forEach(t => { if (on) delete t.off; else t.off = true }) }
/** a választó csoportjai: a díjlista 13 csoportja (+ a saját kezelések, ha vannak), tételszámmal */
export function pickerGroups(types: TreatmentType[], all = false) {
  const ids = [...GROUPS.map(g => g.id), ...(types.some(t => groupOf(t) === OWN_GROUP.id) ? [OWN_GROUP.id] : [])]
  return ids.map(id => ({ ...groupMeta(id), n: groupTypes(types, id).filter(isRow).length, on: groupOn(types, id) })).filter(g => g.n && (all || g.on))
}

/* ---------------- adat-összefésülés (korábbi demóhasználók) ---------------- */
/** a meglévő típusok díjlista-adatai (ha hiányoznak) és az árak igazítása – csak a nem módosított árnál; az új típusokat az ensureV211 pótolja */
export function ensureV219(db: DB): DB {
  db.types.forEach(t => {
    const m = catalogMeta(t.id); if (!m) return
    if (!t.code) { t.code = m.code; t.group = m.group; t.unit = m.unit }
    if (t.search === undefined) t.search = m.search
    if (m.byTooth && t.byTooth === undefined && (OLD_PRICE[t.id] === undefined || t.price === OLD_PRICE[t.id])) t.byTooth = [...m.byTooth]
    if (OLD_PRICE[t.id] !== undefined && t.price === OLD_PRICE[t.id]) t.price = m.price!
    if (t.id === 'tomes' && m.priceBySurf && t.priceBySurf && t.priceBySurf.join() === OLD_TOMES_SURF.join()) t.priceBySurf = [...m.priceBySurf]
  })
  return db
}
