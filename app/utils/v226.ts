// Demó v2.26a – gyűjtő v2.26 6. pont 3c. (kimondott BNO-diagnózis) és 8. pont („Jelentés” fül a Kezelés képernyőn), B-150.
// A kódok a kódtáblából, szabály alapján; a program diagnózist nem talál ki és nem választ magától, a kezelésből diagnózisra nem következtet.
// Valódi beküldés nincs (demó). Tiszta, tesztelhető függvények.
import { norm } from './dates'
import { BASE_ROWS, bnoDot, bnoName, codeList, dictNeakRows, isBnoRow, isV06New, statusBno, type BaseRow } from './dict/base'
import { NEAK_LIST } from './dict/baseData06'
import { toothLabel } from './teeth'
import { allowedTeeth } from './v221'
import { screenProText, stripHeld } from './proScreen'
import type { DB, Surface, TreatmentRecord, TreatmentType, VisitItem } from './types'

export type Fin = 'neak' | 'magan'
export const FIN_LABEL: Record<Fin, string> = { neak: 'NEAK', magan: 'magán' }
export const DEMO_NOTE = 'Demó – nem kerül beküldésre'

/* ---------- 6. pont 3c.: kimondott BNO-diagnózis ---------- */
const phrase = (s: string) => ' ' + norm(s).replace(/[^a-z0-9]+/g, ' ').trim() + ' '
let bnoForms: { code: string; f: string }[] | null = null
// a névelő nélkül is („dentin szuvasodása”); a „k.m.n.” (közelebbről meg nem határozott) nélkül is
const forms = () => (bnoForms ||= BASE_ROWS.filter(isBnoRow).flatMap(r => [...new Set([...r.forms, r.official].flatMap(f => { const p = phrase(f).replace(/^ (a|az) /, ' '); return [p, p.replace(/ k m n $/, ' ')] }))].map(f => ({ code: r.bno!, f }))).filter(x => x.f.trim().length >= 6).sort((a, b) => b.f.length - a.f.length))
export interface BnoHit { tooth: number | null; code: string; name: string; src: string }
/** a mondatonként kimondott BNO-név (hivatalos megnevezés); a hosszabb találat elnyeli a benne lévő rövidebbet; fog: a mondat foga, ennek hiányában az előző mondaté */
export function bnoHits(text: string, teethOf: (sentence: string) => number[]): BnoHit[] {
  const out: BnoHit[] = []
  let last: number[] = []
  for (const s of text.split(/(?<=[.!?;\n])\s*/).map(x => x.trim()).filter(Boolean)) {
    const n = phrase(s), teeth = teethOf(s)
    if (teeth.length) last = teeth
    let rest = n
    const codes: string[] = []
    forms().forEach(({ code, f }) => { if (rest.includes(f)) { if (!codes.includes(code)) codes.push(code); rest = rest.split(f).join(' ') } })
    if (!codes.length) continue
    const tt = teeth.length ? teeth : last
    codes.forEach(code => (tt.length ? tt : [null]).forEach(tooth => out.push({ tooth, code, name: bnoName(code), src: s })))
  }
  return out
}
/** B-154: a kimondott BNO-megnevezés szavai nélküli szöveg (az írásjelek maradnak); a 6 fogállapot-sor szavai („szuvas”, „retineált”…) nem maszkolódnak */
export function maskBno(text: string): string {
  const status = new Set(BASE_ROWS.filter(r => r.bno && !isBnoRow(r)).flatMap(r => [...r.forms, r.official].map(f => phrase(f))))
  const words = [...String(text || '').matchAll(/[\p{L}\p{N}]+/gu)].map(m => ({ at: m.index!, end: m.index! + m[0].length, n: norm(m[0]) }))
  const cut: [number, number][] = []
  forms().filter(x => !status.has(x.f)).forEach(({ f }) => {
    const w = f.trim().split(' ')
    for (let i = 0; i + w.length <= words.length; i++) if (w.every((v, k) => words[i + k]!.n === v)) { cut.push([words[i]!.at, words[i + w.length - 1]!.end]); words.splice(i, w.length); i-- }
  })
  return cut.sort((a, b) => b[0] - a[0]).reduce((t, [a, b]) => t.slice(0, a) + t.slice(b), String(text || ''))
}
/** a kezelési összefoglaló (Diagnózis) sora: „36-os fog: K02.1 Dentin caries.” */
export const bnoLine = (h: Pick<BnoHit, 'tooth' | 'code' | 'name'>) => `${h.tooth ? toothLabel(h.tooth) + ': ' : ''}${bnoDot(h.code)} ${h.name}.`

