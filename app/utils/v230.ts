// Demó v2.30 – gyűjtő v2.30 3. pont: a tanult javítások exportja egyetlen, éles importra kész fájlban (JSON, verziózott séma + ugyanaz CSV-ben).
// Forrás: a helyi (IndexedDB) tanult szó- és értelmezési szabályok, a kérdésre adott tanult válaszok (2. pont 4. alpont) és a központi (KV) szabályok
// ágak szerint (GET /api/diktalas/tanult-javitas – új Worker-végpont nélkül). Egy lista, ismétlődés nélkül; a teszt és a main ág sorai külön maradnak.
// Adatvédelem: csak a javított részlet (hallott és helyes alak), a teljes mondat és a hang nem; a személynévnek / azonosítónak látszó alak kimarad.
// Csak fejlesztői eszköz (teszt ág, Diktálás-labor); a végleges változat a JSON-t importálja (most nincs hozzá kód).
import { looksPersonal } from './dict/learn'
import type { PersonalRule } from './dict/pipeline'
import type { InterpRule } from './dict/interp'

export const EXPORT_SCHEMA = 'molio.tanult-javitasok'
export const EXPORT_SCHEMA_VERSION = 1
export const EXPORT_CATS = ['fogszám', 'művelet', 'anyag', 'mennyiség', 'kérdésre adott válasz', 'egyéb'] as const
export const EXPORT_SCOPES = ['személyes kiejtés', 'rendelői közös'] as const
export const EXPORT_STATES = ['javaslat', 'automatikus szabály', 'visszavont'] as const
export const EXPORT_SOURCES = ['kézi javítás', 'betanítás', 'kérdésre adott válasz'] as const
export type ExportCat = (typeof EXPORT_CATS)[number]

/** v2.30 2. pont 4. alpont: a kérdésre adott tanult válasz (ugyanaz a hallott alak és kérdéstípus → 2 egyező válasz után automatikus) */
export interface AskRule {
  id: string
  /** kérdéstípus („fog”, „fokozat”…) + a hallott alak (normalizált) */
  key: string
  qtype: string
  heard: string
  answer: string
  label: string
  count: number
  stage: 'javaslat' | 'auto' | 'felfuggesztve'
  created: string
  lastUsed?: string
  uses?: number
  corrected?: number
  branch?: string
}

export interface ExportRow {
  hallott: string
  helyes: string
  kategoria: ExportCat
  hatokor: (typeof EXPORT_SCOPES)[number]
  allapot: (typeof EXPORT_STATES)[number]
  forras: (typeof EXPORT_SOURCES)[number]
  ag: 'teszt' | 'main'
  felhasznalo: string
  eszkoz: string
  letrehozva: string
  utolsoHasznalat: string
  lefutott: number
  javitva: number
}
export interface ExportFile {
  sema: string
  semaVerzio: number
  demoVerzio: string
  ag: 'teszt' | 'main'
  keszult: string
  kozponti: 'elérhető' | 'nem elérhető'
  megjegyzes: string
  sorok: number
  szabalyok: ExportRow[]
}
/** a központi (KV) köteg, ahogy a GET /api/diktalas/tanult-javitas adja */
export interface CentralBatch { branch: string; device?: string; speaker?: string; at?: string; rules?: { from: string; to: string; scope?: string; cat?: string; stage?: string; count?: number; at?: string }[]; interp?: Partial<InterpRule>[]; answers?: Partial<AskRule>[] }

const nrm = (s: string) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim()
/** a szó-szabály kategóriája (a tárolt kategória szövegéből) */
export function catOf(cat: string | undefined): ExportCat {
  const c = nrm(cat || '')
  if (/kerdes/.test(c)) return 'kérdésre adott válasz'
  if (/fog/.test(c)) return 'fogszám'
  if (/mennyis/.test(c)) return 'mennyiség'
  if (/anyag/.test(c)) return 'anyag'
  if (/muvelet|kezel/.test(c)) return 'művelet'
  return 'egyéb'
}
const stateOf = (stage: string | undefined, active = true): ExportRow['allapot'] => (!active || stage === 'felfuggesztve' ? 'visszavont' : stage === 'javaslat' ? 'javaslat' : 'automatikus szabály')
const branchOf = (b: string | undefined, here: 'teszt' | 'main'): 'teszt' | 'main' => (b === 'main' ? 'main' : b === 'teszt' ? 'teszt' : here)
const day = (s: string | undefined) => (s ? String(s).slice(0, 10) : '')

