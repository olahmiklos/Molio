// Demó v2.21 – B-107–B-113 és a v2.21 gyűjtő 2. pontja: az AI-válasz szűrése (fogszám, anyag), a híd és a rokon műveletek összevetése,
// a „következő ülés” legkorábbi napja, a rögzített anyagnév. Tiszta függvények – a kliens és a Worker ugyanazt futtatja (új AI-funkció nincs).
import { addDays, norm } from './dates'
import { findRanges, findTeeth, kwMatchAt, numVal, tokenize, tokenizeX, type BareToothCtx, type ItemPair } from './parser'
import { validTooth } from './teeth'
import { kindred, SHADE_TOK, shadeOfTok, compositeShade } from './v220'
import type { Item, TreatmentType } from './types'
import { coveredAi, shortMatName } from './v222'

/* =====================================================================
 * B-107: az AI ugyanazokat a fogakat kapja, mint a szabályalapú értelmező
 * ===================================================================== */
export interface ToothHint { said: string; n: number }
/** a szövegben elhangzott fogak („bal felso 4” → 24), az elhangzás sorrendjében – a Worker-kérésbe */
export function toothHints(text: string, ctx?: BareToothCtx): ToothHint[] {
  const toks = tokenize(text), out: ToothHint[] = []
  findTeeth(toks, { ctx }).forEach(m => { const said = toks.slice(m.start, m.end + 1).join(' '); if (!out.some(h => h.n === m.n && h.said === said)) out.push({ said, n: m.n }) })
  return out.slice(0, 32)
}
/** a szövegből levezethető fogszámok (a tartomány fogaival); ha fog nem hangzott el, a tervezett tételek fogai */
export function allowedTeeth(text: string, planned: (number | null)[] = [], ctx?: BareToothCtx): number[] {
  const toks = tokenize(text), ms = findTeeth(toks, { ctx })
  const out = new Set([...ms.map(m => m.n), ...findRanges(toks, ms).flatMap(r => r.teeth)])
  return out.size ? [...out] : [...new Set(planned.filter((n): n is number => !!n))]
}
/** a le nem vezethető fogszámú AI-tétel kiesik; `dropped`: a kiesett tételek kezeléstípusai (miattuk a szabály tétele sem „hiányzó”) */
export function screenAiTeeth<T extends { tooth: number | null; typeId: string }>(items: T[], allowed: number[]): { items: T[]; dropped: string[] } {
  const ok = new Set(allowed), dropped = new Set<string>()
  const keep = items.filter(i => { if (i.tooth === null || i.tooth === undefined || ok.has(Number(i.tooth))) return true; dropped.add(i.typeId); return false })
  return { items: keep, dropped: [...dropped] }
}
/** a kliensről kapott fog-lista ellenőrzése a Workerben (csak érvényes FDI-szám, rövid, írásjel nélküli szöveg) */
export function cleanHints(raw: unknown): ToothHint[] {
  return (Array.isArray(raw) ? raw : []).slice(0, 32).map((h: { said?: unknown; n?: unknown }) => ({ said: String(h?.said || '').replace(/[^a-z0-9 ]+/g, ' ').trim().slice(0, 60), n: Number(h?.n) })).filter(h => h.said && validTooth(h.n))
}

/* =====================================================================
 * B-109: az AI csak kimondott anyagot és mennyiséget adhat
 * ===================================================================== */
