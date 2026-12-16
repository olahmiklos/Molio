// Demó v2.14 (2/2) – gyűjtő v2.14 3., 4., 6., 7. és 8. pont. Tiszta, tesztelhető függvények:
// – 3. pont (B-071): a felszín hivatalos alakja a tételből („meziális-okkluzális (MO)”); a szakmai összefoglaló felszín-kifejezéseinek
//   összevetése a tételekkel; ismeretlen / elírt felszín-szakkifejezés („meio-okkluzális”) jelzése és cseréje a tételből vett helyes alakra;
// – 7. pont (B-075): a szakmai összefoglaló bemenetének lenyomata (csak a diktálás és a tételek – a megfogalmazott mondatok nem),
//   a jóváhagyási napló egyértelmű egységei („x AI-mondat, y AI-javaslat sor”);
// – 8. pont: a vizit fajtája (Kezelés / Státuszfelvétel / Paro-státusz) – kiinduló nézet a tervezett kezelésből, a ténylegesen rögzített
//   tartalomból adódó fajta, eltérés a tervezettől.
// Ez a fájl nem importálja a v213c-t (az importálja ezt).
import { norm } from './dates'
import { isFront, isUpper, SURFACE_ORDER, toothLabel } from './teeth'
import type { Surface } from './types'

/* =====================================================================
 * 3. pont: felszín – hivatalos alak, felismerés a szövegben, elírás jelzése és cseréje
 * ===================================================================== */
/** a felszín hivatalos neve (a frontfogon a rágófelszín helyett metszőél, a nyelvi oldal az állcsont szerint) */
export function surfaceWord(n: number, s: Surface): string {
  if (s === 'M') return 'meziális'
  if (s === 'O') return isFront(n) ? 'incizális' : 'okkluzális'
  if (s === 'D') return 'disztális'
  if (s === 'V') return 'vesztibuláris'
  return isUpper(n) ? 'palatinális' : 'lingvális'
}
const code = (n: number, s: Surface) => (s === 'O' && isFront(n) ? 'I' : s)
/** „meziális-okkluzális (MO)” – a tétel felszíne hivatalos alakban, a szokásos sorrendben */
export function surfaceOfficial(n: number, list: readonly Surface[] | undefined): string {
  const l = SURFACE_ORDER.filter(s => list?.includes(s))
  if (!l.length) return ''
  return `${l.map(s => surfaceWord(n, s)).join('-')} (${l.map(s => code(n, s)).join('')})`
}
/** a szakmai összefoglaló bemenetének tény-sorai: fogonként a felszín hivatalos alakja (az AI ezt használja) */
export function surfaceFacts(surf: Record<number, readonly Surface[]> | undefined): string[] {
  return Object.entries(surf || {}).filter(([, l]) => l?.length).map(([n, l]) => `Felszín (hivatalos alak): ${toothLabel(Number(n))} – ${surfaceOfficial(Number(n), l)}`)
}

