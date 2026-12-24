// v2.7d: gyűjtő v2.7 6. pont – kezelés indításakor előtöltés: a tervezett tételek, fogak, felszínek és várható anyagok
// előre bekerülnek, „tervezett” állapotban (felülírja a v2.4 8. pont 5. alpontját). A terv és a valóság elkülönül:
// a tervezett tétel addig nem elvégzett (díj, készlet), amíg meg nem erősítik (diktálással, „Elvégezve”), vagy „Nem történt meg”.
import type { DB, ItemOrigin, PlannedItem, Planned, Surface, SurfaceMap } from './types'
import { pkgForItems } from './logic'
import { planMarks, type PlanMark } from './v24'

export type SItemState = 'done' | 'postponed' | 'suggested' | 'planned' | 'notdone'
export interface SItem { key: string; tooth: number | null; typeId: string; surfaces: Surface[]; origin: ItemOrigin; state: SItemState; fee: number; note?: string }
export type Pair = { tooth: number | null; typeId: string }
export const pairKey = (tooth: number | null, typeId: string) => `${tooth ?? 0}:${typeId}`

/** a diktált (vagy kézzel felvett) tétel ugyanaz-e, mint a tervezett: azonos művelet, és ha a terv fogszámot tartalmaz, azonos fog */
export const matchesPlan = (p: Pair, d: Pair) => p.typeId === d.typeId && (p.tooth === null || p.tooth === d.tooth)

/** 1. alpont: az előtöltés – a tervezett fogak (fogtérkép-jelölés) és felszínek; a meglévő terv-adatokkal összefésülve */
export function prefillPlan(planItems: PlannedItem[], planned: Planned | null): { teeth: number[]; planned: Planned | null } {
  const teeth = [...new Set(planItems.map(p => p.tooth).filter((n): n is number => !!n))].sort((a, b) => a - b)
  if (!teeth.length) return { teeth, planned }
  const out: Planned = planned ? JSON.parse(JSON.stringify(planned)) : { teeth: [], surfaces: {} }
  teeth.forEach(n => { if (!out.teeth.includes(n)) out.teeth.push(n) })
  planItems.forEach(p => { if (p.tooth && p.surfaces.length) out.surfaces[p.tooth] = [...new Set([...(out.surfaces[p.tooth] || []), ...p.surfaces])] })
  out.teeth.sort((a, b) => a - b)
  return { teeth, planned: out }
}

export interface AssembleIn {
  /** v2.23 (B-120): a diktálásban csak következő teendőként / javaslatként szereplő fog × művelet */
  later?: Pair[]
  planItems: PlannedItem[]
  /** a diktálásból felismert elvégzett tételek */
  dictDone: Pair[]
  assign: Record<string, string[]>
  teeth: number[]
  types: string[]
  rmPairs: string[]
  itemState: Record<string, string>
  notDone: Record<string, string>
  hasPlan: boolean
  isBound: (typeId: string) => boolean
  surfaces: SurfaceMap
  fee: (typeId: string, sf: Surface[], tooth?: number | null) => number
  notes?: Record<string, string>
  /** B-050: érvénytelen fogszámú mondatból jött, fog nélküli diktált tételek – külön (fog nélküli, jelölt) sor; a típus nem kerül a kijelölt fogakra */
  loose?: Pair[]
  /** v2.19b (gyűjtő v2.19 3. pont 8.): a diktálásban tagadott műveletek („a tömést ma nem csináltuk meg”) – az előjegyzett tétel „nem végeztük el”, díj nélkül; a terv megmarad */
  negDone?: Pair[]
  /** v2.25: a diktálásban kimondott fogak – a másik foggal mondott művelet nem terjed át rájuk */
  said?: number[]
}
/** a tervezett tétel állapota: Nem történt meg › elhalasztva › kézzel „Elvégezve” › diktálással megerősítve › tervezett */
export function planState(p: Pair, x: Pick<AssembleIn, 'dictDone' | 'itemState' | 'notDone' | 'negDone'>, match: (p: Pair, d: Pair) => boolean = matchesPlan): SItemState {
  const key = pairKey(p.tooth, p.typeId)
  if (key in x.notDone) return 'notdone'
  if (x.itemState[key] === 'postponed') return 'postponed'
  if (x.itemState[key] === 'done') return 'done'
  if (x.dictDone.some(d => match(p, d))) return 'done'
  // v2.19b 3. pont 8.: a kimondott tagadás (a fog nélküli tagadás a terv bármely azonos műveletére)
  if ((x.negDone || []).some(d => d.typeId === p.typeId && (d.tooth === null || p.tooth === null || d.tooth === p.tooth))) return 'notdone'
  return 'planned'
}
/** v2.15 3. pont (B-078): a fog nélküli, foghoz kötött tervezett tételt a foggal diktált tétel nem „nyeli el” (azt a fillPlan tölti ki a foggal);
 * fog nélküli diktálás („a tömés kész”) továbbra is megerősíti */
