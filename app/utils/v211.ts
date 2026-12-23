// Demó v2.11a – gyűjtő v2.11 2., 4., 5., 7. pont: tiszta, tesztelhető függvények (a 3. pont hangzáskulcsa: dict/sound.ts).
// 2. pont: állapot kezelés közben (b), tartományra vonatkozó tétel (e), anyagváltozat (d), következő teendő időpont-javaslata (c), törzsadat-pótlás.
// 4. pont: kétértelmű mondat jelöltjeinek pontozása az előjegyzés / csomag / rögzített fogak / szokásos mennyiség alapján.
// 5. pont: életszerűségi ellenőrzés (nem blokkol; a jelzett mennyiség készletlevonása csak elfogadás után).
// 7. pont: egy koppintásos visszakérdezés (legfeljebb 2 kérdés), hangos válasz, a választás helyi megjegyzése.
import { ponticOf, spanRoles } from './v222'
import type { DB, Dentition, Item, StatusDef, Surface, TreatmentType } from './types'
import { analyzeItems, analyzeStatus, anyKw, cardinalTooth, findRanges, findTeeth, invalidTeeth, numVal, ordinalOf, tokenize, typeHitAt, type ItemPair } from './parser'
import { DEFAULT_STATUS_DICT } from './parser'
import { defaultItems, defaultTypes, KORONA_NOT_BEFORE, MAX_PER, REPLACES } from './defaults'
import { dentitionOf, isFront, isUpper, toothSuffix, validTooth } from './teeth'
import { norm } from './dates'
import { DECIMAL_UNITS } from './dict/review'

/* =====================================================================
 * 2. pont (b): állapot / lelet kezelés közben
 * ===================================================================== */
/** a leletként (nem kezelésként) mondott állapotok: a fog nélküli mondatrészben a mondat előző fogára vonatkoznak („Tejfog 75, szuvas, tömés”) */
export const FINDING_STATES = new Set(['szuvas', 'torott', 'mozgathato', 'retinalt', 'gyokermaradvany', 'hianyzik', 'ep'])
interface Ctx { types: TreatmentType[]; items: Item[] }
/** a kezelési diktálás fogállapotai: a „Státusz diktálása” szabályai (csak a kimondott fogakra) + a fog nélküli leletszó a mondat előző fogára + a híd köztes tagja (hídtag) */
export function treatStatus(text: string, dict: StatusDef[], ctx: Ctx, dentition: Dentition = 'permanent'): Record<string, string[]> {
  // v2.19b: a kezelési diktálásban a művelet kulcsszava („tömés”, „korona”) nem állapot – a „tömött”, „koronás”, „kihúzva” stb. igen
  const skip = (toks: string[], i: number) => !/^(tomott|gyokerkezelt|gyokertomott|koronas|koronazott|implantatumos|hidtag|extrahalt|hianyz)/.test(toks[i] || '') && (typeHitAt(toks, i, ctx.types).length > 0 || (toks[i - 1] === 'ideiglenes' && toks[i]!.startsWith('koron')))
  const out: Record<string, string[]> = JSON.parse(JSON.stringify(analyzeStatus(text, dict, dentition, { explicitOnly: true, skip }).teeth))
  const add = (n: number, code: string) => { const l = (out[n] = out[n] || []); if (!l.includes(code)) l.push(code) }
  const isMat = (toks: string[], i: number) => ctx.items.some(it => anyKw(toks, i, it.kw))
  for (const sen of String(text || '').split(/[.!?;\n]+/)) {
    let cur: number[] = []
    for (const seg of sen.split(/[,:]+/)) {
      const toks = tokenize(seg).filter(t => t !== '|')
      // v2.12c (11. pont): „a többi ép” nem az előző fogé (a többi fogra vonatkozik – vázlatként, külön kezelve)
      if (toks.some(t => t.startsWith('tobbi') || t.startsWith('maradek'))) { cur = []; continue }
      const ms = findTeeth(toks, { ctx })
      if (ms.length) { cur = [...new Set([...ms.map(m => m.n), ...findRanges(toks, ms).flatMap(r => r.teeth)])]; continue }
      // a mondatrész saját (rag nélküli) fogszáma: „a 37 szuvas” – nem az előző fogé
      const bare = toks.filter(t => /^\d{2}$/.test(t) && validTooth(+t)).map(Number)
      const target = bare.length ? bare : cur
      if (!target.length) continue
      for (let i = 0; i < toks.length; i++) {
        if (typeHitAt(toks, i, ctx.types).length || isMat(toks, i)) continue
        const d = dict.find(x => FINDING_STATES.has(x.id) && x.kw.some(kw => anyKw(toks, i, [kw])))
        if (d) target.forEach(n => add(n, d.id))
      }
    }
  }
  // 2. pont (e): a híd köztes tagja hídtag (a pillérek állapota a mentéskori „statusAfter” ajánlatból jön)
  const done = analyzeItems(text, ctx).done
  done.forEach(p => { if (p.range && p.range.length > 2) ponticOf(p).forEach(n => add(n, 'hidtag')) })
  // az ideiglenes tömés nem „tömött” állapot
  done.forEach(p => { if (p.typeId === 'ideigtomes' && p.tooth && out[p.tooth]) { out[p.tooth] = out[p.tooth]!.filter(c => c !== 'tomott'); if (!out[p.tooth]!.length) delete out[p.tooth] } })
  return out
}