/** az ismert felszín-szavak (ékezet nélkül) → felszín; teljes alakok és összetételi előtagok */
const FULL: Record<string, Surface> = {
  mezialis: 'M', okkluzalis: 'O', incizalis: 'O', disztalis: 'D', distalis: 'D',
  vesztibularis: 'V', bukkalis: 'V', labialis: 'V', oralis: 'L', lingualis: 'L', lingvalis: 'L', palatinalis: 'L', palatalis: 'L',
}
const PREFIX: Record<string, Surface> = {
  mezio: 'M', okkluzo: 'O', inciso: 'O', incizo: 'O', diszto: 'D', disto: 'D', vesztibulo: 'V', bukko: 'V', labio: 'V', oro: 'L', linguo: 'L', lingvo: 'L', palatino: 'L',
}
/** ismert, nem felszínt jelentő „-ális” szakszavak – nem jeleznek */
const OTHER_OK = new Set(['apikalis', 'periapikalis', 'cervikalis', 'approximalis', 'intraoralis', 'extraoralis', 'mandibularis', 'maxillaris', 'pulpalis', 'gingivalis', 'parodontalis', 'radialis', 'normalis', 'lokalis', 'totalis', 'vitalis', 'specialis', 'optimalis', 'minimalis', 'maximalis', 'szocialis', 'egyedi'])
/** Levenshtein-távolság (rövid szavakra) */
export function editDist(a: string, b: string): number {
  const m = a.length, n = b.length
  if (!m) return n
  if (!n) return m
  let prev = Array.from({ length: n + 1 }, (_, j) => j)
  for (let i = 1; i <= m; i++) {
    const cur = [i]
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1))
    prev = cur
  }
  return prev[n]!
}
/** a szórész (ékezet nélkül) felszíne: pontos egyezés, vagy elírás (közeli ismert alak) */
function partOf(p: string, inCompound: boolean): { s: Surface; exact: boolean; want: string } | null {
  const w = p.replace(/(an|en)$/, '') // „okkluzálisan”
  if (FULL[w]) return { s: FULL[w], exact: true, want: w }
  if (inCompound && PREFIX[w]) return { s: PREFIX[w], exact: true, want: w }
  if (OTHER_OK.has(w)) return null
  let best: { s: Surface; d: number; want: string } | null = null
  const consider = (dict: Record<string, Surface>, max: number) => Object.entries(dict).forEach(([k, s]) => {
    const d = editDist(w, k)
    if (d <= max && (!best || d < best.d)) best = { s, d, want: k }
  })
  // önálló szónál csak az „-ális / -áris” végű, egy betűnyi elírás számít (a köznyelvi szavak ne jelezzenek); összetételben az előtag is
  if (/(alis|aris)$/.test(w) && w.length >= 6) consider(FULL, inCompound ? 2 : 1)
  // betűcsere / -kettőzés („disztállis”, „meziálsi”): azonos kezdetű (3 betű) ismert alakhoz legfeljebb 2 eltérés
  if (w.length >= 6) Object.entries(FULL).forEach(([k, s]) => {
    const d = editDist(w, k)
    if (k.slice(0, 3) === w.slice(0, 3) && d <= 2 && (!best || d < (best as { d: number }).d)) best = { s, d, want: k }
  })
  if (inCompound && w.length >= 3) consider(PREFIX, 2)
  const b = best as { s: Surface; d: number; want: string } | null
  return b ? { s: b.s, exact: false, want: b.want } : null
}
export interface SurfaceTerm {
  /** a szövegben talált alak (eredeti írásmóddal) */
  raw: string
  /** a felismert felszínek (elírásnál a legközelebbi ismert alak szerint) */
  surfaces: Surface[]
  /** ismeretlen / elírt rész van-e benne */
  bad: boolean
  start: number
  end: number
}
/** a szöveg felszín-kifejezései (önálló szó vagy kötőjeles összetétel); az elírt / ismeretlen alak „bad” */
export function surfaceTerms(text: string): SurfaceTerm[] {
  const t = String(text || '').normalize('NFC')
  const out: SurfaceTerm[] = []
  const re = /[\p{L}]+(?:[-–][\p{L}]+)*/gu
  for (const m of t.matchAll(re)) {
    const raw = m[0], parts = norm(raw).split(/[-–]/).filter(Boolean)
    const compound = parts.length > 1
    const info = parts.map(p => partOf(p, compound))
    if (!info.some(Boolean)) continue
    // összetételben legalább egy pontos (ismert) rész kell, különben nem felszín-kifejezés (pl. „meg-meg”)
    if (compound && !info.some(i => i?.exact)) continue
    const bad = info.some(i => !i || !i.exact)
    const surfaces = SURFACE_ORDER.filter(s => info.some(i => i?.s === s))
    out.push({ raw, surfaces, bad, start: m.index!, end: m.index! + raw.length })
  }
  return out
}
/** a szövegben zárójelben / önállóan álló felszínkód („(MO)”, „36 MO”) – a frontfog I-je O-nak számít */
export function surfaceCodes(text: string): Surface[] {
  const set = new Set<Surface>()
  for (const m of String(text || '').matchAll(/(?:\(|\b\d{2}\s)([MODVLIB]{1,5})(?:\)|\b)/g)) {
    for (const c of m[1]!) set.add(c === 'I' ? 'O' : c === 'B' ? 'V' : (c as Surface))
  }
  return SURFACE_ORDER.filter(s => set.has(s))
}
export interface SurfaceCheck { flags: string[]; bad: string[]; extra: Surface[]; missing: number[] }
/**
 * A szakmai összefoglaló felszín-kifejezéseinek összevetése a tételekkel: ismeretlen / elírt alak („meio-okkluzális”) → jelzés;
 * a tételekben nem szereplő felszín → jelzés; a tétel felszíne nem szerepel a szövegben → jelzés.
 */