const planMatch = (isBound: (t: string) => boolean) => (p: Pair, d: Pair) => p.typeId === d.typeId && (p.tooth === null ? d.tooth === null || !isBound(p.typeId) : p.tooth === d.tooth)
/** kezelési tételek (fog × művelet): a tervezett tételek mindig szerepelnek (kék, „tervezett”); a velük azonos diktált tétel nem új sor,
 * hanem megerősítés (4. alpont); a terven kívüli diktált / kézi tétel „kezelés közben hozzáadott” (borostyán) */
export function assembleItems(x: AssembleIn): SItem[] {
  const plan: PlannedItem[] = []
  x.planItems.forEach(p => { if (!plan.some(q => q.tooth === p.tooth && q.typeId === p.typeId) && !x.rmPairs.includes(pairKey(p.tooth, p.typeId))) plan.push(p) })
  const match = planMatch(x.isBound)
  const absorbed = (d: Pair) => plan.some(p => match(p, d))
  const explicit: Pair[] = []
  const addP = (tooth: number | null, typeId: string) => { if (!explicit.some(p => p.tooth === tooth && p.typeId === typeId)) explicit.push({ tooth, typeId }) }
  x.dictDone.forEach(p => addP(p.tooth, p.typeId))
  Object.entries(x.assign).forEach(([n, ts]) => ts.forEach(t => addP(Number(n), t)))
  const valid = (p: Pair) => x.types.includes(p.typeId) && (p.tooth === null || x.teeth.includes(p.tooth)) && !x.rmPairs.includes(pairKey(p.tooth, p.typeId))
  const pairs: Pair[] = explicit.filter(p => p.tooth !== null && valid(p) && !absorbed(p))
  // B-050: a tartományra vonatkozó diktált tétel (híd 14–16) a tartomány minden fogát lefedi – a fog nélküli kezelés nem kerül a pillérre
  const covered = new Set<number | null>([...pairs.map(p => p.tooth), ...plan.map(p => p.tooth), ...x.dictDone.flatMap(p => (p as { range?: number[] }).range || [])])
  const loose = (x.loose || []).filter(p => p.tooth === null && x.types.includes(p.typeId) && !x.rmPairs.includes(pairKey(null, p.typeId)))
  loose.forEach(p => { if (!pairs.some(q => q.tooth === null && q.typeId === p.typeId)) pairs.push({ tooth: null, typeId: p.typeId }) })
  // v2.23 (B-120): a csak következő teendőként / javaslatként mondott pár nem lesz elvégzett tétel
  const later = (n: number, tid: string) => (x.later || []).some(p => p.tooth === n && p.typeId === tid)
  // B-155: a törölt tétel (rmPairs) kifejezett döntés a fogról és a műveletről – a kijelölt fogak × műveletek kitöltése nem tölti újra:
  // a törölt tétel foga nem „üres” fog (nem kapja meg a többi műveletet), a művelete nem „fog nélküli” művelet (nem terjed a többi fogra)
  const rm = x.rmPairs.map(k => { const [n, tid] = k.split(':'); return { tooth: Number(n) || null, typeId: tid! } })
  rm.forEach(p => { if (p.tooth !== null && x.teeth.includes(p.tooth)) covered.add(p.tooth) })
  x.types.forEach(tid => {
    if (x.isBound(tid)) {
      const has = [...explicit, ...plan].some(p => p.typeId === tid && p.tooth !== null && x.teeth.includes(p.tooth))
      if (!has && loose.some(p => p.typeId === tid)) return
      const rmHas = rm.some(p => p.typeId === tid && p.tooth !== null && x.teeth.includes(p.tooth))
      x.teeth.forEach(n => {
        if (pairs.some(p => p.tooth === n && p.typeId === tid) || plan.some(p => p.tooth === n && p.typeId === tid)) return
        // v2.25 5. pont 1.: a diktált, fog nélküli művelet nem kerül olyan fogra, amelyen más művelet hangzott el – a program kérdez
        // B-168: a kimondott nem nyolcas fogról levett bölcsességfog-eltávolítás (`heard`) sem kerül magától a kimondott fogra – a program kérdez
        if (x.said?.includes(n) && x.dictDone.some(d => d.typeId === tid && (d.tooth !== null || (d as { broken?: boolean }).broken || (d as { heard?: number }).heard !== undefined))) return
        if (!later(n, tid) && ((!has && !rmHas && !x.dictDone.some(d => d.typeId === tid && d.tooth === null)) || !covered.has(n)) && !x.rmPairs.includes(pairKey(n, tid))) pairs.push({ tooth: n, typeId: tid })
      })
    } else if (!x.rmPairs.includes(pairKey(null, tid)) && !plan.some(p => p.typeId === tid)) pairs.push({ tooth: null, typeId: tid })
  })
  const out: SItem[] = []
  plan.forEach(p => {
    const sf = p.tooth ? [...(x.surfaces[p.tooth]?.length ? x.surfaces[p.tooth]! : p.surfaces)] : []
    const key = pairKey(p.tooth, p.typeId)
    const state = planState(p, x, match)
    // v2.19b 3. pont 8.: a tagadással „nem végeztük el” tétel díj nélküli
    const negNd = state === 'notdone' && !(key in x.notDone)
    out.push({ key, tooth: p.tooth, typeId: p.typeId, surfaces: sf, origin: 'planned', state, fee: negNd ? 0 : x.fee(p.typeId, sf, p.tooth), note: (negNd ? [x.notes?.[key], 'diktálás: nem végeztük el'].filter(Boolean).join(' · ') : x.notes?.[key]) || undefined })
  })
  pairs.forEach(p => {
    const key = pairKey(p.tooth, p.typeId)
    const sf = p.tooth ? [...(x.surfaces[p.tooth] || [])] : []
    out.push({ key, tooth: p.tooth, typeId: p.typeId, surfaces: sf, origin: x.hasPlan ? 'added' : 'manual', state: x.itemState[key] === 'postponed' ? 'postponed' : 'done', fee: x.fee(p.typeId, sf, p.tooth), ...(x.notes?.[key] ? { note: x.notes[key] } : {}) })
  })
  return out.sort((a, b) => (a.tooth ?? 999) - (b.tooth ?? 999))
}

