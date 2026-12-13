// PDF ügyfélkarton (spec 2.2.4) – B-086 (v2.17): vektoros PDF a böngészőben (pdf-lib + @pdf-lib/fontkit), beágyazott Raleway betűvel
// (a felület betűje; a betűfájlok a buildben: public/fonts/raleway, nem külső CDN-ről). A szöveg valódi PDF-szöveg: éles, kijelölhető, kereshető.
// A belső megjegyzés nem kerül a PDF-re, az egészségügyi figyelmeztetés kiemelve rákerül.
// A beleegyező nyilatkozat (consentPdf) továbbra is a vászonra rajzolt lapot használja (buildPdf).
import { AI_FOOTER, AI_PDF_META, markSentences } from './v213c'
import { fmtBirth, fmtDate, fmtLong, norm } from './dates'
import type { DB } from './types'
import { doctorName, typeNames } from './logic'
import { teethStr } from './teeth'
import { docTypeName } from './defaults'
import type { PDFDict, PDFFont, PDFImage, PDFPage } from 'pdf-lib'

export interface PdfFonts { regular: Uint8Array | ArrayBuffer; bold: Uint8Array | ArrayBuffer }
export interface PdfImg { bytes: Uint8Array | ArrayBuffer; type: 'jpg' | 'png' }
/** a betűfájlok helye a buildben (public/fonts/raleway) */
export const PDF_FONT_URLS = { regular: '/fonts/raleway/Raleway-Regular.ttf', bold: '/fonts/raleway/Raleway-Bold.ttf' }
/** a betűkészletben nem szereplő jelek helyettesítése (a hiányzó jel kimarad) */
const SUBST: Record<string, string> = { '\u202f': '\u00a0', '\u2009': ' ', '\u2192': '–', '\u21b3': '–', '\u26a0': '!', '\u2726': '*', '\t': ' ' }