export function checkSurfaces(text: string, surf: Record<number, readonly Surface[]> | undefined): SurfaceCheck {
  const terms = surfaceTerms(text)
  const all = new Set<Surface>(Object.values(surf || {}).flat())
  const named = new Set<Surface>([...terms.flatMap(t => t.surfaces), ...surfaceCodes(text)])
  const bad = terms.filter(t => t.bad).map(t => t.raw)
  const official = (s: Surface[]) => { const e = Object.entries(surf || {}).find(([, l]) => SURFACE_ORDER.filter(x => l.includes(x)).join('') === s.join('')); return e ? surfaceOfficial(Number(e[0]), e[1]) : '' }
  const extra = all.size ? SURFACE_ORDER.filter(s => named.has(s) && !all.has(s)) : []
  const missing = Object.entries(surf || {}).filter(([, l]) => l.length && !l.every(s => named.has(s))).map(([n]) => Number(n))
  const flags = [
    ...terms.filter(t => t.bad).map(t => { const o = official(t.surfaces); return `ismeretlen / elírt szakkifejezés: „${t.raw}”${o ? ` (a tétel szerint: ${o})` : ''}` }),
    ...(extra.length ? [`a tételekben nem szereplő felszín: ${extra.join('')}`] : []),
    ...missing.map(n => `a tétel felszíne nem szerepel: ${n} ${surfaceOfficial(n, surf![n])}`),
  ]
  return { flags, bad, extra, missing }
}
/**
 * Az elírt / ismeretlen felszín-kifejezés cseréje a tételből vett hivatalos alakra (ha egyértelmű, melyik tételé):
 * a felismert felszínekkel egyező tétel, vagy ha csak egy tételnek van felszíne, az. Az utána álló azonos kód („(MO)”) nem ismétlődik.
 */
export function fixSurfaceTerms(text: string, surf: Record<number, readonly Surface[]> | undefined): { text: string; fixes: { from: string; to: string }[] } {
  const ent = Object.entries(surf || {}).filter(([, l]) => l?.length)
  if (!ent.length) return { text, fixes: [] }
  let t = String(text || '')
  const fixes: { from: string; to: string }[] = []
  const terms = surfaceTerms(t).filter(x => x.bad).reverse()
  for (const term of terms) {
    const key = term.surfaces.join('')
    const hit = ent.find(([, l]) => SURFACE_ORDER.filter(x => l.includes(x)).join('') === key) || (ent.length === 1 ? ent[0] : undefined)
    if (!hit) continue
    const n = Number(hit[0]), to = surfaceOfficial(n, hit[1])
    const codeStr = to.slice(to.indexOf('('))
    const after = t.slice(term.end)
    const dup = after.match(/^\s*\(([A-Z]{1,5})\)/)
    const end = dup && `(${dup[1]})` === codeStr ? term.end + dup[0].length : term.end
    t = t.slice(0, term.start) + to + t.slice(end)
    fixes.unshift({ from: term.raw, to })
  }
  return { text: t, fixes }
}

/* =====================================================================
 * 7. pont: a bemenet lenyomata és a jóváhagyási napló egységei
 * ===================================================================== */
/**
 * A szakmai összefoglaló bemenetének lenyomata: csak a diktálás és a tételek (fog, kezelés, felszín) és a felhasznált anyagok.
 * A tételes összefoglaló megfogalmazott mondatai (AI-mondatok, eltérés-mondatok) nem részei – azok elkészülte nem indít újragenerálást.
 */