type MatLike = Pick<Item, 'id' | 'name'> & { kw?: string[] }
/** ami után a szám nem anyagmennyiség: csatorna, gyökér, hossz, idő, százalék, méret */
const NOT_QTY = /^(?:os|es|as|csatorn|gyoker|csucs|mm|milli|cm|perc|masodperc|ora|nap|het|honap|ev|fog|felszin|alkal|ules|szazalek|fokozat|konic|meret|helyen|oldal)/
/** az AI által adott anyag csak akkor marad, ha a neve elhangzott, és a mennyisége az anyaggal egy mondatrészben kimondott szám (szám nélkül 1) */
export function saidMaterials<M extends { item: string; qty: number }>(mats: M[], text: string, items: MatLike[]): M[] {
  const { toks } = tokenizeX(text), tooth = new Set<number>()
  findTeeth(toks).forEach(m => { for (let k = m.start; k <= m.end; k++) tooth.add(k) })
  const shades = new Set(toks.filter(t => SHADE_TOK.test(t)).map(shadeOfTok))
  return mats.filter(m => {
    const it = items.find(i => i.id === m.item); if (!it) return false
    const kws = it.kw?.length ? it.kw : [(norm(it.name).split(/[^a-z0-9]+/)[0] || '') + '*']
    const sh = compositeShade({ name: it.name, kw: kws })
    if (sh && shades.size && !shades.has(sh)) return false
    const nums: number[] = [], seen = new Set<number>()
    let said = false
    toks.forEach((_t, i) => {
      if (tooth.has(i) || !kws.some(k => kwMatchAt(toks, i, k) > 0)) return
      said = true
      let a = i, b = i
      while (a > 0 && toks[a - 1] !== '|') a--
      while (b < toks.length - 1 && toks[b + 1] !== '|') b++
      for (let k = a; k <= b; k++) { const n = numVal(toks[k]); if (n === null || tooth.has(k) || seen.has(k) || NOT_QTY.test(toks[k + 1] || '')) continue; seen.add(k); nums.push(n) }
    })
    if (!said) return false
    return nums.length ? nums.includes(m.qty) || nums.reduce((x, y) => x + y, 0) === m.qty : m.qty === 1
  })
}

/* =====================================================================
 * B-108: a szabály és az AI tételeinek összevetése – a híd egy tétel, a rokon művelet egy kérdés
 * ===================================================================== */
export interface AiPair { tooth: number | null; typeId: string }
type Rule = AiPair & { origin?: string }
export interface AiDiff<A, R> { swap: { rule: R; ai: A }[]; aiOnly: A[]; ruleOnly: R[] }
/**
 * swap: ugyanazon a fogon / hídon rokon művelet (egy kérdés, két választás); aiOnly / ruleOnly: csak az egyik értelmezés szerint szerepel.
 * v2.22 (B-117): a szó szerint elhangzott szabály-tétel (`said`) az AI hiánya miatt nem kérdés; a kimondott tételekben benne lévő AI-tétel sem.
 * Ha a rokon művelet mindkét tagja elhangzott (híd és fogelőkészítés), nincs kérdés; a kiesett (B-107) AI-tétel párja nem „hiányzó”.
 */
export function aiDiff<A extends AiPair, R extends Rule>(ai0: A[], rule: R[], types: TreatmentType[], done: ItemPair[], dropped: string[] = [], said?: { text: string; literal: (r: R) => boolean }): AiDiff<A, R> {
  const byId = (id: string) => types.find(t => t.id === id)
  const spans = done.filter(p => (p.range?.length || 0) > 1).map(p => p.range!)
  const prosth = (id: string) => byId(id)?.statusAfter === 'korona'
  /** azonos fog, illetve koronánál / hídnál ugyanannak a hídnak a tagja */
  const same = (a: AiPair, b: AiPair) => a.tooth === b.tooth || (a.tooth !== null && b.tooth !== null && prosth(a.typeId) && prosth(b.typeId) && spans.some(r => r.includes(a.tooth!) && r.includes(b.tooth!)))
  const eq = (a: AiPair, b: AiPair) => a.typeId === b.typeId && same(a, b)
  const kin = (a: AiPair, b: AiPair) => same(a, b) && kindred(byId(a.typeId), byId(b.typeId))
  // a híd tagjaira külön visszaadott AI-tétel egy tétel; a fog nélküli AI-tétel, ha a szabály a fogat is tudja, nem eltérés
  const noTooth = (i: A) => i.tooth === null && !!byId(i.typeId)?.toothBound && rule.some(r => r.typeId === i.typeId && r.tooth !== null)
  const lost = new Set([...dropped, ...ai0.filter(noTooth).map(i => i.typeId)])
  const found = ai0.filter(i => !noTooth(i)).filter((i, k, l) => l.findIndex(j => eq(i, j)) === k)
  const aiSpan = ai0.some(i => byId(i.typeId)?.span)
  const ai = said ? found.filter(i => rule.some(r => eq(i, r)) || !coveredAi(i, { ...said, types, rule, same: (a, b) => a.tooth === b.tooth || spans.some(r => r.includes(a.tooth!) && r.includes(b.tooth!)), aiSpan })) : found
  const out: AiDiff<A, R> = { swap: [], aiOnly: [], ruleOnly: [] }
  const used = new Set<R>()
  ai.filter(i => !rule.some(r => eq(i, r))).forEach(i => {
    const r = rule.find(v => v.origin !== 'planned' && !used.has(v) && !ai.some(j => eq(j, v)) && kin(v, i))
    if (r) { used.add(r); out.swap.push({ rule: r, ai: i }) } else out.aiOnly.push(i)
  })
  if (ai.length) rule.forEach(r => {
    if (r.origin === 'planned' || used.has(r) || said?.literal(r) || ai.some(i => eq(i, r))) return
    if ([...lost].some(id => id === r.typeId || kindred(byId(id), byId(r.typeId)))) return
    if (ai.some(i => kin(i, r) && rule.some(v => eq(i, v)))) return
    out.ruleOnly.push(r)
  })
  return out
}
/** a két választás rövid neve; ha a rövid név azonos („Gyökérkezelés”), a megkülönböztető résszel */
export function pairLabels(a: string, b: string): [string, string] {
  const plain = (n: string) => n.replace(/\s*\([^)]*\)/g, '').trim(), short = (n: string) => plain(n.split(',')[0]!)
  if (short(a) !== short(b)) return [short(a), short(b)]
  return plain(a) !== plain(b) ? [plain(a), plain(b)] : [a, b]
}

