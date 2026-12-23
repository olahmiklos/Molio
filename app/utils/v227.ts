// Demó v2.27a – gyűjtő v2.27: B-156 (szerkesztés után az összefoglaló frissül), B-157 (fogstátusz-javaslat a mentett tételekből),
// 2. pont (biztonsági háló: ami elhangzott, de semmi nem lett belőle, a kérdésblokk „Nem értettem” sorai közé kerül). Tiszta függvények.
import type { TreatmentRecord, VisitItem } from './types'

/* ---------- B-156: lezárt kezelés szerkesztése után a tényrész és az AI-összefoglaló frissül ---------- */
/** a tételek és az anyagok lenyomata (sorrendfüggetlen) – ha a szerkesztésben ez változik, az összefoglaló elavult */
export function recordContentSig(r: Pick<TreatmentRecord, 'items' | 'materials'>): string {
  const it = (r.items || []).filter(i => i.state === 'done').map(i => `${i.tooth ?? '-'}:${i.typeId}:${[...(i.surfaces || [])].sort().join('')}`).sort()
  const ma = (r.materials || []).filter(m => m.qty > 0).map(m => `${m.item}=${m.qty}`).sort()
  return it.join(',') + '|' + ma.join(',')
}
/** B-156: a szerkesztés mentésekor – ha a tételek vagy az anyagok változtak – a tényrész azonnal a mostani sorokból,
 * a mentett AI-összefoglaló elavult (proRegen: 'run' → a karton nem mutatja, újragenerálódik), a frissítés a jóváhagyási naplóba kerül.
 * Ha az orvos a szerkesztésben maga írta át a szakmai szöveget (proKept), az az ő jóváhagyott szövege: nem generálódik újra. Visszaadja, kell-e újragenerálás. */
export function summaryAfterEdit(r: TreatmentRecord, o: { changed: boolean; text: string; by: string; at: string; proKept: boolean }): boolean {
  if (!o.changed) return false
  const prev = r.summary?.text || ''
  if (!r.summary) { if (!o.text) return false; r.summary = { text: o.text, aiLines: 0, layDev: false } } else r.summary.text = o.text
  const later = { by: o.by, at: o.at, ai: '', prev, final: o.text }
  r.summary.approval = r.summary.approval ? { ...r.summary.approval, later: [...(r.summary.approval.later || []), later] } : { by: o.by, at: o.at, items: [], later: [later] }
  if (!r.summary.pro || o.proKept) return false
  r.summary.proRegen = 'run'
  return true
}

/* ---------- B-157: a fogstátusz-frissítési javaslat csak a mentett tételekből ---------- */
/** fogonként a mentett (elvégzett) tétel kezeléstípusának „utána” állapota; a hídtag (pontic) kimarad */
export function statusOfferOf(items: Pick<VisitItem, 'tooth' | 'typeId' | 'state'>[], types: { id: string; statusAfter?: string; variantOf?: string }[], pontics: Set<number> = new Set()): Record<string, string[]> {
  const out: Record<string, string[]> = {}
  items.filter(i => i.state === 'done' && i.tooth && !pontics.has(i.tooth)).forEach(i => {
    const t = types.find(v => v.id === i.typeId)
    const st = t?.statusAfter || (t?.variantOf ? types.find(v => v.id === t.variantOf)?.statusAfter : undefined)
    if (st) out[i.tooth!] = [...new Set([...(out[i.tooth!] || []), st])]
  })
  return out
}