/* ---------- 8. pont: a kezelés NEAK fogászati kódja ---------- */
/** a 20 eredeti demó-kezeléstípus szótársora (a díjlistával érkezett tételek a díjlista-kódjuk szerinti sort kapják) */
const DEMO_ROW: Record<string, string> = { kontroll: 'SZ-072', tomes: 'SZ-058', fogko: 'SZ-064', huzas: 'SZ-055', korona: 'SZ-076', gyoker: 'SZ-062', rtg: 'SZ-069', opg: 'SZ-070', varratszedes: 'SZ-079', ideigtomes: 'SZ-061', vezeteses: 'SZ-068', cementezes: 'SZ-077', statuszfelvetel: 'SZ-073' }
const neakName = (c: string) => NEAK_LIST.find(r => r[0].replace(/\*+$/, '') === c.replace(/\*+$/, ''))?.[1] || ''
export interface NeakOf { codes: string[]; auto?: string; why?: string }
/** a kezeléstípus lehetséges NEAK-kódjai: a szótársor K oszlopa (díjlista-kód vagy demó-típus szerint); ha ott nincs, a 3b szerint a díjlista nevéhez illeszkedő új NEAK-sorok (csak választásra).
 * Több kódnál a felszínszám dönt, ha a megfeleltetés így szól („egy / több felszín”); egyébként az orvos választ. */
export function neakOf(t: TreatmentType | undefined, types: TreatmentType[], surfaces: Surface[] = []): NeakOf {
  if (!t) return { codes: [] }
  const row: BaseRow | undefined = BASE_ROWS.find(r => !isV06New(r) && r.neak && t.code && r.code === t.code) || (DEMO_ROW[t.id] ? BASE_ROWS.find(r => r.id === DEMO_ROW[t.id]) : undefined)
  if (row?.neak) {
    const codes = codeList(row.neak)
    if (codes.length === 1) return { codes, auto: codes[0] }
    if (codes.length === 2 && /egy \/ több felszín/.test(row.map || '') && surfaces.length) return { codes, auto: codes[surfaces.length > 1 ? 1 : 0], why: 'felszínszám' }
    return { codes }
  }
  if (t.variantOf) { const b = types.find(x => x.id === t.variantOf); if (b) return neakOf(b, types, surfaces) }
  const kw = dictNeakRows([t.name])
  return { codes: BASE_ROWS.filter(r => kw.has(r.id)).flatMap(r => codeList(r.neak)) }
}