export function proSignature(o: { dictated: string; items: { tooth: number | null; typeId: string; surfaces?: readonly string[] }[]; mats?: { item: string; qty: number }[] }): string {
  const items = o.items.map(i => `${i.tooth ?? 0}:${i.typeId}:${[...(i.surfaces || [])].sort().join('')}`).sort()
  const mats = (o.mats || []).filter(m => m.qty > 0).map(m => `${m.item}=${m.qty}`).sort()
  return JSON.stringify({ d: String(o.dictated || '').replace(/\s+/g, ' ').trim(), i: items, m: mats })
}
/** a mondatok (a ✦ jelölés mondatonként) */
const sents = (t: string) => String(t || '').split(/(?<=[.!?])\s+/).map(s => s.trim()).filter(Boolean)
const skey = (s: string) => norm(s).replace(/\s+/g, ' ').trim()
/** a jóváhagyási napló darabszámai egyértelmű egységekkel: a szakmai összefoglaló AI-mondatai és a tételes összefoglaló AI-javaslat sorai */
export function approvalCounts(items: { kind: 'pro' | 'line'; ai: string; final: string | null; edited: boolean }[]): { sent: number; sentEdited: number; lines: number; linesEdited: number } {
  let sent = 0, sentEdited = 0, lines = 0, linesEdited = 0
  items.forEach(i => {
    if (i.kind === 'pro') {
      const fin = new Set(sents(i.final || '').map(skey))
      const ai = sents(i.ai)
      sent += ai.length
      sentEdited += ai.filter(s => !fin.has(skey(s))).length
    } else { lines++; if (i.edited) linesEdited++ }
  })
  return { sent, sentEdited, lines, linesEdited }
}
export function approvalUnits(items: Parameters<typeof approvalCounts>[0]): string {
  const c = approvalCounts(items)
  const parts: string[] = []
  if (c.sent) parts.push(`${c.sent} AI-mondat${c.sentEdited ? ` (ebből ${c.sentEdited} átírva / törölve)` : ''}`)
  if (c.lines) parts.push(`${c.lines} AI-javaslat sor${c.linesEdited ? ` (ebből ${c.linesEdited} átírva / törölve)` : ''}`)
  if (!parts.length) return 'nincs AI-szöveg'
  return parts.join(', ') + (c.sentEdited || c.linesEdited ? '' : ', változtatás nélkül')
}

/* =====================================================================
 * 8. pont: a vizit fajtája – kiinduló nézet a tervezett kezelésből, a rögzített tartalomból adódó fajta
 * ===================================================================== */
export type VisitKind = 'status' | 'perio' | 'treat'
export const VISIT_KINDS: VisitKind[] = ['status', 'perio', 'treat']
export const VISIT_LABEL: Record<VisitKind, string> = { status: 'Státuszfelvétel', perio: 'Paro-státusz', treat: 'Kezelés' }
/** a kezeléstípus vizit-fajtája: a „Státuszfelvétel” és a „Parodontális státusz” típus (azonosító vagy név szerint), a többi kezelés */
export function typeVisitKind(t: { id: string; name?: string } | undefined | null): VisitKind {
  if (!t) return 'treat'
  const n = norm(`${t.id} ${t.name || ''}`)
  if (/paro|parodont|tasakmer/.test(n) && /statusz|felmer|mer/.test(n)) return 'perio'
  if (/statuszfelvetel|statusz felvetel|fogazati statusz/.test(n)) return 'status'
  return 'treat'
}
/**
 * A Kezelés képernyő kiinduló nézete a tervezett kezelésből (időpont tételei, Egyeztetendő kezelés, kezelési terv következő tétele):
 * a tervezett sorrendben első tétel nézete (vegyes időpontnál jellemzően a státuszfelvétel); Paro-státusz csak bekapcsolt funkcióval,
 * különben kezelési nézet. Nincs tervezett tétel (váratlan / sürgős páciens) → kezelési nézet. Csak kiindulás: a diktálás felülírja.
 */