/** megerősítésre váró (tervezett) tételek */
export const unconfirmed = (items: SItem[]) => items.filter(i => i.state === 'planned')

/** 6. alpont: a mentéskori összesítő kérdés (nem ⚠; az „Egyenként” az alapértelmezett) */
export type PlanChoice = 'done' | 'one' | 'notdone'
export function saveQuestion(n: number): { text: string; buttons: { id: PlanChoice; label: string }[]; def: PlanChoice } | null {
  if (!n) return null
  return { text: `${n} tervezett tétel nincs megerősítve`, buttons: [{ id: 'done', label: 'Mind elvégezve' }, { id: 'one', label: 'Egyenként' }, { id: 'notdone', label: 'Nem történtek meg' }], def: 'one' }
}
/** a választás alkalmazása a megerősítetlen tervezett tételekre („Egyenként”: nem változtat, a felhasználó egyenként dönt) */
export function applyChoice(items: SItem[], choice: PlanChoice, x: { itemState: Record<string, string>; notDone: Record<string, string> }) {
  if (choice === 'one') return 0
  const list = unconfirmed(items)
  list.forEach(i => { if (choice === 'done') { x.itemState[i.key] = 'done'; delete x.notDone[i.key] } else x.notDone[i.key] = x.notDone[i.key] || '' })
  return list.length
}

/** 3. alpont: a várható anyagok – a csomag a még tervezett tételekkel együtt; „tervezett” az az anyag, amely csak tervezett tételből jön */
export function planMaterials(db: Pick<DB, 'types'>, items: SItem[]) {
  const done = items.filter(i => i.state === 'done'), pend = items.filter(i => i.state === 'planned')
  const all = pkgForItems(db, [...done, ...pend])
  const fromDone = pkgForItems(db, done)
  const fromPlanDone = pkgForItems(db, done.filter(i => i.origin === 'planned'))
  const plannedOnly = Object.keys(all).filter(id => !(fromDone[id] || 0))
  return { all, fromDone, fromPlanDone, plannedOnly }
}
/** a mentéskor levonandó anyagok: csak a bejelölt, nem tervezett (elvégzett tételhez tartozó vagy diktált) sorok */
export const deductible = (rows: { id: string; qty: number; checked: boolean; planned?: boolean }[]) => rows.filter(r => r.checked && r.qty > 0 && !r.planned).map(r => ({ item: r.id, qty: r.qty }))