/* ---------- 8. pont: a „Jelentés” sorai ---------- */
export interface RepPick { neak?: string; bno?: string }
export interface ReportRow {
  key: string; tooth: number | null; surfaces: Surface[]; typeId: string; typeName: string
  /** nem jelentendő kód (pl. fogfehérítés) – halványan, ⚠ nélkül */
  none: boolean
  neak: string[]; neakSel?: string
  bno: string[]; bnoSel?: string; bnoFrom?: 'said' | 'status' | 'picked'
}
export interface ReportIn {
  items: { key: string; tooth: number | null; typeId: string; surfaces: Surface[] }[]
  types: TreatmentType[]
  said: BnoHit[]
  /** a diktálásban ehhez a foghoz mondott fogállapotok (állapotkódok, pl. „szuvas”) */
  statusOf: (tooth: number) => string[]
  picks: Record<string, RepPick>
}
export function reportRows(i: ReportIn): ReportRow[] {
  return i.items.map(it => {
    const t = i.types.find(x => x.id === it.typeId), n = neakOf(t, i.types, it.surfaces), p = i.picks[it.key] || {}
    const said = [...new Set(i.said.filter(h => h.tooth === it.tooth).map(h => h.code))]
    const st = said.length || !it.tooth ? [] : [...new Set(i.statusOf(it.tooth).flatMap(statusBno))]
    const bno = said.length ? said : st
    const bnoSel = p.bno || (bno.length === 1 ? bno[0] : undefined)
    return { key: it.key, tooth: it.tooth, surfaces: it.surfaces, typeId: it.typeId, typeName: (t?.name || it.typeId).split(',')[0]!.replace(/\s*\([^)]*\)/g, ''), none: !n.codes.length,
      neak: n.codes, neakSel: p.neak || n.auto, bno, bnoSel, bnoFrom: p.bno ? 'picked' : bnoSel ? (said.length ? 'said' : 'status') : undefined }
  })
}
export type RepMissing = 'kód' | 'diagnózis'
/** mi hiányzik a sorból: diagnózis mindig kell (EESZT és NEAK is); a NEAK-kód csak NEAK-finanszírozásnál; a kód nélküli kezelésnél csak a diagnózis */
export function rowMissing(r: Pick<ReportRow, 'none' | 'neakSel' | 'bnoSel'>, fin: Fin): RepMissing[] {
  if (r.none) return []
  return [...(fin === 'neak' && !r.neakSel ? ['kód' as const] : []), ...(!r.bnoSel ? ['diagnózis' as const] : [])]
}
export const reportOk = (rows: ReportRow[], fin: Fin) => rows.every(r => !rowMissing(r, fin).length)
export const reportSig = (items: ReportIn['items'], said: BnoHit[]) => JSON.stringify([items.map(i => [i.key, i.surfaces.join('')]), said.map(h => [h.tooth, h.code])])

/* ---------- 6.: a jóváhagyott lista rögzítése, visszanézés a kartonban ---------- */
export interface ReportSavedRow { tooth: number | null; surfaces: Surface[]; typeName: string; none?: boolean; neak?: string; neakName?: string; bno?: string; bnoName?: string; bnoFrom?: 'said' | 'status' | 'picked'; missing?: RepMissing[]; itemId?: string }
export interface ReportSaved { fin: Fin; at: string; by: string; rows: ReportSavedRow[] }
export function saveReport(rows: ReportRow[], fin: Fin, by: string, at = new Date().toISOString()): ReportSaved {
  return { fin, at, by, rows: rows.map(r => {
    const m = rowMissing(r, fin)
    return { tooth: r.tooth, surfaces: [...r.surfaces], typeName: r.typeName, ...(r.none ? { none: true } : {}), ...(r.neakSel ? { neak: r.neakSel, neakName: neakName(r.neakSel) } : {}),
      ...(r.bnoSel ? { bno: r.bnoSel, bnoName: bnoName(r.bnoSel), bnoFrom: r.bnoFrom } : {}), ...(m.length ? { missing: m } : {}) }
  }) }
}
/** a tétel diagnózisa a rögzített sorból */
export const itemDiag = (r: ReportRow): VisitItem['diag'] | undefined => (r.bnoSel ? { code: r.bnoSel, name: bnoName(r.bnoSel), from: r.bnoFrom || 'picked' } : undefined)
/** 4a.: a hiányzó diagnózis a Teendők között (a jóváhagyás nem áll meg miatta) */
export const reportTasks = (db: Pick<DB, 'records'>) => db.records.flatMap(r => (r.report?.rows || []).map((x, k) => ({ r, x, k })).filter(v => v.x.missing?.includes('diagnózis')))
/** a kartonban (vagy a Teendőkből) utólag választott diagnózis: a sor és a tétel is frissül; naplózva */
export function setReportDiag(db: DB, rid: string, idx: number, code: string, by: string): boolean {
  const r = db.records.find(x => x.id === rid), row = r?.report?.rows[idx]; if (!r || !row || !code) return false
  row.bno = code; row.bnoName = bnoName(code); row.bnoFrom = 'picked'
  row.missing = (row.missing || []).filter(m => m !== 'diagnózis'); if (!row.missing.length) delete row.missing
  const it = row.itemId ? r.items?.find(i => i.id === row.itemId) : undefined; if (it) it.diag = { code, name: row.bnoName, from: 'picked' }
  r.editLog = [...(r.editLog || []), { at: new Date().toISOString(), by, note: `Jelentés: diagnózis ${bnoDot(code)}${row.tooth ? ' (' + row.tooth + ')' : ''}` }]
  return true
}
/** a választólista: a lehetséges kódok, vagy ha nincs, a teljes BNO K00–K14 blokk */
export const bnoChoices = (codes: string[]) => (codes.length ? codes : BASE_ROWS.filter(isBnoRow).map(r => r.bno!)).map(c => ({ code: c, label: `${bnoDot(c)} ${bnoName(c)}` }))
export const neakChoices = (codes: string[]) => codes.map(c => ({ code: c, label: `${c} ${neakName(c)}` }))
export { bnoDot, neakName }