/* =====================================================================
 * 2. pont (e): tartományra vonatkozó tétel – egy sor a tartomány első fogán, a díj tagonként
 * ===================================================================== */
export interface SpanLike { key: string; tooth: number | null; typeId: string; fee: number; note?: string; origin?: string }
/** v2.20: a híd fogai a tétel sorában: tartomány „14–16”, felsorolt fogak „24, 26” */
export const rangeLabel = (p: Pick<ItemPair, 'range' | 'listed'>) => (p.listed ? p.range!.join(', ') : `${p.range![0]}–${p.range![p.range!.length - 1]}`)
export function spanItems<T extends SpanLike>(items: T[], done: ItemPair[], types: TreatmentType[]): T[] {
  const spans = done.filter(p => p.range && p.range.length > 1 && types.find(t => t.id === p.typeId)?.span)
  if (!spans.length) return items
  const drop = new Set<string>(), patch = new Map<string, { note: string; mult: number }>()
  spans.forEach(p => {
    const [a, ...rest] = p.range!
    items.forEach(i => { if (i.typeId === p.typeId && i.tooth !== null && rest.includes(i.tooth) && i.origin !== 'planned') drop.add(i.key) })
    const head = items.find(i => i.typeId === p.typeId && i.tooth === a)
    if (head) patch.set(head.key, { note: `${rangeLabel(p)} (${spanRoles(p)})`, mult: p.range!.length })
  })
  return items.filter(i => !drop.has(i.key)).map(i => { const pt = patch.get(i.key); return pt ? { ...i, note: [i.note, pt.note].filter(Boolean).join(' · '), fee: i.fee * pt.mult } : i })
}

/* =====================================================================
 * 2. pont (d): anyagváltozat – a változat a csomag alapanyagát felülírja
 * ===================================================================== */
/** „üvegionomer tömés”: a csomag kompozitja helyett üvegionomer (ugyanannyi); a többi csomag-anyag változatlan */
export function applyVariants(pkg: Record<string, number>, mentioned: string[], items: Item[]): { pkg: Record<string, number>; replaced: { from: string; to: string }[] } {
  const out = { ...pkg }, replaced: { from: string; to: string }[] = []
  mentioned.forEach(id => {
    const base = items.find(i => i.id === id)?.replaces
    // v2.20 4. pont 9.: két eltérő színű kompozit egy kezelésben („36 A2, 37 A3”) – a csomag mennyisége megoszlik
    if (base && mentioned.includes(base) && id.startsWith('komp') && (out[base] || 0) > 1) { const h = Math.floor(out[base]! / 2); out[id] = Math.max(out[id] || 0, h); out[base]! -= h; replaced.push({ from: base, to: id }); return }
    if (!base || !(out[base] || 0)) return
    out[id] = Math.max(out[id] || 0, out[base]!)
    delete out[base]
    replaced.push({ from: base, to: id })
  })
  return { pkg: out, replaced }
}

/* =====================================================================
 * 2. pont (c): következő teendő – időpont-javaslat a megadott időtávra (foglalás csak kattintásra)
 * ===================================================================== */