export function startView(planTypeIds: readonly string[], types: { id: string; name?: string }[], perioOn: boolean): VisitKind {
  const first = planTypeIds[0]
  if (!first) return 'treat'
  const k = typeVisitKind(types.find(t => t.id === first))
  if (k === 'perio' && !perioOn) return 'treat'
  return k
}
/** a ténylegesen rögzített tartalomból adódó vizit-fajta (sorrend: státusz, paro, kezelés); üres tartalomnál „Kezelés” */
export function visitKinds(rec: { status: boolean; perio: boolean; treat: boolean }): VisitKind[] {
  const out = VISIT_KINDS.filter(k => rec[k])
  return out.length ? out : ['treat']
}
/** „Ez a vizit: Státuszfelvétel + Kezelés” */
export const visitLine = (kinds: readonly VisitKind[]) => `Ez a vizit: ${(kinds.length ? kinds : ['treat' as VisitKind]).map(k => VISIT_LABEL[k]).join(' + ')}`
/** a karton bejegyzésének fajtája rövid alakban („Státuszfelvétel + Kezelés”) */
export const visitLabel = (kinds: readonly VisitKind[] | undefined) => (kinds?.length ? kinds.map(k => VISIT_LABEL[k]).join(' + ') : '')
/** a tervezett és a rögzített fajta eltérése: ami tervezett volt, de nem rögzült, és ami rögzült, de nem volt tervezett */
export function visitMismatch(planned: readonly VisitKind[], recorded: readonly VisitKind[]): { notDone: VisitKind[]; unplanned: VisitKind[]; text: string } | null {
  if (!planned.length) return null
  const p = new Set(planned), r = new Set(recorded)
  const notDone = VISIT_KINDS.filter(k => p.has(k) && !r.has(k))
  const unplanned = VISIT_KINDS.filter(k => r.has(k) && !p.has(k))
  if (!notDone.length && !unplanned.length) return null
  const bits = [
    ...(unplanned.length ? [`nem tervezett: ${unplanned.map(k => VISIT_LABEL[k]).join(' + ')}`] : []),
    ...(notDone.length ? [`a tervezett ${notDone.map(k => VISIT_LABEL[k]).join(' + ')} nem rögzült – megerősítésig nem elvégzett`] : []),
  ]
  return { notDone, unplanned, text: `eltér a tervezettől (${planned.map(k => VISIT_LABEL[k]).join(' + ')}): ${bits.join('; ')}` }
}
/** a jelvény a nézet / a rögzítés fajtájáról („Kezelés” is – a v2.12c jelvénye csak státusznál és paronál látszott) */
export const viewBadge = (k: VisitKind) => (k === 'status' ? '🦷 Státusz' : k === 'perio' ? 'Paro' : 'Kezelés')
/**
 * A nézet a diktálás után (mondatonkénti felismerés, v2.12c 11. pont értelmezője): a felvétel végén aktív paro-mód → Paro;
 * különben az utolsó felismert (kezelés / státusz / paro) mondat fajtája; a „paro kész” után Kezelés. Felismerhető mondat nélkül a nézet marad.
 */
export function viewAfter(segs: readonly { kind: string }[], endPerio: boolean, prev: VisitKind): VisitKind {
  if (endPerio) return 'perio'
  for (let i = segs.length - 1; i >= 0; i--) {
    const k = segs[i]!.kind
    if (k === 'perioOut') return 'treat'
    if (k === 'status' || k === 'statusIn') return 'status'
    if (k === 'treat' || k === 'treatIn') return 'treat'
  }
  return prev === 'perio' ? 'treat' : prev
}
/** a páciens kezelési tervének (Egyeztetendő kezelések) következő tétele – a legkorábbi határidejű nyitott tétel típusa */
export function nextPlanType(sugs: readonly { patientId: string; typeId: string; status: string; due: string | null; createdAt?: string }[], pid: string): string | null {
  const open = sugs.filter(g => g.patientId === pid && ['new', 'contacted', 'postponed'].includes(g.status))
  open.sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999') || (a.createdAt || '').localeCompare(b.createdAt || ''))
  return open[0]?.typeId || null
}