/* ---------- 4b.: finanszírozás ---------- */
export const siteFin = (db: Pick<DB, 'sites'>, siteId?: string): Fin => (db.sites.find(s => s.id === siteId) || db.sites[0])?.fin || 'magan'
/** a meglévő böngészőadat migrációja: a telephely finanszírozási alapértéke (Cooldent: magán); a régi tételek, kezelések változatlanok */
export function ensureV226(db: DB): DB {
  if (db.v226) return db
  db.sites.forEach(s => { if (!s.fin) s.fin = 'magan' })
  db.v226 = true
  return db
}

/* ---------- B-150: a Tisztázandó tétel jóváhagyása után az összefoglaló frissül ---------- */
const fmtQ = (q: number) => String(Math.round(q * 10) / 10).replace('.', ',')
/** a kartonon tárolt tételes összefoglaló „Elvégzett kezelés” szakasza a jóváhagyott tétellel és a kezelés összes anyagával (a régi „Felhasznált anyag” mondat helyett) */
export function refreshSummaryText(db: Pick<DB, 'types' | 'items'>, r: TreatmentRecord, added: VisitItem[]): string {
  const tn = (id: string) => db.types.find(t => t.id === id)?.name.split(',')[0] || id
  const done = added.map(i => `${i.tooth ? toothLabel(i.tooth) + ' – ' : ''}${tn(i.typeId)}${i.surfaces.length ? ' (' + i.surfaces.join('') + ')' : ''}.`)
  const mats = r.materials.filter(m => m.qty > 0).map(m => { const it = db.items.find(i => i.id === m.item); return `${(it?.name || m.item).split(' (')[0]} ${fmtQ(m.qty)} ${it?.unit || ''}`.trim() })
  const matLine = mats.length ? `Felhasznált anyag: ${mats.join(', ')}.` : ''
  const lines = (r.summary?.text || '').split('\n').filter(l => l.trim())
  const k = lines.findIndex(l => l.startsWith('Elvégzett kezelés:'))
  if (k < 0) {
    const l = ['Elvégzett kezelés:', ...done, matLine].filter(Boolean).join(' ')
    const at = lines.findIndex(x => /^(Tanács a páciensnek|Terv \/ következő teendő|Megjegyzés|Tájékoztatás):/.test(x))
    if (at < 0) lines.push(l); else lines.splice(at, 0, l)
  } else {
    const body = lines[k]!.slice('Elvégzett kezelés:'.length).replace(/\s*Felhasznált anyag:[^.]*\.?/, '').trim()
    lines[k] = ['Elvégzett kezelés:', body, ...done, matLine].filter(Boolean).join(' ')
  }
  return lines.join('\n')
}
/** a mentett szakmai (AI-) összefoglaló forrása a kartonon tárolt adatokból (a frissítéshez); B-152: a még nyitott Tisztázandó tétel tagmondata nélkül */
export function recordProSrc(db: Pick<DB, 'types'>, r: TreatmentRecord): { dictated: string; facts: string[]; teeth: number[] } {
  const facts = (r.summary?.text || '').split('\n').filter(Boolean)
  return { dictated: stripHeld(r.text || '', openHeld(r), r.teeth), facts, teeth: [...r.teeth] }
}
const openHeld = (r: TreatmentRecord) => (r.clarify || []).filter(c => !c.approved && !c.dropped)