/** az első szabad időpont a határnaptól (ha a határnap múlt, mától); a foglalást nem végzi el */
export function nextStepSlot(free: (fromDate: string) => [string, string][], due: string | null, today: string): { date: string; time: string } | null {
  const from = due && due > today ? due : today
  const s = free(from)[0]
  return s ? { date: s[0], time: s[1] } : null
}

/* =====================================================================
 * Törzsadat-pótlás a böngészőben tárolt (régebbi) adatokhoz – adatvesztés nélkül
 * ===================================================================== */
/** v2.20 4. pont: a mintakészlet új anyagai – ha a felhasználó már felvette (azonos kezdetű néven), nem duplázódik */
const V220_NEW = ['komp3', 'kompflow', 'ionoseal', 'brillflow']
const sameItem = (a: string, b: string) => { const k = (s: string) => norm(s).replace(/\([^)]*\)/g, '').replace(/\s+/g, ' ').trim(); return k(a) === k(b) }
export function ensureV211(db: DB): DB {
  const types = defaultTypes(), items = defaultItems()
  types.forEach(t => { if (!db.types.some(x => x.id === t.id)) db.types.push(t) })
  const kor = db.types.find(t => t.id === 'korona')
  if (kor && !kor.notBefore) kor.notBefore = [...KORONA_NOT_BEFORE]
  items.forEach(it => { if (!db.items.some(x => x.id === it.id || (V220_NEW.includes(it.id) && sameItem(x.name, it.name)))) db.items.push({ ...it, siteId: db.items[0]?.siteId || it.siteId }) })
  // v2.25 4. pont: a „Brillance Flow” néven már felvett anyag is megkapja a Brilliant Flow kulcsszavait (nem lesz belőle kettő)
  const bf = items.find(i => i.id === 'brillflow'), own = db.items.filter(i => i.id !== 'brillflow' && /^brill?i?a/.test(norm(i.name)) && /flow/.test(norm(i.name)))
  if (bf && own[0]) { db.items = db.items.filter(i => i.id !== 'brillflow' || i.stock !== bf.stock || db.movements?.some(m => m.item === 'brillflow')); if (!db.items.some(i => i.id === 'brillflow')) own[0].kw = [...new Set([...(own[0].kw || []), ...bf.kw])] }
  db.items.forEach(it => { if (it.maxPer === undefined) it.maxPer = MAX_PER[it.id] ?? null; if (it.replaces === undefined) it.replaces = REPLACES[it.id] ?? null })
  const sd = db.settings.statusDict
  DEFAULT_STATUS_DICT.forEach(d => { if (!sd.some(x => x.id === d.id)) sd.push({ ...d, kw: [...d.kw] }) })
  return db
}

/* =====================================================================
 * 4. pont: jelöltek pontozása kétértelműségnél
 * ===================================================================== */