export interface ExportInput {
  personal: PersonalRule[]
  interp: InterpRule[]
  answers?: AskRule[]
  /** null: a központi tároló nem érhető el */
  central: CentralBatch[] | null
  branch: 'teszt' | 'main'
  device: string
  user: string
  demoVersion: string
  now?: string
}
/** egy lista, ismétlődés nélkül: ág + kategória + hallott + helyes alak a kulcs (a helyi és a központi ugyanaz a sor egyszer) */
export function exportRows(inp: ExportInput): ExportRow[] {
  const out = new Map<string, ExportRow>()
  const put = (r: ExportRow) => {
    if (!r.hallott || !r.helyes || looksPersonal(r.hallott) || looksPersonal(r.helyes)) return
    const k = [r.ag, r.kategoria, nrm(r.hallott), nrm(r.helyes)].join('|'), ex = out.get(k)
    if (!ex) { out.set(k, r); return }
    // a helyi sor használati adata a pontosabb; a dátumokból a korábbi létrehozás és a későbbi használat marad
    ex.lefutott = Math.max(ex.lefutott, r.lefutott); ex.javitva = Math.max(ex.javitva, r.javitva)
    if (r.letrehozva && (!ex.letrehozva || r.letrehozva < ex.letrehozva)) ex.letrehozva = r.letrehozva
    if (r.utolsoHasznalat > ex.utolsoHasznalat) ex.utolsoHasznalat = r.utolsoHasznalat
    if (ex.allapot === 'javaslat' && r.allapot === 'automatikus szabály') ex.allapot = r.allapot
  }
  const base = { felhasznalo: inp.user, eszkoz: inp.device }
  inp.personal.forEach(p => put({ ...base, hallott: p.from, helyes: p.to, kategoria: catOf(p.cat), hatokor: p.scope === 'szemely' ? 'személyes kiejtés' : 'rendelői közös', allapot: stateOf(p.stage, p.active),
    forras: p.source === 'betanitas' ? 'betanítás' : 'kézi javítás', ag: branchOf(p.branch, inp.branch), letrehozva: day(p.created), utolsoHasznalat: day(p.lastUsed), lefutott: p.uses || 0, javitva: p.corrected || 0 }))
  inp.interp.forEach(r => put({ ...base, hallott: r.from || r.phrase, helyes: r.to, kategoria: r.cat as ExportCat, hatokor: 'rendelői közös', allapot: stateOf(undefined, r.active), forras: 'kézi javítás',
    ag: branchOf(r.branch, inp.branch), letrehozva: day(r.created), utolsoHasznalat: day(r.lastUsed), lefutott: r.uses || 0, javitva: r.corrected || 0 }))
  ;(inp.answers || []).forEach(a => put({ ...base, hallott: a.heard, helyes: a.label || a.answer, kategoria: 'kérdésre adott válasz', hatokor: 'rendelői közös', allapot: stateOf(a.stage), forras: 'kérdésre adott válasz',
    ag: branchOf(a.branch, inp.branch), letrehozva: day(a.created), utolsoHasznalat: day(a.lastUsed), lefutott: a.uses || 0, javitva: a.corrected || 0 }))
  ;(inp.central || []).forEach(b => {
    const cb = { felhasznalo: b.speaker === 'demo' || !b.speaker ? inp.user : b.speaker, eszkoz: b.device || '' }, ag = branchOf(b.branch, inp.branch)
    ;(b.rules || []).forEach(x => x?.from && x.to && put({ ...cb, hallott: x.from, helyes: x.to, kategoria: catOf(x.cat), hatokor: x.scope === 'szemely' ? 'személyes kiejtés' : 'rendelői közös', allapot: stateOf(x.stage), forras: 'kézi javítás', ag, letrehozva: day(x.at || b.at), utolsoHasznalat: '', lefutott: 0, javitva: 0 }))
    ;(b.interp || []).forEach(x => x?.phrase && put({ ...cb, hallott: x.from || x.phrase, helyes: x.to || '', kategoria: (EXPORT_CATS as readonly string[]).includes(String(x.cat)) ? x.cat as ExportCat : 'egyéb', hatokor: 'rendelői közös', allapot: stateOf(undefined, x.active !== false), forras: 'kézi javítás', ag, letrehozva: day(x.created || b.at), utolsoHasznalat: '', lefutott: 0, javitva: 0 }))
    ;(b.answers || []).forEach(x => x?.heard && put({ ...cb, hallott: x.heard, helyes: x.label || x.answer || '', kategoria: 'kérdésre adott válasz', hatokor: 'rendelői közös', allapot: stateOf(x.stage), forras: 'kérdésre adott válasz', ag, letrehozva: day(x.created || b.at), utolsoHasznalat: '', lefutott: 0, javitva: 0 }))
  })
  return [...out.values()].sort((a, b) => a.ag.localeCompare(b.ag) || a.kategoria.localeCompare(b.kategoria) || a.hallott.localeCompare(b.hallott))
}
export function buildExport(inp: ExportInput): ExportFile {
  const rows = exportRows(inp), ok = inp.central !== null
  return { sema: EXPORT_SCHEMA, semaVerzio: EXPORT_SCHEMA_VERSION, demoVerzio: inp.demoVersion, ag: inp.branch, keszult: inp.now || new Date().toISOString(), kozponti: ok ? 'elérhető' : 'nem elérhető',
    megjegyzes: ok ? 'A helyi és a központi (KV) tanult szabályok összefésülve, ágak szerint.' : 'A központi tároló nem érhető el: a fájl csak az ebben a böngészőben tárolt (helyi) szabályokat tartalmazza.', sorok: rows.length, szabalyok: rows }
}
export const EXPORT_COLS: [keyof ExportRow, string][] = [['hallott', 'Hallott alak'], ['helyes', 'Helyes alak'], ['kategoria', 'Kategória'], ['hatokor', 'Hatókör'], ['allapot', 'Állapot'], ['forras', 'Forrás'], ['ag', 'Ág'], ['felhasznalo', 'Demó felhasználó'], ['eszkoz', 'Eszköz'], ['letrehozva', 'Létrehozva'], ['utolsoHasznalat', 'Utolsó használat'], ['lefutott', 'Lefutott'], ['javitva', 'Mégis javítva']]
const cell = (v: unknown) => { const s = String(v ?? ''); return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }
/** ugyanaz CSV-ben: pontosvessző, UTF-8 BOM; az első két sor a fejléc adatai (séma, demó verzió, ág, központi tároló) */
export function exportCsv(f: ExportFile): string {
  const head = [`# ${f.sema} séma v${f.semaVerzio}`, `demó ${f.demoVerzio}`, `ág: ${f.ag}`, `készült: ${f.keszult}`, `központi tároló: ${f.kozponti}`, `sorok: ${f.sorok}`].map(cell).join(';')
  return '\ufeff' + [head, EXPORT_COLS.map(c => c[1]).join(';'), ...f.szabalyok.map(r => EXPORT_COLS.map(([k]) => cell(r[k])).join(';'))].join('\r\n') + '\r\n'
}
/** a fájlnév az ágat és a dátumot tartalmazza */
export const exportName = (f: Pick<ExportFile, 'ag' | 'keszult'>, ext: 'json' | 'csv') => `molio-tanult-javitasok_${f.ag}_${f.keszult.slice(0, 10)}.${ext}`
/** sémaellenőrzés (a végleges változat importja ugyanezt ellenőrzi): üres lista = megfelel */
export function validateExport(f: unknown): string[] {
  const e: string[] = [], o = f as Partial<ExportFile>
  if (!o || typeof o !== 'object') return ['nem objektum']
  if (o.sema !== EXPORT_SCHEMA) e.push('sema')
  if (o.semaVerzio !== EXPORT_SCHEMA_VERSION) e.push('semaVerzio')
  if (typeof o.demoVerzio !== 'string' || !o.demoVerzio) e.push('demoVerzio')
  if (o.ag !== 'teszt' && o.ag !== 'main') e.push('ag')
  if (o.kozponti !== 'elérhető' && o.kozponti !== 'nem elérhető') e.push('kozponti')
  if (!Array.isArray(o.szabalyok)) return [...e, 'szabalyok']
  if (o.sorok !== o.szabalyok.length) e.push('sorok')
  o.szabalyok.forEach((r, i) => {
    const bad = (k: string) => e.push(`szabalyok[${i}].${k}`)
    if (typeof r.hallott !== 'string' || !r.hallott) bad('hallott')
    if (typeof r.helyes !== 'string' || !r.helyes) bad('helyes')
    if (!(EXPORT_CATS as readonly string[]).includes(r.kategoria)) bad('kategoria')
    if (!(EXPORT_SCOPES as readonly string[]).includes(r.hatokor)) bad('hatokor')
    if (!(EXPORT_STATES as readonly string[]).includes(r.allapot)) bad('allapot')
    if (!(EXPORT_SOURCES as readonly string[]).includes(r.forras)) bad('forras')
    if (r.ag !== 'teszt' && r.ag !== 'main') bad('ag')
    if (!Number.isInteger(r.lefutott) || r.lefutott < 0) bad('lefutott')
    if (!Number.isInteger(r.javitva) || r.javitva < 0) bad('javitva')
    ;(['felhasznalo', 'eszkoz', 'letrehozva', 'utolsoHasznalat'] as const).forEach(k => { if (typeof r[k] !== 'string') bad(k) })
    const extra = Object.keys(r).filter(k => !EXPORT_COLS.some(c => c[0] === k)); if (extra.length) bad('ismeretlen mező: ' + extra.join(','))
  })
  return e
}