/* ---------- B-153: a rögzített Jelentés újraszámolása a módosult tételekből ---------- */
/** a sorok az elvégzett tételekből; a már meglévő (kiválasztott) diagnózis és NEAK-kód megmarad; a finanszírozás, a rögzítő és az időpont nem változik */
export function refreshRecordReport(db: Pick<DB, 'types'>, r: TreatmentRecord) {
  const rep = r.report; if (!rep) return
  const done = (r.items || []).filter(i => i.state === 'done')
  const said = bnoHits(r.text || '', s => allowedTeeth(s))
  const rows = reportRows({ items: done.map(i => ({ key: i.id, tooth: i.tooth, typeId: i.typeId, surfaces: [...((i.tooth && r.surfaces?.[i.tooth]) || i.surfaces)] })), types: db.types, said, statusOf: () => [], picks: {} })
  const free = [...rep.rows]
  done.forEach((it, k) => {
    const row = rows[k]!
    let j = free.findIndex(o => o.itemId === it.id)
    if (j < 0) j = free.findIndex(o => o.tooth === it.tooth && o.typeName === row.typeName)
    const old = j < 0 ? undefined : free.splice(j, 1)[0]
    const bno = old?.bno || it.diag?.code
    if (bno) { row.bnoSel = bno; row.bnoFrom = old?.bnoFrom || it.diag?.from || 'picked'; if (!row.bno.includes(bno)) row.bno = [...row.bno, bno] }
    if (old?.neak && row.neak.includes(old.neak)) row.neakSel = old.neak
  })
  r.report = saveReport(rows, rep.fin, rep.by, rep.at)
  r.report.rows.forEach((row, k) => { const it = done[k]!; row.itemId = it.id; const d = itemDiag(rows[k]!); if (d) it.diag = d })
}
/** B-150: a tényrész frissítése; a meglévő AI-összefoglaló elavult (proRegen: 'run') – a karton a frissítésig nem mutatja */
export function summaryAfterClarify(db: Pick<DB, 'types' | 'items'>, r: TreatmentRecord, added: VisitItem[]) {
  const text = refreshSummaryText(db, r, added)
  if (!r.summary) r.summary = { text, aiLines: 0, layDev: false }
  else r.summary.text = text
  if (r.summary.pro) r.summary.proRegen = 'run'
}
/** B-150: az elavult AI-összefoglaló újragenerálása a kartonon tárolt adatokból (a Worker /api/osszefoglalo/szakmai végpontján).
 * Siker: az új szöveg a kartonba (AI-jelöléssel), a jóváhagyási naplóba „utólag” sorként; hiba / AI nélkül: a régi szöveg rejtve marad, a tételes összefoglaló érvényes. */
export async function regenRecordPro(db: DB, rid: string, o: { ai: boolean; device: string; by: string; input: (src: ReturnType<typeof recordProSrc>) => unknown; fetcher?: typeof fetch }): Promise<'done' | 'err' | 'none'> {
  const r = db.records.find(x => x.id === rid); if (!r?.summary?.pro || r.summary.proRegen !== 'run') return 'none'
  const fail = () => { if (r.summary) r.summary.proRegen = 'err'; return 'err' as const }
  if (!o.ai) return fail()
  try {
    const res = await (o.fetcher || fetch)('/api/osszefoglalo/szakmai', { method: 'POST', headers: { 'content-type': 'application/json', 'x-molio-device': o.device }, body: JSON.stringify(o.input(recordProSrc(db, r))) })
    const j = await res.json().catch(() => null) as { ok?: boolean; text?: string; model?: string } | null
    const raw = j?.ok && res.ok ? j.text?.trim().slice(0, 1500) : ''
    // B-152: ki nem mondott fog és a még nyitott tétel mondata nem kerülhet a kartonra
    const t = raw ? screenProText(raw, recordProSrc(db, r), openHeld(r), db.types).text : ''
    if (!t || !r.summary) return fail()
    const prev = r.summary.pro.text, at = new Date().toISOString()
    r.summary.pro = { text: t, ai: t, edited: false, ...(j!.model ? { model: j!.model } : {}) }
    delete r.summary.proRegen
    const later = { by: o.by, at, ai: t, prev, final: t }
    r.summary.approval = r.summary.approval ? { ...r.summary.approval, later: [...(r.summary.approval.later || []), later] } : { by: o.by, at, items: [], later: [later] }
    return 'done'
  } catch { return fail() }
}