/** B-086: az ügyfélkarton vektoros PDF-ként (A4, pontban mérve); a fájl bájtjai */
export async function cartonPdf(db: DB, pid: string, date: string, o: { fonts: PdfFonts; imgs?: Record<string, PdfImg>; info?: { title: string; ai: boolean } }): Promise<Uint8Array> {
  const { PDFDocument, PDFName, PDFString, rgb } = await import('pdf-lib')
  const fontkit = (await import('@pdf-lib/fontkit')).default
  type Font = PDFFont
  type Page = PDFPage
  const p = db.patients.find(x => x.id === pid)!
  const recs = db.records.filter(r => r.patientId === pid && r.date === date).sort((a, b) => a.time.localeCompare(b.time))
  const doc = await PDFDocument.create()
  doc.registerFontkit(fontkit)
  // a számok bélésszámként (mint a felületen: lining-nums), ligatúra nélkül (a kijelölt / keresett szöveg betűhű)
  const features = { lnum: true, liga: false, dlig: false }
  const R: Font = await doc.embedFont(o.fonts.regular, { subset: true, features } as never)
  const B: Font = await doc.embedFont(o.fonts.bold, { subset: true, features } as never)
  const hex = (h: string) => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255)
  // jól olvasható kontraszt: a törzsszöveg közel fekete, a halványabb szürke csak a másodlagos címkéknél
  const INK = hex('#0f172a'), TXT = hex('#1e293b'), LBL = hex('#64748b'), GREEN = hex('#2f8a50'), RULE = hex('#cbd5e1')
  // a csatolt képek (JPEG / PNG) beágyazása előre
  const emb: Record<string, PDFImage> = {}
  for (const [id, im] of Object.entries(o.imgs || {})) { try { emb[id] = im.type === 'png' ? await doc.embedPng(im.bytes) : await doc.embedJpg(im.bytes) } catch { /* a kép nem ágyazható be */ } }
  const W = 595.28, H = 841.89, M = 48, BOTTOM = H - 62, BODY = 10.5, SMALL = 9
  const charset = new Map<Font, Set<number>>([[R, new Set(R.getCharacterSet())], [B, new Set(B.getCharacterSet())]])
  const clean = (t: string, f: Font) => { const cs = charset.get(f)!; return [...String(t ?? '')].map(ch => { const c = SUBST[ch] ?? ch; return [...c].every(x => cs.has(x.codePointAt(0)!)) ? c : '' }).join('') }
  const wd = (t: string, f: Font, sz: number) => f.widthOfTextAtSize(t, sz)
  const pages: Page[] = []
  let pg!: Page, y = 0
  const put = (t: string, x: number, yy: number, f: Font, sz: number, c = TXT) => { const s = clean(t, f); if (s) pg.drawText(s, { x, y: H - yy, size: sz, font: f, color: c }) }
  const putR = (t: string, xr: number, yy: number, f: Font, sz: number, c = TXT) => { const s = clean(t, f); if (s) pg.drawText(s, { x: xr - wd(s, f, sz), y: H - yy, size: sz, font: f, color: c }) }
  const box = (x: number, yy: number, w: number, h: number, c: ReturnType<typeof rgb>) => pg.drawRectangle({ x, y: H - yy - h, width: w, height: h, color: c })
  const line = (x1: number, y1: number, x2: number, y2: number, c = RULE, t = 0.8) => pg.drawLine({ start: { x: x1, y: H - y1 }, end: { x: x2, y: H - y2 }, thickness: t, color: c })
  const newPage = () => {
    pg = doc.addPage([W, H]); pages.push(pg)
    // színes sáv (zöldből kékbe)
    const n = 40, a = [0x3f, 0xa4, 0x63], b = [0x2a, 0x8c, 0xcc]
    for (let i = 0; i < n; i++) { const k = i / (n - 1); box(i * W / n, 0, W / n + 0.5, 8, rgb(...(a.map((v, j) => (v + (b[j]! - v) * k) / 255) as [number, number, number]))) }
    put(db.settings.clinic, M, 42, B, 16, hex('#3fa463'))
    put(`${db.settings.address}  ·  ${db.settings.phone}`, M, 58, R, SMALL, hex('#475569'))
    line(M, 68, W - M, 68)
    y = 92
  }
  const ensure = (h: number) => { if (y + h > BOTTOM) newPage() }
  type Run = { t: string; f?: Font; c?: ReturnType<typeof rgb> }
  type Tok = { t: string; f: Font; c: ReturnType<typeof rgb> }
  /** tördelés szóhatáron (a túl hosszú szó, pl. hivatkozás, betűnként) */
  const layout = (runs: Run[], sz: number, maxW: number): Tok[][] => {
    const toks: Tok[] = []
    runs.forEach(r => { const f = r.f ?? R; clean(r.t, f).split(/ +/).filter(Boolean).forEach(w => {
      let rest = w
      while (wd(rest, f, sz) > maxW && rest.length > 1) { let k = rest.length - 1; while (k > 1 && wd(rest.slice(0, k), f, sz) > maxW) k--; toks.push({ t: rest.slice(0, k), f, c: r.c ?? TXT }); rest = rest.slice(k) }
      toks.push({ t: rest, f, c: r.c ?? TXT })
    }) })
    const lines: Tok[][] = []
    let cur: Tok[] = [], cw = 0
    toks.forEach(tk => { const w = wd(tk.t, tk.f, sz), sp = cur.length ? wd(' ', tk.f, sz) : 0; if (cur.length && cw + sp + w > maxW) { lines.push(cur); cur = [tk]; cw = w } else { cur.push(tk); cw += sp + w } })
    if (cur.length || !lines.length) lines.push(cur)
    return lines
  }
  /** bekezdés sorközzel; oldaltöréskor új oldalon folytatódik. right: az első sor jobbra igazított része (pl. ár) */
  const para = (runs: Run[], o2: { size?: number; indent?: number; lh?: number; right?: Run; maxW?: number } = {}) => {
    const sz = o2.size ?? BODY, lh = o2.lh ?? sz * 1.4, x0 = M + (o2.indent ?? 0)
    const rightW = o2.right ? wd(clean(o2.right.t, o2.right.f ?? R), o2.right.f ?? R, sz) + 12 : 0
    layout(runs, sz, (o2.maxW ?? W - M - x0) - rightW).forEach((ln, i) => {
      ensure(lh)
      let x = x0, k = 0
      while (k < ln.length) {
        // az azonos stílusú szavak egy szövegdarabként
        let j = k; const parts: string[] = []
        while (j < ln.length && ln[j]!.f === ln[k]!.f && ln[j]!.c === ln[k]!.c) parts.push(ln[j++]!.t)
        const s = parts.join(' ')
        pg.drawText(s, { x, y: H - y, size: sz, font: ln[k]!.f, color: ln[k]!.c })
        x += wd(s + ' ', ln[k]!.f, sz); k = j
      }
      if (i === 0 && o2.right) putR(o2.right.t, W - M - 6, y, o2.right.f ?? R, sz, o2.right.c ?? INK)
      y += lh
    })
  }
  const text = (t: string, o2: { size?: number; bold?: boolean; color?: ReturnType<typeof rgb>; indent?: number; lh?: number } = {}) =>
    String(t ?? '').split('\n').forEach(par => para([{ t: par, f: o2.bold ? B : R, c: o2.color ?? TXT }], o2))
  /** címke + érték egy sorban: a címke másodlagos (szürke), az érték sötét */
  const kv = (k: string, v: string, indent = 10) => para([{ t: k + ':', c: LBL }, { t: v || '–', c: INK }], { indent })
  const head = (t: string) => { y += 5; ensure(BODY * 1.5 + BODY * 1.4); para([{ t, f: B, c: INK }], { indent: 10, size: 11, lh: 16 }) }
  const fit = (t: string, f: Font, sz: number, maxW: number) => { let s = clean(t, f); if (wd(s, f, sz) <= maxW) return s; while (s.length > 2 && wd(s + '…', f, sz) > maxW) s = s.slice(0, -1); return s + '…' }

  newPage()
  put('Ügyfélkarton – kezelési lap', M, y, B, 18, INK); y += 19
  put(fmtLong(date), M, y, R, 11, hex('#334155')); y += 22
  // páciens adatai
  const pk = [['Név', p.name], ['Születési dátum', fmtBirth(p.birth)], ['TAJ-szám', p.taj || '–'], ['Telefon', p.phone || '–'], ['Lakcím', p.address || '–'], ['E-mail', p.email || '–']]
  const colW = (W - 2 * M - 24) / 2
  box(M, y, W - 2 * M, 3 * 28 + 12, hex('#f1f5f9'))
  pk.forEach(([k, v], i) => {
    const xx = M + 12 + (i % 2) * (colW + 12), yy = y + 16 + Math.floor(i / 2) * 28
    put(k!, xx, yy, R, 8.5, LBL)
    put(fit(String(v), B, BODY, colW - 6), xx, yy + 12.5, B, BODY, INK)
  })
  y += 3 * 28 + 12 + 14
  // egészségügyi figyelmeztetés – kiemelve, hogy a nyomtatott kartonon is látsszon
  if (p.healthWarning) {
    const lx = M + 178, mw = W - M - 12 - lx
    const n = layout([{ t: p.healthWarning, f: B }], BODY, mw).length, hh = n * 14.5 + 14
    ensure(hh)
    const top = y
    box(M, top, W - 2 * M, hh, hex('#fde6ea')); box(M, top, 4, hh, hex('#e8344e'))
    put('EGÉSZSÉGÜGYI FIGYELMEZTETÉS', M + 12, top + 17, B, 8.5, hex('#c0182f'))
    y = top + 17
    para([{ t: p.healthWarning, f: B, c: hex('#8f1325') }], { indent: lx - M, lh: 14.5, maxW: mw })
    y = top + hh + 14
  }
  y += 8
  recs.forEach((r, i) => {
    ensure(80)
    line(M, y - 11, M, y + 4, GREEN, 1.6)
    put(`${i + 1}. kezelés – ${r.time}`, M + 8, y, B, 13, GREEN); y += 19
    kv('Orvos', doctorName(db, r.doctorId))
    kv('Kezelés', typeNames(db, r.typeIds) || '–')
    kv('Érintett fogak és felszínek', r.teeth.length ? teethStr(r.teeth, r.surfaces) : '–')
    if (r.items?.length) {
      head('Kezelési tételek (fog × művelet)')
      r.items.forEach(it => {
        const tn = db.types.find(t => t.id === it.typeId)?.name || it.typeId
        const tag = it.state === 'postponed' ? ' – elhalasztva' : it.origin === 'added' ? ' – kezelés közben hozzáadva' : ''
        para([{ t: `• ${it.tooth ? teethStr([it.tooth], { [it.tooth]: it.surfaces }) + ': ' : ''}${tn}${it.shade ? ', fogszín ' + it.shade : ''}${tag}`, c: INK }], { indent: 10, right: it.fee && it.state === 'done' ? { t: it.fee.toLocaleString('hu-HU') + ' Ft', c: INK } : undefined })
      })
    }
    if (r.planned?.teeth.length) para([{ t: 'Tervezett:', c: LBL }, { t: `${teethStr(r.planned.teeth, r.planned.surfaces)}${r.extended ? ' – kezelés közben bővítve' : ''}`, c: TXT }], { indent: 10 })
    head('Leírás')
    text(r.text || '–', { indent: 10, color: INK })
    // v2.11c 10. pont 5.: a kezelési összefoglaló a PDF-ben is a szakmai rendben (Panasz → … → Megjegyzés)
    // v2.13 9. és 2. pont: a jóváhagyott szakmai összefoglaló; AI-szövegnél a jelölő sor („AI segítségével készült, orvos által jóváhagyva.”)
    if (r.summary?.pro?.text) {
      head('Szakmai összefoglaló'); text(r.summary.pro.text, { indent: 10, color: INK })
      if (r.summary.pro.ai && markSentences(r.summary.pro.text, r.summary.pro.ai).some(x => x.ai)) text(AI_FOOTER, { indent: 10, size: SMALL, color: LBL })
    }
    // B-084: a kezelési összefoglaló soronként (a szakasz neve félkövéren), nem egy folyó sorba olvasztva
    if (r.summary?.text) {
      head('Kezelési összefoglaló')
      r.summary.text.split('\n').filter(l => l.trim()).forEach(l => { const k = l.indexOf(': '); para(k > 0 && k < 40 ? [{ t: l.slice(0, k + 1), f: B, c: INK }, { t: l.slice(k + 2), c: INK }] : [{ t: l, c: INK }], { indent: 10 }) })
    }
    head('Felhasznált anyagok')
    if (r.materials.length) {
      r.materials.forEach(m => {
        const it = db.items.find(i => i.id === m.item) || { name: '?', unit: '' }
        ensure(BODY * 1.4)
        put(fit('• ' + it.name, R, BODY, W - 2 * M - 130), M + 10, y, R, BODY, INK)
        putR(`${m.qty.toLocaleString('hu-HU')} ${it.unit}`, W - M - 6, y, R, BODY, INK); y += BODY * 1.4
      })
    } else text('–', { indent: 10 })
    const atts = db.attachments.filter(a => a.recordId === r.id)
    if (atts.length) {
      head('Csatolmányok')
      atts.forEach(a => text(`• ${docTypeName(a.type)} – ${a.name}${a.note ? ' (' + a.note + ')' : ''}`, { indent: 10, color: INK }))
      // csatolt képek rácsban (oldaltöréssel)
      let cx = M + 10, rowH = 0
      atts.filter(a => emb[a.id]).forEach(a => {
        const im = emb[a.id]!, w = 144, h = Math.min(125, Math.round(w * im.height / Math.max(1, im.width)))
        if (cx + w > W - M) { y += rowH + 8; cx = M + 10; rowH = 0 }
        if (rowH === 0) { y += 4; ensure(h + 8) }
        pg.drawImage(im, { x: cx, y: H - y - h, width: w, height: h })
        pg.drawRectangle({ x: cx, y: H - y - h, width: w, height: h, borderColor: RULE, borderWidth: 0.5 })
        cx += w + 8; rowH = Math.max(rowH, h)
      })
      if (rowH) y += rowH + 12
    }
    y += 14
  })
  // aláírás-sor
  ensure(80)
  y += 20
  line(W - M - 200, y + 28, W - M, y + 28, hex('#334155'), 0.7)
  const docs = [...new Set(recs.map(r => doctorName(db, r.doctorId)))].join(', ')
  const sig = clean(`${docs || 'kezelőorvos'} aláírása`, R)
  put(sig, W - M - 100 - wd(sig, R, SMALL) / 2, y + 42, R, SMALL, hex('#475569'))
  put(`Kelt: ${fmtDate(date)}`, M, y + 42, R, SMALL, hex('#475569'))
  // lábléc oldalszámmal (az oldalszám a végén ismert)
  pages.forEach((pp, i) => {
    pg = pp
    line(M, H - 40, W - M, H - 40, RULE, 0.5)
    put(`${p.name} – ügyfélkarton, ${fmtDate(date)} · Molio`, M, H - 27, R, 8, LBL)
    putR(`${i + 1}. oldal / ${pages.length}`, W - M, H - 27, R, 8, LBL)
  })
  // v2.13 2. pont: géppel olvasható AI-jelölés (Info szótár) – mint a pdfInfo
  const info = (doc as unknown as { getInfoDict(): PDFDict }).getInfoDict()
  const ascii = (t: string) => t.replace(/[^\x20-\x7e]/g, '?')
  doc.setProducer('Molio demo'); doc.setCreator('Molio')
  if (o.info) {
    info.set(PDFName.of('Title'), PDFString.of(ascii(o.info.title)))
    if (o.info.ai) { info.set(PDFName.of('Subject'), PDFString.of(AI_PDF_META)); info.set(PDFName.of('Keywords'), PDFString.of(AI_PDF_META)) }
  }
  return doc.save({ useObjectStreams: false })
}
function b64ToBytes(b64: string) { const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u }
/** v2.13 2. pont: a PDF géppel olvasható jelölése (Info szótár), ha a dokumentum AI-segítséggel készült szöveget tartalmaz */
export function pdfInfo(o: { title: string; ai: boolean }): string {
  const esc = (t: string) => t.replace(/[\\()]/g, c => '\\' + c).replace(/[^\x20-\x7e]/g, '?')
  return `<< /Title (${esc(o.title)}) /Producer (Molio demo)${o.ai ? ` /Subject (${AI_PDF_META}) /Keywords (${AI_PDF_META})` : ''} >>`
}
export function buildPdf(canvases: HTMLCanvasElement[], info?: { title: string; ai: boolean }) {
  const enc = (s: string) => new TextEncoder().encode(s)
  const parts: Uint8Array[] = [], offs: number[] = []; let len = 0
  const push = (b: Uint8Array) => { parts.push(b); len += b.length }
  push(enc('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n'))
  const n = canvases.length, nObj = 2 + n * 3 + (info ? 1 : 0)
  const obj = (id: number, body: Uint8Array[]) => { offs[id] = len; push(enc(`${id} 0 obj\n`)); body.forEach(push); push(enc('\nendobj\n')) }
  obj(1, [enc('<< /Type /Catalog /Pages 2 0 R >>')])
  const kids = canvases.map((_, i) => `${3 + i * 3} 0 R`).join(' ')
  obj(2, [enc(`<< /Type /Pages /Kids [${kids}] /Count ${n} >>`)])
  canvases.forEach((cv, i) => {
    const pg = 3 + i * 3, im = pg + 1, ct = pg + 2
    const jpg = b64ToBytes(cv.toDataURL('image/jpeg', 0.9).split(',')[1]!)
    const cs = 'q 595.28 0 0 841.89 0 0 cm /Im0 Do Q'
    obj(pg, [enc(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 ${im} 0 R >> >> /Contents ${ct} 0 R >>`)])
    obj(im, [enc(`<< /Type /XObject /Subtype /Image /Width ${cv.width} /Height ${cv.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n`), jpg, enc('\nendstream')])
    obj(ct, [enc(`<< /Length ${cs.length} >>\nstream\n${cs}\nendstream`)])
  })
  if (info) obj(nObj, [enc(pdfInfo(info))])
  const xref = len
  let t = `xref\n0 ${nObj + 1}\n0000000000 65535 f \n`
  for (let i = 1; i <= nObj; i++) t += String(offs[i]).padStart(10, '0') + ' 00000 n \n'
  t += `trailer\n<< /Size ${nObj + 1} /Root 1 0 R${info ? ` /Info ${nObj} 0 R` : ''} >>\nstartxref\n${xref}\n%%EOF\n`
  push(enc(t))
  return new Blob(parts as BlobPart[], { type: 'application/pdf' })
}

export const pdfFileName = (name: string, date: string) => `ugyfelkarton_${norm(name).replace(/[^a-z0-9]+/g, '_')}_${date}.pdf`