export type CandId = 'qty' | 'tooth' | 'dec'
export interface Cand { id: CandId; label: string; score: number; reasons: string[]; tooth?: number; qty?: number }
export interface AmbHit {
  key: string
  /** az érintett szövegrész (értelmezett, ékezet nélküli alak) */
  phrase: string
  /** a szövegrész tokenjei (a cseréhez) */
  words: string[]
  item: string
  n: number
  ord: number
  cands: Cand[]
  /** a legjobb jelölt */
  winner: CandId
  /** jól elválik-e a győztes (nincs kérdés) */
  clear: boolean
  /** volt-e előjegyzés (kontextus); nélküle a mostani működés marad */
  ctx: boolean
  /** azonos kétértelműség azonosítója a választás megjegyzéséhez (7. pont 4.) */
  sig: string
}
export interface AmbCtx {
  items: Item[]
  types: TreatmentType[]
  /** az előjegyzett (tervezett) tételek */
  planItems: { tooth: number | null; typeId: string }[]
  /** a diktálásban már rögzített (a kétes kifejezésen kívül említett) fogak */
  teeth?: number[]
}
/** a győztes legalább ennyivel előzze a másodikat (különben visszakérdezés) */
export const CLEAR_GAP = 1.5
const NUMV: Record<string, number> = { egy: 1, ket: 2, ketto: 2, harom: 3, negy: 4, ot: 5, hat: 6, het: 7, nyolc: 8, kilenc: 9, tiz: 10 }
const unitShort = (it: Item) => it.name.split(/[ ,(]/)[0]!
/** „három hatos injekció”, „3 6-os ampulla”, „két hetes kompozit”: szám + sorszámnév (vagy képzős számjegy) + anyag */
export function findAmbiguities(text: string, c: AmbCtx): AmbHit[] {
  const toks = tokenize(text)
  const out: AmbHit[] = []
  const planTeeth = new Set(c.planItems.map(p => p.tooth).filter((n): n is number => !!n))
  const planMats = new Set(c.planItems.flatMap(p => c.types.find(t => t.id === p.typeId)?.mats.map(m => m.item) || []))
  const hasCtx = c.planItems.length > 0
  for (let i = 0; i + 2 < toks.length; i++) {
    const t = toks[i]!
    const n = /^\d$/.test(t) ? Number(t) : NUMV[t]
    if (!n || n > 9) continue
    let ord = ordinalOf(toks[i + 1]), ordEnd = i + 1
    if (!ord && /^[1-8]$/.test(toks[i + 1] || '') && /^(os|es|as)$/.test(toks[i + 2] || '')) { ord = Number(toks[i + 1]); ordEnd = i + 2 }
    if (!ord || ord > 8) continue
    let it: Item | undefined, itEnd = -1
    for (let j = ordEnd + 1; j <= ordEnd + 2 && j < toks.length && toks[j] !== '|'; j++) { it = c.items.find(x => anyKw(toks, j, x.kw)); if (it) { itEnd = j; break } }
    if (!it) continue
    const cands: Cand[] = []
    const q: Cand = { id: 'qty', label: `${n} ${it.unit} (${unitShort(it)})${(it.variants || []).includes(ord) ? ` (${ord}-${toothSuffix(ord)} változat)` : ''}`, score: 1, reasons: ['alap: mennyiség (a mostani működés)'], qty: n }
    cands.push(q)
    const tooth = n * 10 + ord
    const tc: Cand | null = validTooth(tooth) ? { id: 'tooth', label: `${tooth}-${toothSuffix(tooth)} fog`, score: 0.5, reasons: ['alap: fogszám'], tooth } : null
    if (tc) cands.push(tc)
    const decOk = DECIMAL_UNITS.includes(it.unit)
    const dc: Cand | null = decOk ? { id: 'dec', label: `${n},${ord} ${it.unit}`, score: 0.5, reasons: ['alap: tizedes'], qty: n + ord / 10 } : null
    if (dc) cands.push(dc)
    if (hasCtx) {
      if (tc && planTeeth.has(tooth)) { tc.score += 2; tc.reasons.push('+2 előjegyzett fog') }
      if (tc && c.teeth?.includes(tooth)) { tc.score += 0.75; tc.reasons.push('+0,75 a diktálásban már rögzített fog') }
      if (planMats.has(it.id)) { q.score += 1; q.reasons.push('+1 az anyag a csomagban szerepel') }
      if ((it.variants || []).includes(ord)) { q.score += 1; q.reasons.push(`+1 a ${ord}-${toothSuffix(ord)} változat a katalógusban`) }
      const max = it.maxPer ?? null
      if (max !== null && n > max) { q.score -= 2; q.reasons.push(`−2 a szokásos max. (${max} ${it.unit}) fölött`) }
      if (dc && max !== null && dc.qty! <= max) { dc.score += 0.5; dc.reasons.push('+0,5 a szokásos tartományban') }
    }
    cands.sort((a, b) => b.score - a.score)
    const gap = cands.length > 1 ? cands[0]!.score - cands[1]!.score : Infinity
    const clear = !hasCtx || gap >= CLEAR_GAP
    const words = toks.slice(i, itEnd + 1)
    const sig = `${n}|${ord}|${it.id}|${tc && planTeeth.has(tooth) ? 'elojegyzett' : 'nem'}`
    out.push({ key: `amb:${it.id}:${i}`, phrase: words.join(' '), words, item: it.id, n, ord, cands, winner: hasCtx ? cands[0]!.id : 'qty', clear, ctx: hasCtx, sig })
    i = itEnd
  }
  return out
}
/** 7. pont 3.: diktálásonként legfeljebb ennyi kérdés; a többi kétes elem a legvalószínűbb jelölttel, jelölve kerül be */
export const MAX_QUESTIONS = 2
/** a kérdések kiválasztása: csak a nem egyértelmű (és még meg nem válaszolt / meg nem jegyzett) elemek, a legkisebb különbségűek elöl */
export function pickQuestions(hits: AmbHit[], answered: Record<string, string>, remembered: Record<string, string>): { ask: AmbHit[]; marked: AmbHit[] } {
  const open = hits.filter(h => !h.clear && answered[h.key] === undefined && remembered[h.sig] === undefined)
  const gap = (h: AmbHit) => h.cands[0]!.score - (h.cands[1]?.score ?? -99)
  open.sort((a, b) => gap(a) - gap(b))
  return { ask: open.slice(0, MAX_QUESTIONS), marked: open.slice(MAX_QUESTIONS) }
}
/** a ténylegesen érvényes jelölt: a válasz › a megjegyzett választás › a győztes */
export function effectiveChoice(h: AmbHit, answered: Record<string, string>, remembered: Record<string, string>): CandId {
  const a = (answered[h.key] || remembered[h.sig]) as CandId | undefined
  return a && h.cands.some(c => c.id === a) ? a : h.winner
}
/** a választás alkalmazása a szövegre: fogszámnál „három hatos” → „36 os” (a mennyiség és a tizedes a szöveget nem módosítja) */
export function applyAmbText(text: string, h: AmbHit, choice: CandId): string {
  if (choice !== 'tooth') return text
  const c = h.cands.find(x => x.id === 'tooth'); if (!c?.tooth) return text
  const head = h.words.slice(0, h.words.length - 1).filter(w => w !== '|')
  const re = new RegExp(`(?<![a-z0-9])${head.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[\\s-]+')}(?![a-z0-9])`)
  return text.replace(re, `${c.tooth} ${toothSuffix(c.tooth).replace('ö', 'o')}`)
}
/** 7. pont 2.: hangos válasz – „az első / második / harmadik”, a fogszám („harminchatos”, „36”), a mennyiség („három”) */
export function spokenAmbAnswer(said: string, h: AmbHit): CandId | null {
  const toks = tokenize(said).filter(t => t !== '|')
  if (!toks.length || toks.length > 4) return null
  // csak a válasz szavai (különben új diktálás: „fog 36, tömés” nem válasz)
  const answerWord = (t: string) => /^(az?|elso\w*|masodik\w*|harmadik\w*|fog|os|es|as|tized\w*|darab\w*|db|ampull\w*)$/.test(t) || /^\d+$/.test(t) || numVal(t) !== null || !!cardinalTooth(t) || !!ordinalOf(t) || /^(tizen|huszon|harminc|negyven|otven|hatvan|hetven|nyolcvan)/.test(t)
  if (!toks.every(answerWord)) return null
  const ordIdx = toks.map(t => ['elso', 'masodik', 'harmadik'].findIndex(o => t.startsWith(o))).find(k => k >= 0)
  if (ordIdx !== undefined && h.cands[ordIdx]) return h.cands[ordIdx]!.id
  const tc = h.cands.find(c => c.id === 'tooth')
  const ms = findTeeth(toks)
  const toothSaid = ms[0]?.n ?? toks.map(t => cardinalTooth(t)).find(n => !!n) ?? toks.map(t => (/^\d{2}$/.test(t) && validTooth(+t) ? +t : null)).find(n => !!n) ?? null
  if (tc && toothSaid === tc.tooth) return 'tooth'
  if (toks.some(t => t.startsWith('tized'))) return h.cands.some(c => c.id === 'dec') ? 'dec' : null
  const nums = toks.map(t => numVal(t)).filter((v): v is number => v !== null)
  if (nums.length === 1 && nums[0] === h.n && h.cands.some(c => c.id === 'qty')) return 'qty'
  return null
}

/* =====================================================================
 * 5. pont: életszerűségi ellenőrzés
 * ===================================================================== */
export type LifeKind = 'fogszam' | 'kor' | 'felszin' | 'hianyzo' | 'mennyiseg' | /** v2.19b 6. pont 6., 8. pont 2.: következtetett tétel – egy kattintásos megerősítés */ 'megerosites'
export interface LifeNote {
  key: string
  kind: LifeKind
  text: string
  /** egyértelmű javítás (egy koppintással elfogadható) */
  fix?: { label: string; surface?: Surface; qty?: number }
  /** a jelzett anyag – a készletlevonás csak elfogadás után */
  item?: string
  tooth?: number
  /** B-050: fogválasztó kérdés (az érvénytelen fogszámú tétel fog nélkül, jelölve) */
  ask?: 'tooth'
}
export interface LifeCtx {
  text: string
  items: Item[]
  types: TreatmentType[]
  /** a kezelés tételei */
  done: { tooth: number | null; typeId: string }[]
  surfaces: Record<string | number, Surface[] | undefined>
  qty: Record<string, number>
  status: Record<string, string[]>
  age: number | null
  /** tejfog / maradó fog korhatár (a beállítások szerint) */
  ageLimit: number
}
const FRONT_O = ['okklu', 'occlu', 'ragofel']
const BACK_I = ['inciz', 'incis', 'metszoel']
/** a v2.11 első körös szabályai; a mentést nem blokkolják */
export function lifeCheck(c: LifeCtx): LifeNote[] {
  const out: LifeNote[] = []
  const toks = tokenize(c.text)
  // 1) érvénytelen fogszám: „19-es”, „fog 29”, „59-es fog”
  // B-050: szóval mondott fogszámnál is („fog tizenkilenc”, „huszonkilences”)
  const seen = new Set<number>()
  invalidTeeth(toks).forEach(({ n }) => {
    if (seen.has(n)) return
    seen.add(n); out.push({ key: `life:fog:${n}`, kind: 'fogszam', text: `Érvénytelen fogszám: ${n} – ilyen fog nincs (FDI). Ellenőrizd a fogszámot.`, tooth: n })
  })
  // 2) fog és kor: tejfog felnőttnél, maradó fog kisgyereknél (a meglévő kor-szabály: tejfog-korhatár; maradó fog 6 év alatt)
  const teeth = [...new Set(c.done.map(d => d.tooth).filter((n): n is number => !!n))]
  // v2.27b 3. pont 1.: a kimondott „tejfog” szóval mondott tejfog-szám nem kérdés (felnőttnél is lehet megmaradt tejfog)
  const milkSaid = toks.some(t => /^tejfog/.test(t))
  if (c.age !== null) teeth.forEach(n => {
    if (dentitionOf(n) === 'primary' && c.age! >= Math.max(c.ageLimit, 14) && !milkSaid) out.push({ key: `life:kor:${n}`, kind: 'kor', text: `${n}: tejfog-szám ${c.age} éves páciensnél – biztosan tejfog?`, tooth: n })
    else if (dentitionOf(n) === 'permanent' && c.age! < 6) out.push({ key: `life:kor:${n}`, kind: 'kor', text: `${n}: maradó fog ${c.age} éves páciensnél – biztosan maradó fog?`, tooth: n })
  })
  // 3) felszín és fog: „okkluzális” frontfogon → incizális; „incizális” őrlőfogon → okkluzális; „palatinális” alsó fogon → lingvális (a kód ugyanaz, a megnevezés javul)
  const ms = findTeeth(toks)
  toks.forEach((t, i) => {
    // a felszín foga: ugyanabban a mondatrészben a legközelebbi, különben a közvetlenül előtte említett („Fog 11, okkluzális tömés”)
    const same = ms.filter(m => !toks.slice(Math.min(m.end, i), Math.max(m.start, i)).includes('|'))
    const near = same.sort((a, b) => Math.abs(a.start - i) - Math.abs(b.start - i))[0] || ms.filter(m => m.end < i && i - m.end <= 4).pop()
    if (!near) return
    const n = near.n
    if (FRONT_O.some(s => t.startsWith(s)) && isFront(n)) out.push({ key: `life:felszin:${n}:O`, kind: 'felszin', text: `${n}: rágófelszín (okkluzális) frontfogon – javaslat: incizális (metszőél)`, fix: { label: 'Incizális', surface: 'O' }, tooth: n })
    if (BACK_I.some(s => t.startsWith(s)) && !isFront(n)) out.push({ key: `life:felszin:${n}:I`, kind: 'felszin', text: `${n}: incizális felszín őrlőfogon – javaslat: okkluzális (rágófelszín)`, fix: { label: 'Okkluzális', surface: 'O' }, tooth: n })
    if (t.startsWith('palat') && !isUpper(n)) out.push({ key: `life:felszin:${n}:P`, kind: 'felszin', text: `${n}: palatinális felszín alsó fogon – javaslat: lingvális`, fix: { label: 'Lingvális', surface: 'L' }, tooth: n })
    if (t.startsWith('lingv') && isUpper(n)) out.push({ key: `life:felszin:${n}:Li`, kind: 'felszin', text: `${n}: lingvális felszín felső fogon – javaslat: palatinális`, fix: { label: 'Palatinális', surface: 'L' }, tooth: n })
  })
  // 4) hiányzónak / eltávolítottnak jelölt fogon kezelés (az implantátum, a híd és a foghúzás kivétel)
  const ON_MISSING_OK = new Set(['implant', 'hid', 'huzas', 'varras', 'varratszedes', 'rtg', 'lenyomat', 'konzultacio'])
  c.done.forEach(d => {
    // v2.27b (B-159): a díjlista foghúzás-változatai (tejfog, nehéz, sebészi, bölcsességfog és fokozatai) is foghúzás
    if (!d.tooth || ON_MISSING_OK.has(d.typeId) || /^ss0[2-5](?:_\d)?$/.test(d.typeId)) return
    if ((c.status[d.tooth] || []).includes('hianyzik')) out.push({ key: `life:hiany:${d.tooth}:${d.typeId}`, kind: 'hianyzo', text: `${d.tooth}: a fogtérkép szerint hiányzik / eltávolított – ${c.types.find(t => t.id === d.typeId)?.name.toLowerCase() || d.typeId} rajta szokatlan.`, tooth: d.tooth })
  })
  // 5) anyagmennyiség a szokásos tartományon kívül (anyagtörzs: „szokásos max. / kezelés”)
  Object.entries(c.qty).forEach(([id, q]) => {
    const it = c.items.find(i => i.id === id); const max = it?.maxPer
    if (!it || max === null || max === undefined || q <= max) return
    out.push({ key: `life:menny:${id}`, kind: 'mennyiseg', text: `${it.name.split(/[ (,]/)[0]}: ${String(q).replace('.', ',')} ${it.unit} – a szokásos legfeljebb ${max} ${it.unit} / kezelés. A levonás csak elfogadás után.`, fix: { label: `Javítás: ${max}`, qty: max }, item: id })
  })
  const uniq = new Map<string, LifeNote>(); out.forEach(o => { if (!uniq.has(o.key)) uniq.set(o.key, o) })
  return [...uniq.values()]
}
/** a jelzett (el nem fogadott) mennyiségű anyag nem vonódik le: a levonandó sorokból kimarad */
export function holdFlagged<T extends { item: string }>(mats: T[], notes: LifeNote[], accepted: Record<string, string>): { mats: T[]; held: string[] } {
  const held = notes.filter(n => n.kind === 'mennyiseg' && n.item && !accepted[n.key]).map(n => n.item!)
  return { mats: mats.filter(m => !held.includes(m.item)), held }
}
/** 5. pont 3.: a felülbírálások helyi rögzítése (a 6. pont – v2.11b – öntanulásának kapcsolódási pontja) */
export interface LifeOverride { key: string; kind: LifeKind; item?: string; qty?: number; at: string }
export function noteOverride(list: LifeOverride[], n: LifeNote, qty?: number, at = new Date().toISOString()): LifeOverride[] {
  return [...list, { key: n.key, kind: n.kind, item: n.item, qty, at }].slice(-500)
}
/** hányszor bírálta felül az orvos ugyanazt a jelzést (a 6. pont ezt használja majd a tartomány igazítására) */
export const overrideCount = (list: LifeOverride[], key: string) => list.filter(o => o.key === key).length

/** a lefedettségi mérés kulcsa a tartományra vonatkozó tételnél: „14-16:hid” */
export const rangePairKey = (p: ItemPair) => (p.range && p.range.length > 1 ? (p.listed ? `${p.range.join('+')}:${p.typeId}` : `${p.range[0]}-${p.range[p.range.length - 1]}:${p.typeId}`) : p.tooth ? `${p.tooth}:${p.typeId}` : p.typeId)
void norm