/** 7. alpont: a „Mai feladat” jelölése a tételek állapotából (✓ elvégezve / még nincs rögzítve / Nem történt meg) */
export function taskMarks(db: DB, planItems: PlannedItem[], items: SItem[], notDone: Record<string, string>): PlanMark[] {
  return planMarks(db, planItems, items.filter(i => i.state === 'done'), notDone)
}

/* ---------- 9. alpont: öntanulás – a csomag előtöltött anyagának rendszeres módosítása ---------- */
export const PKG_MOD_THRESHOLD = 3
export interface PkgMod { typeId: string; item: string; qty: number; from: number }
/** a mentett sorok közül azok, ahol egyetlen megerősített tervezett tétel csomagjának anyagát módosították (a csomag alapértékére visszaszámolva) */
export function pkgModCandidates(db: Pick<DB, 'types'>, items: SItem[], rows: { id: string; qty: number; pk: number; checked: boolean; macro?: string; planned?: boolean }[]): PkgMod[] {
  const { fromDone, fromPlanDone } = planMaterials(db, items)
  const pdone = items.filter(i => i.state === 'done' && i.origin === 'planned')
  const out: PkgMod[] = []
  rows.forEach(r => {
    if (!r.checked || r.planned || r.macro || r.qty === r.pk || !(fromPlanDone[r.id] || 0) || fromDone[r.id] !== fromPlanDone[r.id]) return
    const contrib = pdone.filter(i => db.types.find(t => t.id === i.typeId)?.mats.some(m => m.item === r.id))
    if (contrib.length !== 1) return
    const it = contrib[0]!, m = db.types.find(t => t.id === it.typeId)!.mats.find(v => v.item === r.id)!
    const qty = m.per === 'surface' ? Math.round(r.qty / Math.max(1, it.surfaces.length) * 100) / 100 : r.qty
    if (qty !== m.qty) out.push({ typeId: it.typeId, item: r.id, qty, from: m.qty })
  })
  return out
}
/** a módosítások számlálása a kezelési csomagon (matMods: „anyag:mennyiség” → db); a küszöbnél javaslat */
export function countPkgMods(db: Pick<DB, 'types' | 'items'>, mods: PkgMod[]): { text: string; data: PkgMod }[] {
  const notes: { text: string; data: PkgMod }[] = []
  mods.forEach(m => {
    const t = db.types.find(v => v.id === m.typeId); if (!t) return
    const k = `${m.item}:${m.qty}`
    t.matMods = { ...(t.matMods || {}), [k]: (t.matMods?.[k] || 0) + 1 }
    const n = t.matMods[k]!
    if (n >= PKG_MOD_THRESHOLD) notes.push({ text: `A(z) „${t.name}” csomagban a(z) ${db.items.find(i => i.id === m.item)?.name || m.item} mennyiségét már ${n}× ugyanígy módosítottad (${m.from} → ${m.qty}). Frissítsem a csomag alapértékét?`, data: m })
  })
  return notes
}
/** egy koppintással: a csomag alapértéke frissül, az adott anyag számlálói nullázódnak */
export function acceptPkgUpdate(db: Pick<DB, 'types'>, d: Pick<PkgMod, 'typeId' | 'item' | 'qty'>): boolean {
  const t = db.types.find(v => v.id === d.typeId); const m = t?.mats.find(v => v.item === d.item)
  if (!t || !m) return false
  m.qty = d.qty
  t.matMods = Object.fromEntries(Object.entries(t.matMods || {}).filter(([k]) => !k.startsWith(d.item + ':')))
  return true
}

/** adatmegőrzés: a régi (állapot nélküli) mentett tételek elvégzettnek számítanak; a csomag-számláló pótlása */
export function ensureV27d(db: DB): DB {
  db.records.forEach(r => r.items?.forEach(i => { if (!i.state) i.state = 'done'; if (!i.origin) i.origin = 'manual' }))
  return db
}