/* ---------- 2. pont: biztonsági háló – ami elhangzott, de semmi nem lett belőle ---------- */
const nrm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
/** a javító „nem” („nem, bocs”, „ja nem”) – az előtte elhangzott, felülírt rész nem jelez */
export const CORR_RE = /^(?:(?:(?:ja|jaj|de|o+|bocs(?:anat)?)\s+)*nem(?:\s+(?:bocs(?:anat)?|bocsi))?|bocs(?:anat|i)?|pardon|helyesbitek|javitom)$/
/** tagadott tétel („nem húztuk ki”, „nem tömtük”) – a „nem” után ige / igekötő, nem javítás */
export const NEG_RE = /(?<![a-z])nem\s+(?!bocs)[a-z]/
/** paro-mérés mondata (tasak, szondázás, „bukkális: 3 2 3”, „16: három kettő három”) – a fogszáma a méréshez tartozik */
const NUMW = '(?:\\d+|egy|ketto|ket|harom|negy|ot|hat|het|nyolc|kilenc|tiz)'
export const PERIO_RE = new RegExp(`tasak|szondaz|recesszi|(?:bukkal|lingual|palatinal|vestibular)\\w*\\s*:|:\\s*${NUMW}(?:[\\s,]+${NUMW}){2}`)
/** a gyökércsatorna-méret, csúcsig tágítás, mm – a szám nem fogszám */
const SIZE_RE = /meret|csucsig|\biso\b|millimet/
export interface NetSent { text: string; kind: string; to: string }
export interface NetLine { teeth: number[]; kind: 'fog' | 'anyag'; text: string }
/** a „Nem értettem” sor szövege (a mérce a fog-előtagból ismeri fel) */
export const netLineText = (l: NetLine) => (l.kind === 'fog' ? `${l.teeth.join(', ')}. fog: „${l.text}”` : `Anyag tétel nélkül: „${l.text}”`)
/** a szöveg (mondat; hosszú, írásjel nélküli mondatnál a tagmondat) */
const shown = (sent: string, clause: string) => (sent.split(/\s+/).length <= 24 ? sent : clause)
/**
 * 1.: a fogszám, amelyből nem lett se tétel, se állapot, se javaslat, se paro-mérés, se fogszín (covered) – mondatonként egy sor a kimondott szöveggel és a foggal.
 * 2.: anyag kezelés nélkül (mats) – ha a diktálásban nincs tétel, amelyhez tartozhat (noItem); kapcsolóval kihagyható.
 * 3.: nem jelez a státusz-felsorolás (státusz mondat), a tagadott tétel, a javító „nem” előtti (felülírt) rész és a paro-szakasz (nem kezelési mondat).
 */
export function safetyNet(sents: NetSent[], o: { teethOf: (c: string) => number[]; matsOf: (c: string) => string[]; covered: (n: number) => boolean; noItem: boolean; mats: boolean; /** a mondatból fog nélküli tétel lett (érzéstelenítés, fogkő) – a fogszám annak helye */ placeOnly?: (sent: string) => boolean }): NetLine[] {
  const cl = sents.map(s => s.text.split(/,(?!\d)|\s+-\s+|\.{2,}|…/).map(c => c.trim()).filter(Boolean))
  const over = new Set<string>()
  cl.forEach((cs, si) => cs.forEach((c, ci) => {
    if (!CORR_RE.test(nrm(c).replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim())) return
    for (let k = 0; k < ci; k++) over.add(`${si}:${k}`)
    if (cs.slice(0, ci).every(x => !o.teethOf(x).length) && si > 0) cl[si - 1]!.forEach((_, k) => over.add(`${si - 1}:${k}`))
  }))
  const out: NetLine[] = [], seen = new Set<number>()
  sents.forEach((s, si) => {
    if (s.to !== 'treat' || /^(?:status|statusIn|perio|perioAmb|perioIn|perioOut)$/.test(s.kind) || PERIO_RE.test(nrm(s.text))) return
    const place = !!o.placeOnly?.(s.text)
    const teeth: number[] = []
    let matClause = ''
    cl[si]!.forEach((c, ci) => {
      if (over.has(`${si}:${ci}`) || NEG_RE.test(nrm(c))) return
      if (!place && !SIZE_RE.test(nrm(c))) o.teethOf(c).forEach(n => { if (!o.covered(n) && !seen.has(n) && !teeth.includes(n)) teeth.push(n) })
      if (o.mats && o.noItem && !matClause && o.matsOf(c).length) matClause = c
    })
    if (teeth.length) { teeth.forEach(n => seen.add(n)); out.push({ teeth, kind: 'fog', text: shown(s.text, cl[si]!.find(c => o.teethOf(c).some(n => teeth.includes(n))) || s.text) }) }
    else if (matClause) out.push({ teeth: [], kind: 'anyag', text: shown(s.text, matClause) })
  })
  return out
}