/* =====================================================================
 * B-111: a fogak saját fogszíne, ha egy mondatban több szín hangzott el
 * ===================================================================== */
/** „15 tömés A2, 25 tömés A3” → a szín az előtte említett fogaké („A2-es a 15-ös, A3-as a 25-ös” esetén az utána említetteké); egy színnél üres */
export function toothShades(text: string, ctx?: BareToothCtx): Record<number, string> {
  const out: Record<number, string> = {}
  for (const s of text.split(/(?<=[.!?;])\s+|\n+/)) {
    const toks = tokenize(s), ms = findTeeth(toks, { ctx })
    const sh = toks.map((t, i) => ({ i, v: shadeOfTok(t) })).filter((x): x is { i: number; v: string } => !!x.v)
    if (new Set(sh.map(x => x.v)).size < 2 || !ms.length) continue
    const first = sh[0]!.i < ms[0]!.start
    sh.forEach((x, k) => {
      const lo = first ? x.i : sh[k - 1]?.i ?? -1, hi = first ? sh[k + 1]?.i ?? toks.length : x.i
      ms.filter(m => m.start > lo && m.start < hi).forEach(m => { out[m.n] = x.v })
    })
  }
  return out
}

/* =====================================================================
 * B-112: a „következő ülés” teendője nem aznapi
 * ===================================================================== */
const HANDOVER = /atad|rogzit|cementez|ragaszt|felhelyez|felrak/
/** a következő teendő legkorábbi napja: korona / híd átadása, rögzítése +7 nap, más teendő másnap (a kimondott időt a hívó nem írja felül) */
export function nextStepFrom(type: Pick<TreatmentType, 'id' | 'code' | 'statusAfter'> | undefined, text: string, day: string): string {
  const code = (type?.code || '').split('_')[0]!
  const fixed = code === 'KO05' || code === 'IM11'
  const handed = type?.statusAfter === 'korona' && norm(text).split(/[.!?;\n]+/).some(s => /kovetkezo alkalom/.test(s) && HANDOVER.test(s))
  return addDays(day, fixed || handed ? 7 : 1)
}

/* =====================================================================
 * B-113: az anyag neve a felvett alakban (a záró összesítőben)
 * ===================================================================== */
/** a diktálásból felvett anyag teljes neve, a törzsadaté a rövid név (v2.22, B-118: „Sebészi varróanyag”) – az eredeti kis- és nagybetűkkel („PRF”, „Kompozit”) */
export const recordedMat = (name: string, heard = false) => (heard ? name.split(/\s*[,(]/)[0]!.trim() : shortMatName(name)) || name
